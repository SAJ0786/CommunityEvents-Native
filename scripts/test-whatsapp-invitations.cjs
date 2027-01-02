'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { createHmac } = require('node:crypto');
const { createMetaClient, normalisePhone, eventSuffix, verifySignature, InvitationError } = require('../backend/functions-events/invitations/meta-client');
const { createInvitationDelivery } = require('../backend/functions-events/invitations/delivery');
const { createMetaWebhook } = require('../backend/functions-events/invitations/webhook');
const { createPrivateEventAccess } = require('../backend/functions-events/invitations/access-policy');
const { CONSENT_VERSION } = require('../backend/functions-events/invitations/consent');
const { createOptOutHandler } = require('../backend/functions-events/invitations/opt-out');
const { createInvitationStatus } = require('../backend/functions-events/invitations/status');
const limits = { currency:'AUD',maxGlobalMessagesPerDay:100,maxHostMessagesPerDay:50,
  maxGlobalMinorPerDay:10000,maxHostMinorPerDay:5000,reservationMinorPerMessage:100 };
const phone = '+61412345678';
const context = { actorUid: 'host', kind: 'ordinary', eventId: 'event-1' };

function meta(fetchImpl) {
  return createMetaClient({ accessToken: 'test-only-token', phoneNumberId: '123456789', graphVersion: 'v27.0',
    templateName: 'community_event_invitation', language: 'en', fetchImpl });
}
const invitation = { phone, hostName: 'Test Host', kind: 'ordinary', eventId: 'event-1', jobId: 'a'.repeat(64) };

test('AU mobile validation normalises contacts/manual input and rejects malformed or international numbers', () => {
  for (const input of ['0412 345 678', '+61 (412) 345-678', '61412345678']) assert.equal(normalisePhone(input), phone);
  for (const input of ['+61412345678x', '001161412345678', '412345678', '+441234567890', {}, null]) {
    assert.throws(() => normalisePhone(input), { code: 'invalid-phone' });
  }
});

test('Meta template targets exactly one saved number and links only to the existing event card', async () => {
  const requests = [];
  const client = meta(async (url, options) => { requests.push({ url, options }); return { ok: true, json: async () => ({ messages: [{ id: 'wamid.test' }] }) }; });
  assert.deepEqual(await client.send(invitation), { state: 'accepted', messageId: 'wamid.test' });
  const { url, options } = requests[0], body = JSON.parse(options.body);
  assert.equal(url, 'https://graph.facebook.com/v27.0/123456789/messages');
  assert.equal(body.to, '61412345678');
  assert.equal(body.biz_opaque_callback_data, invitation.jobId);
  assert.equal(body.template.components[1].parameters[0].text, 'event=event-1');
  assert.equal(eventSuffix('registration', 'event-1'), 'registration=event-1');
  assert.throws(() => eventSuffix('ordinary', 'x&redirect=bad'), { code: 'invalid-event' });
  assert.throws(() => createMetaClient({ accessToken: 'token' }), { code: 'not-configured' });
});

test('uncertain provider outcomes cannot silently become retryable failures', async () => {
  for (const fetch of [async () => { throw Error('secret provider response'); },
    async () => ({ ok: false, status: 503, json: async () => ({ error: { message: phone } }) }),
    async () => ({ ok: true, json: async () => ({}) })]) {
    const result = await meta(fetch).send(invitation);
    assert.equal(result.state, 'review-required');
    assert.ok(!JSON.stringify(result).includes(phone));
    assert.notEqual(result.retryable, true);
  }
  assert.deepEqual(await meta(async () => ({ ok: false, status: 429, json: async () => ({ error: { code: 130429 } }) })).send(invitation),
    { state: 'rejected', providerCode: 130429, retryable: true });
});

test('verified production URL prefix preserves the query separator and reminder body matches its four approved variables',async()=>{
 const requests=[];
 const options={accessToken:'synthetic-token',phoneNumberId:'123456789',graphVersion:'v27.0',templateName:'community_event_reminder',language:'en',
  templateButtonUrl:'https://communityconnect.siza.com.au/{{1}}',fetchImpl:async(url,options)=>{requests.push(JSON.parse(options.body));return {ok:true,json:async()=>({messages:[{id:'wamid.test'}]})};}};
 await createMetaClient(options).send(invitation);
 assert.equal(requests[0].template.components[1].parameters[0].text,'?event=event-1');
 const reminder=createMetaClient({...options,templateKind:'reminder'});
 await reminder.send({...invitation,eventName:'Informal get together',dateLabel:'10 January 2027',timeLabel:'6:00 pm AEDT'});
 assert.deepEqual(requests[1].template.components[0].parameters.map(value=>value.text),['Informal get together','Test Host','10 January 2027','6:00 pm AEDT']);
 assert.equal(requests[1].template.components[1].parameters[0].text,'?event=event-1');
 await assert.rejects(reminder.send(invitation),{code:'invalid-message'});
 assert.equal(requests.length,2);
 assert.throws(()=>createMetaClient({...options,templateButtonUrl:'https://example.invalid/{{1}}'}),{code:'not-configured'});
});

function fixture({ enabled = true, budget = limits } = {}) {
  const data = new Map(), calls = [];
  if(budget)data.set('whatsappInvitationControl/limits',{dailyMessageLimit:budget.maxGlobalMessagesPerDay,dailySpendLimitMinor:budget.maxGlobalMinorPerDay});
  let serial = Promise.resolve();
  const ref = key => ({ key, doc: id => ref(key + '/' + id), collection: id => ref(key + '/' + id) });
  const db = { collection: ref, runTransaction: work => {
    const run = serial.then(async () => {
      let writing = false; const writes = [];
      const result = await work({
        get: async doc => { assert.equal(writing, false, 'Firestore reads must precede writes'); return { data: () => structuredClone(data.get(doc.key)) }; },
        set: (doc, value) => { writing = true; writes.push(() => data.set(doc.key, structuredClone(value))); },
      });
      writes.forEach(write => write()); return result;
    });
    serial = run.catch(() => {}); return run;
  } };
  let sender = async job => { calls.push(job); return { state: 'accepted', messageId: 'wamid.test' }; };
  const event = { ownerUid: 'host', organiserType: 'personal', visibility: 'invitation-only', available: true, hostName: 'Test Host' };
  let recipientAllowed=true;
  const service = createInvitationDelivery({ db, enabled: () => enabled, limits:budget, authoriseRecipient:async()=>recipientAllowed,
    now: () => 10000, phoneKeySecret: 'test-key-never-use-in-production-123456789',
    client: { send: job => sender(job) }, authoriseEvent: async (tx, ctx) => {
      await tx.get(db.collection('events').doc(ctx.eventId));
      return event;
    } });
  const consent = number => data.set('whatsappInvitationConsent/' + service.phoneKey(number),
    { allowed: true, scope: 'event-invitations-and-reminders', evidenceId: 'verified-opt-in', recordedAt: 9000,
      recordedByUid:'guest',noticeVersion:CONSENT_VERSION });
  const jobs = () => [...data.entries()].filter(([key]) => key.startsWith('whatsappInvitationOutbox/'));
  const jobId = () => jobs()[0][0].split('/')[1];
  return { service, db, data, event, calls, consent, jobs, jobId, setSender: value => { sender = value; },
    setRecipientAllowed:value=>{recipientAllowed=value;} };
}

test('sending is disabled by default and requires trusted current ownership, personal/private visibility and availability', async () => {
  const off = fixture({ enabled: false });
  await assert.rejects(off.service.addInvitees(context, [phone]), { code: 'disabled' });
  const f = fixture(), before=structuredClone([...f.data]);
  for (const values of [{ ownerUid: 'other' }, { organiserType: 'centre' }, { visibility: 'public' }, { hidden: true }, { available: false }]) {
    const original = { ...f.event }; Object.assign(f.event, values);
    await assert.rejects(f.service.addInvitees(context, [phone]), { code: 'unavailable' });
    Object.keys(f.event).forEach(key => delete f.event[key]); Object.assign(f.event, original);
  }
  assert.deepEqual([...f.data], before);
});

test('real private-access hook and delivery service share the same saved-list identity and recheck disabled owners', async () => {
  const f = fixture(), secret = 'integration-test-secret-12345678901234567890';
  let disabled = false, sends = 0;
  f.data.set('users/host', { fullName:'Synthetic Member',email:'member@example.invalid',defaultCity:'sydney',role: 'user' });
  f.data.set('invitationOnlyEvents/ordinary:event-1', {
    kind: 'ordinary', eventId: 'event-1', accessVersion: 1, ownerUid: 'host',
    organiserType: 'personal', visibility: 'invitation-only', status: 'active', city: 'sydney', hostName: 'Host',
  });
  const access = createPrivateEventAccess({ db: f.db, phoneKeySecret: secret,
    getAuthUser: async uid => ({ uid, disabled, phoneNumber: phone }) });
  const service = createInvitationDelivery({ db: f.db, phoneKeySecret: secret, enabled: () => true,
    limits,authoriseRecipient:access.authoriseRecipient,
    authoriseEvent: access.authoriseEvent, client: { send: async () => { sends++; return { state: 'accepted', messageId: 'wamid.integration' }; } } });
  await service.addInvitees(context, [phone]);
  f.data.set('whatsappInvitationConsent/' + service.phoneKey(phone), { allowed: true, scope: 'event-invitations-and-reminders', recordedAt: 1, evidenceId: 'test',
    recordedByUid:'host',noticeVersion:CONSENT_VERSION });
  await service.queue(context);
  await f.db.runTransaction(async tx => assert.equal((await access.checkAccess(tx, context)).canView, true));
  disabled = true;
  await service.deliver(f.jobId());
  assert.equal(sends, 0);
  assert.equal(f.jobs()[0][1].state, 'cancelled');
});

test('list deduplicates the same mobile, allows additions and enforces 50 unique numbers per event', async () => {
  const f = fixture(), fifty = Array.from({ length: 50 }, (_, i) => '+614' + String(i).padStart(8, '0'));
  assert.deepEqual(await f.service.addInvitees(context, [fifty[0], fifty[0].slice(1)]), { total: 1, added: 1 });
  assert.deepEqual(await f.service.addInvitees(context, fifty), { total: 50, added: 49 });
  await assert.rejects(f.service.addInvitees(context, [phone]), { code: 'invite-limit' });
});

test('only saved invitees are queued; consent is required, while repeated queue calls and parallel workers send once', async () => {
  const f = fixture(); await f.service.addInvitees(context, [phone]);
  assert.deepEqual(await f.service.queue(context), { queued: 0, consentRequired: 1, alreadyAttempted: 0 });
  assert.deepEqual(await f.service.deliver(f.jobId()), { attempted: false });
  f.consent(phone); await Promise.all([f.service.queue(context), f.service.queue(context)]);
  await Promise.all([f.service.deliver(f.jobId()), f.service.deliver(f.jobId())]);
  assert.equal(f.calls.length, 1);
  assert.equal(f.calls[0].phone, phone);
  assert.equal(f.jobs()[0][1].state, 'accepted');
  assert.deepEqual(await f.service.queue(context), { queued: 0, consentRequired: 0, alreadyAttempted: 1 });
  await f.service.deliver(f.jobId()); assert.equal(f.calls.length, 1);
});

test('hidden/converted/transferred events and revoked consent stop queued messages at delivery', async () => {
  for (const change of ['hidden', 'public', 'owner', 'consent']) {
    const f = fixture(); f.consent(phone); await f.service.addInvitees(context, [phone]); await f.service.queue(context);
    if (change === 'hidden') f.event.hidden = true;
    if (change === 'public') f.event.visibility = 'public';
    if (change === 'owner') f.event.ownerUid = 'other';
    if (change === 'consent') f.data.get('whatsappInvitationConsent/' + f.service.phoneKey(phone)).revokedAt = 9500;
    assert.deepEqual(await f.service.deliver(f.jobId()), { attempted: false });
    assert.equal(f.calls.length, 0);
  }
});

test('network ambiguity is held for review rather than resent on trigger retry', async () => {
  const f = fixture(); f.consent(phone); await f.service.addInvitees(context, [phone]); await f.service.queue(context);
  let attempts = 0;
  f.setSender(async () => { attempts++; throw Error('connection reset after acceptance'); });
  await f.service.deliver(f.jobId()); await f.service.deliver(f.jobId()); await f.service.queue(context);
  assert.equal(attempts, 1);
  assert.equal(f.jobs()[0][1].state, 'review-required');
});

test('acceptance writeback failure leaves the send claimed and a later invocation cannot resend', async () => {
  const f = fixture(); f.consent(phone); await f.service.addInvitees(context, [phone]); await f.service.queue(context);
  const originalTransaction = f.db.runTransaction;
  let sends = 0;
  f.setSender(async () => {
    sends++;
    f.db.runTransaction = async () => { throw Error('writeback unavailable'); };
    return { state: 'accepted', messageId: 'wamid.test' };
  });
  await assert.rejects(f.service.deliver(f.jobId()), /writeback unavailable/);
  f.db.runTransaction = originalTransaction;
  assert.equal(f.jobs()[0][1].state, 'sending');
  await f.service.deliver(f.jobId()); await f.service.queue(context);
  assert.equal(sends, 1);
});

test('persisted opt-out suppresses a queued invitation and interrupted sends are never auto-requeued', async () => {
  const f = fixture(); f.consent(phone); await f.service.addInvitees(context, [phone]); await f.service.queue(context);
  await f.service.revokeConsent({ phone });
  await f.service.deliver(f.jobId()); assert.equal(f.calls.length, 0);
  const job = f.jobs()[0][1];
  Object.assign(job, { state: 'sending', startedAt: -1000000, attemptId: 'interrupted' });
  assert.equal(await f.service.markStale(f.jobId()), true);
  await f.service.queue(context); await f.service.deliver(f.jobId());
  assert.equal(f.calls.length, 0);
  assert.equal(f.jobs()[0][1].state, 'review-required');
});

test('unknown consent notices, missing identity and changed phone ownership stop queued delivery', async () => {
  for(const change of [{noticeVersion:'old'},{recordedByUid:null},{evidenceId:''},{recordedAt:10001}]) {
    const f=fixture();f.consent(phone);await f.service.addInvitees(context,[phone]);await f.service.queue(context);
    Object.assign(f.data.get('whatsappInvitationConsent/'+f.service.phoneKey(phone)),change);
    await f.service.deliver(f.jobId());assert.equal(f.calls.length,0);assert.equal(f.jobs()[0][1].state,'consent-required');
  }
  const f=fixture();f.consent(phone);await f.service.addInvitees(context,[phone]);await f.service.queue(context);
  f.setRecipientAllowed(false);await f.service.deliver(f.jobId());assert.equal(f.calls.length,0);
});

test('missing/invalid spending configuration fails closed without invoking the provider', async () => {
  for(const budget of [null,{}, {...limits,reservationMinorPerMessage:0},{...limits,currency:'USD'}]) {
    const f=fixture({budget});f.consent(phone);await f.service.addInvitees(context,[phone]);await f.service.queue(context);
    await f.service.deliver(f.jobId());assert.equal(f.calls.length,0);
    assert.equal(f.jobs()[0][1].reason,'budget-not-configured');
    assert.equal([...f.data.keys()].filter(k=>k.startsWith('whatsappInvitationBudgets/')).length,0);
  }
});

test('concurrent distinct recipients cannot exceed either daily message or reserved spending ceilings', async () => {
  for(const ceiling of [{maxGlobalMessagesPerDay:1},{maxHostMessagesPerDay:1},{maxGlobalMinorPerDay:100},{maxHostMinorPerDay:100}]) {
    const f=fixture({budget:{...limits,...ceiling}}),second='+61422222222';
    for(const p of [phone,second])f.consent(p);
    await f.service.addInvitees(context,[phone,second]);await f.service.queue(context);
    await Promise.all(f.jobs().map(([key])=>f.service.deliver(key.split('/')[1])));
    assert.equal(f.calls.length,1);
    assert.equal(f.jobs().filter(([,j])=>j.reason==='budget-limit').length,1);
    const counters=[...f.data].filter(([key])=>key.startsWith('whatsappInvitationBudgets/'));
    assert.equal(counters.length,2);for(const [,value] of counters){assert.equal(value.messages,1);assert.equal(value.reservedMinor,100);}
  }
});

test('ambiguous provider outcomes retain their reservation and retries cannot charge/send twice', async () => {
  const f=fixture();f.consent(phone);await f.service.addInvitees(context,[phone]);await f.service.queue(context);
  f.setSender(async job=>{f.calls.push(job);throw Error('timeout');});
  await f.service.deliver(f.jobId());await f.service.deliver(f.jobId());
  assert.equal(f.calls.length,1);assert.equal(f.jobs()[0][1].state,'review-required');
  for(const [key,value] of f.data)if(key.startsWith('whatsappInvitationBudgets/'))assert.equal(value.messages,1);
});

test('integration modules remain unexported from the deployed function entrypoint', () => {
  const fs = require('node:fs');
  const entry = fs.readFileSync(require('node:path').join(__dirname, '../backend/functions-events/email-entrypoints.js'), 'utf8');
  assert.doesNotMatch(entry, /invitations\/(delivery|meta-client|webhook|handlers|access-policy)/);
});

test('callbacks can arrive before send completes and never regress delivery or accept another recipient/message', async () => {
  const f = fixture(); f.consent(phone); await f.service.addInvitees(context, [phone]); await f.service.queue(context);
  const status = { biz_opaque_callback_data: f.jobId(), recipient_id: phone.slice(1), id: 'wamid.test', status: 'delivered' };
  f.setSender(async () => {
    assert.equal(await f.service.applyStatus(status), true);
    return { state: 'accepted', messageId: 'wamid.test' };
  });
  await f.service.deliver(f.jobId());
  for (const update of [{ status: 'sent' }, { status: 'failed' }, { status: 'read', recipient_id: '61400000000' }, { status: 'read', id: 'wamid.other' }]) {
    assert.equal(await f.service.applyStatus({ ...status, ...update }), false);
  }
  assert.equal(f.jobs()[0][1].state, 'delivered');
  assert.equal(await f.service.applyStatus({ ...status, status: 'read' }), true);
  assert.equal(await f.service.applyStatus({ ...status, status: 'read' }), false);
});

function webhookFixture() {
  const statuses = [], optouts = [];
  const handler = createMetaWebhook({ appSecret: 'test-app-secret', verifyToken: 'test-verify-token', phoneNumberId: '12345', messagingAccountId: '67890',
    onStatus: async value => statuses.push(value), onOptOut: async value => optouts.push(value) });
  const payload = { object: 'whatsapp_business_account', entry: [{ id: '67890', changes: [{ field: 'messages', value: {
    metadata: { phone_number_id: '12345' }, statuses: [{ id: 'wamid.test' }],
    messages: [{ type: 'text', from: '61412345678', id: 'wamid.inbound', text: { body: ' STOP ' } }],
  } }] }] };
  async function run(body = payload, signature, method = 'POST', query = {}) {
    const rawBody = Buffer.from(JSON.stringify(body));
    const signed = signature ?? 'sha256=' + createHmac('sha256', 'test-app-secret').update(rawBody).digest('hex');
    const result = { status(code) { this.code = code; return this; }, send(body) { this.body = body; return this; } };
    await handler({ method, query, rawBody, get: () => signed }, result);
    return result;
  }
  return { payload, run, statuses, optouts };
}

test('unresolved opt-outs persist a quarantine and pause queued sends; persistence errors are retryable', async () => {
  const f=fixture();f.consent(phone);await f.service.addInvitees(context,[phone]);await f.service.queue(context);
  const optOut=createOptOutHandler({db:f.db,delivery:f.service,phoneKeySecret:'test-only-key-123456789012345678901234',now:()=>10000});
  await optOut({phone:null,userId:'synthetic-unresolved-identity',messageId:'wamid.stop'});
  await f.service.deliver(f.jobId());assert.equal(f.calls.length,0);
  assert.equal(f.jobs()[0][1].reason,'outbound-paused');
  assert.equal(f.data.get('whatsappInvitationControl/outbound').paused,true);
  assert.equal([...f.data.keys()].filter(k=>k.startsWith('whatsappInvitationOptOutReview/')).length,1);
  await assert.rejects(optOut({phone:null,userId:null,messageId:null}));
  const broken=createOptOutHandler({db:{runTransaction:async()=>{throw Error('unavailable');}},delivery:f.service,phoneKeySecret:'test-only-key-123456789012345678901234'});
  await assert.rejects(broken({userId:'synthetic'}));
});

test('resolved STOP persists suppression even while outbound is paused', async () => {
  const f=fixture();f.consent(phone);f.data.set('whatsappInvitationControl/outbound',{paused:true});
  const optOut=createOptOutHandler({db:f.db,delivery:f.service,phoneKeySecret:'test-only-key-123456789012345678901234'});
  await optOut({phone:phone.slice(1)});assert.equal(f.data.get('whatsappInvitationConsent/'+f.service.phoneKey(phone)).allowed,false);
});

test('malformed signed webhook collections and oversized bodies are rejected before callbacks', async () => {
  const f=webhookFixture();
  for(const payload of [null,{object:'whatsapp_business_account',entry:[null]},
    {object:'whatsapp_business_account',entry:[{changes:[{value:{messages:{}}}]}]},
    {object:'whatsapp_business_account',entry:[{changes:[{value:{messages:[null]}}]}]}]) {
    assert.equal((await f.run(payload)).code,400);
  }
  assert.equal((await f.run({padding:'x'.repeat(1048576)})).code,413);
  assert.equal(f.statuses.length,0);assert.equal(f.optouts.length,0);
});

test('host status follows correlated delivered/read callbacks without granting attendee-list access to guests', async () => {
  const f=fixture(),secret='test-key-never-use-in-production-123456789';
  let owner=true;
  const read=createInvitationStatus({db:f.db,phoneKeySecret:secret,access:{checkAccess:async()=>({canManage:owner})}});
  await f.service.addInvitees(context,[phone]);
  assert.equal((await read(context)).invitations[0].state,'not-queued');
  f.consent(phone);await f.service.queue(context);await f.service.deliver(f.jobId());
  for(const state of ['delivered','read']){
    await f.service.applyStatus({biz_opaque_callback_data:f.jobId(),recipient_id:phone.slice(1),id:'wamid.test',status:state});
    const result=await read(context);assert.equal(result.invitations[0].state,state);
    assert.deepEqual(Object.keys(result.invitations[0]).sort(),['deliveredAt','displayName','joined','phone','readAt','reminderAllowed','response','state','updatedAt']);
  }
  owner=false;await assert.rejects(read(context),{code:'unauthorised'});
});

test('delivery labels never treat accepted/sent as delivered or missing read receipts as unread', async()=>{
  const fs=require('node:fs'),path=require('node:path');
  const module=await import('data:text/javascript;base64,'+Buffer.from(fs.readFileSync(path.join(__dirname,'../src/invitations/deliveryStatus.js'),'utf8')).toString('base64'));
  for(const state of ['accepted','sent','failed','review-required']){
    const value=module.invitationDeliveryStatus({state});assert.equal(value.delivered,false);assert.equal(value.read,false);assert.equal(value.readLabel,'Not reported');
  }
  assert.equal(module.invitationDeliveryStatus({state:'delivered'}).readLabel,'Not reported');
  assert.equal(module.invitationDeliveryStatus({state:'read'}).deliveredLabel,'Confirmed');
  assert.equal(module.invitationDeliveryStatus({state:'read'}).readLabel,'Confirmed');
});

test('webhook validates verification challenge and HMAC of raw bytes before processing', async () => {
  const f = webhookFixture();
  assert.equal((await f.run({}, '', 'GET', { 'hub.mode': 'subscribe', 'hub.verify_token': 'test-verify-token', 'hub.challenge': '12345' })).body, '12345');
  assert.equal((await f.run({}, '', 'GET', { 'hub.mode': 'subscribe', 'hub.verify_token': 'bad', 'hub.challenge': '12345' })).code, 403);
  assert.equal((await f.run(f.payload, 'sha256=' + '0'.repeat(64))).code, 403);
  assert.equal(f.statuses.length, 0);
  assert.equal(verifySignature(Buffer.from('{}'), '', 'secret'), false);
  assert.equal((await f.run()).code, 200);
  assert.equal(f.statuses.length, 1); assert.equal(f.optouts.length, 1);
});

test('webhook ignores other accounts/numbers and never treats ordinary incoming text as opt-in', async () => {
  const f = webhookFixture();
  const other = structuredClone(f.payload); other.entry[0].id = '99999';
  assert.equal((await f.run(other)).code, 200); assert.equal(f.statuses.length, 0);
  const wrongNumber = structuredClone(f.payload); wrongNumber.entry[0].changes[0].value.metadata.phone_number_id = '99999';
  await f.run(wrongNumber); assert.equal(f.optouts.length, 0);
  f.payload.entry[0].changes[0].value.messages[0].text.body = 'hello';
  await f.run(); assert.equal(f.optouts.length, 0);
});

test('webhook asks Meta to retry if persistence fails', async () => {
  const f = webhookFixture();
  const rawBody = Buffer.from(JSON.stringify(f.payload)), signature = 'sha256=' + createHmac('sha256', 'test-app-secret').update(rawBody).digest('hex');
  const handler = createMetaWebhook({ appSecret: 'test-app-secret', verifyToken: 'token', phoneNumberId: '12345', messagingAccountId: '67890',
    onStatus: async () => { throw Error('database unavailable'); }, onOptOut: async () => {} });
  const res = { status(code) { this.code = code; return this; }, send() {} };
  await handler({ method: 'POST', rawBody, get: () => signature }, res);
  assert.equal(res.code, 503);
});

test('invitation approval draft follows Meta variable placement and the sender component contract', () => {
  const template = require('../backend/functions-events/invitations/template.example.json');
  const body = template.components.find(component => component.type === 'BODY');
  const buttons = template.components.find(component => component.type === 'BUTTONS').buttons;
  assert.equal(template.name, 'community_event_invitation');
  assert.equal(template.category, 'MARKETING');
  assert.deepEqual(body.text.match(/\{\{[0-9]+\}\}/g), ['{{1}}']);
  assert.ok(!/^\s*\{\{/.test(body.text), 'Meta rejects a leading body parameter');
  assert.ok(!/\}\}\s*$/.test(body.text), 'Meta rejects a trailing body parameter');
  assert.equal(body.example.body_text[0].length, 1);
  assert.equal(buttons.length, 1); assert.equal(buttons[0].type, 'URL');
  assert.equal(buttons[0].url, 'https://communityconnect.siza.com.au/?{{1}}');
  assert.equal(new URL(buttons[0].example[0]).searchParams.get('event'), 'example_event_id');
});


test('a pre-send pause blocks once and an explicit owner retry can requeue after unpausing',async()=>{
 const f=fixture();f.consent(phone);await f.service.addInvitees(context,[phone]);await f.service.queue(context);
 f.data.set('whatsappInvitationControl/outbound',{paused:true});await f.service.deliver(f.jobId());
 assert.equal(f.jobs()[0][1].state,'blocked');assert.equal(f.calls.length,0);
 await f.service.deliver(f.jobId());assert.equal(f.calls.length,0);
 f.data.set('whatsappInvitationControl/outbound',{paused:false});assert.equal((await f.service.queue(context)).queued,1);
 await f.service.deliver(f.jobId());assert.equal(f.calls.length,1);
 assert.equal((await f.service.queue(context)).alreadyAttempted,1);
});

test('saved admin cap reductions are enforced for queued jobs without clearing previous daily consumption',async()=>{
 const f=fixture();f.consent(phone);await f.service.addInvitees(context,[phone]);await f.service.queue(context);
 f.data.set('whatsappInvitationControl/limits',{dailyMessageLimit:0,dailySpendLimitMinor:2000});
 await f.service.deliver(f.jobId());assert.equal(f.calls.length,0);assert.equal(f.jobs()[0][1].state,'blocked');
 f.data.set('whatsappInvitationControl/limits',{dailyMessageLimit:1,dailySpendLimitMinor:2000});
 await f.service.queue(context);await f.service.deliver(f.jobId());assert.equal(f.calls.length,1);
 const second='+61499999999';f.consent(second);await f.service.addInvitees(context,[second]);await f.service.queue(context,[second]);
 const secondId=f.jobs().find(([,value])=>value.phone===second)[0].split('/')[1];
 await f.service.deliver(secondId);assert.equal(f.calls.length,1);assert.equal(f.data.get('whatsappInvitationBudgets/global:1970-01-01').messages,1);
 f.data.set('whatsappInvitationControl/limits',{dailyMessageLimit:2,dailySpendLimitMinor:100});
 await f.service.queue(context,[second]);await f.service.deliver(secondId);assert.equal(f.calls.length,1,'Spending reduction also stops queued delivery');
 f.data.set('whatsappInvitationControl/limits',{dailyMessageLimit:2,dailySpendLimitMinor:200});
 await f.service.queue(context,[second]);await f.service.deliver(secondId);assert.equal(f.calls.length,2);
 assert.equal(f.data.get('whatsappInvitationBudgets/global:1970-01-01').messages,2);
});
