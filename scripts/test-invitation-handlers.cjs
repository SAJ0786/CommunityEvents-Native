'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { createHmac } = require('node:crypto');
const { createInvitationHandlers, CONSENT_VERSION } = require('../backend/functions-events/invitations/handlers');
const { createInvitationDelivery } = require('../backend/functions-events/invitations/delivery');
const { createPrivateEventAccess } = require('../backend/functions-events/invitations/access-policy');

function fixture({ enabled = true, integrated = false } = {}) {
  const phone = '+61412345678', secret = 'handler-fixture-only-1234567890123456789';
  const keyFor = value => createHmac('sha256', secret).update(value).digest('hex');
  const data = new Map([['users/host', { fullName:'Synthetic Member',email:'member@example.invalid',defaultCity:'sydney',role: 'user', phone: '+61400000000' }]]);
  let auth = { uid: 'host', phoneNumber: phone }, rights = { canManage: true };
  const calls = [];
  const ref = key => ({ key, doc: id => ref(key + '/' + id), collection: id => ref(key + '/' + id), get: async () => ({ data: () => data.get(key) }) });
  const db = { collection: ref, runTransaction: async work => {
    let writing = false; const writes = [];
    const result = await work({ get: async doc => { assert.equal(writing, false); return doc.get(); },
      set: (doc, value) => { writing = true; writes.push(() => data.set(doc.key, value)); } });
    writes.forEach(write => write()); return result;
  } };
  const getAuthUser = async uid => uid==='host'?auth:{uid,phoneNumber:phone};
  const access = integrated ? createPrivateEventAccess({ db, getAuthUser, phoneKeySecret: secret })
    : { checkAccess: async () => rights };
  const delivery = integrated ? createInvitationDelivery({ db, authoriseEvent: access.authoriseEvent,
    authoriseRecipient:access.authoriseRecipient,
    client: { send: async () => { throw Error('No network in handler tests'); } },
    phoneKeySecret: secret, enabled: () => enabled, now: () => 10000 })
    : { phoneKey: keyFor,
      addInvitees: async (...args) => { calls.push(['add', ...args]); return { total: 1 }; },
      queue: async (...args) => { calls.push(['queue', ...args]); return { queued: 1 }; } };
  const api = createInvitationHandlers({ db, getAuthUser, phoneKeySecret: secret,
    enabled: () => enabled, now: () => 10000, delivery, access });
  const request = (data = {}) => ({ auth: { uid: 'host', token: { firebase: { sign_in_provider: 'phone' } } },
    app: { appId: 'test-app-check' }, data: { kind: 'ordinary', eventId: 'event-1', ...data } });
  return { api, data, phone, keyFor, calls, request, setAuth: value => { auth = value; }, setRights: value => { rights = value; } };
}

test('invitation callables reject missing auth/App Check, anonymous/disabled accounts and disabled release gate', async () => {
  const f = fixture();
  for (const change of [{ auth: null }, { app: null }, { auth: { uid: 'host', token: { firebase: { sign_in_provider: 'anonymous' } } } }]) {
    await assert.rejects(f.api.sendPrivateEventInvitations({ ...f.request(), ...change }));
  }
  f.setAuth({ uid: 'host', disabled: true, phoneNumber: f.phone });
  await assert.rejects(f.api.sendPrivateEventInvitations(f.request()), { code: 'unauthorised' });
  const off = fixture({ enabled: false });
  await assert.rejects(off.api.sendPrivateEventInvitations(off.request()), { code: 'disabled' });
  assert.equal(f.calls.length, 0);
});

test('saved-list send ignores forged organiser IDs, numbers, roles and arbitrary message content', async () => {
  const f = fixture();
  await f.api.sendPrivateEventInvitations(f.request({ actorUid: 'victim', role: 'superAdmin', numbers: ['+61400000000'], text: 'spam' }));
  assert.deepEqual(f.calls, [['queue', { actorUid: 'host', kind: 'ordinary', eventId: 'event-1' }]]);
  await assert.rejects(f.api.sendPrivateEventInvitations(f.request({ eventId: '../victim' })), { code: 'invalid-event' });
});

test('recipient preference is bound to verified Auth phone, not client or profile phone', async () => {
  const f = fixture();
  const req = f.request({ allowed: true, noticeVersion: CONSENT_VERSION, phone: '+61400000000', uid: 'someone-else' });
  await f.api.setMyWhatsAppInvitationPreference(req);
  const saved = f.data.get('whatsappInvitationConsent/' + f.keyFor(f.phone));
  assert.equal(saved.recordedByUid, 'host'); assert.equal(saved.allowed, true); assert.ok(saved.evidenceId);
  assert.equal(f.data.has('whatsappInvitationConsent/' + f.keyFor('+61400000000')), false);
  assert.equal((await f.api.getMyWhatsAppInvitationPreference(f.request())).allowed, true);
  await assert.rejects(f.api.setMyWhatsAppInvitationPreference(f.request({ allowed: true, noticeVersion: 'old' })), { code: 'invalid-consent' });
  await f.api.setMyWhatsAppInvitationPreference(f.request({ allowed: false, noticeVersion: CONSENT_VERSION }));
  assert.equal((await f.api.getMyWhatsAppInvitationPreference(f.request())).allowed, false);
});

test('host status is a bounded safe projection; nonowners cannot inspect another guest list', async () => {
  const f = fixture();
  f.data.set('whatsappInvitationLists/' + f.keyFor('ordinary:event-1'), { phones: [f.phone] });
  f.data.set('whatsappInvitationOutbox/' + f.keyFor('ordinary:event-1:' + f.phone),
    { state: 'delivered', updatedAt: 100, messageId: 'wamid.private', providerPayload: { secret: 'not-for-client' }, evidenceId: 'private' });
  assert.deepEqual(await f.api.getPrivateEventInvitationStatus(f.request()), {
    kind: 'ordinary', eventId: 'event-1', total: 1, invitations: [{ phone: f.phone, displayName:'',joined:false,response:null,reminderAllowed:false,state: 'delivered', updatedAt: 100, deliveredAt: null, readAt: null }] });
  f.setRights({ canManage: false });
  await assert.rejects(f.api.getPrivateEventInvitationStatus(f.request()), { code: 'unauthorised' });
});

test('unmatched Auth UID and absent verified phone cannot save consent', async () => {
  const f = fixture();
  for (const auth of [{ uid: 'other', phoneNumber: f.phone }, { uid: 'host' }]) {
    f.setAuth(auth);
    await assert.rejects(f.api.setMyWhatsAppInvitationPreference(f.request({ allowed: true, noticeVersion: CONSENT_VERSION })), { code: 'unauthorised' });
  }
  assert.equal(f.data.size, 1);
});

test('real access and queue integration enforces ownership, saved recipients, consent and duplicate protection', async () => {
  const f = fixture({ integrated: true });
  const event = { kind: 'ordinary', eventId: 'event-1', ownerUid: 'host', organiserType: 'personal',
    visibility: 'invitation-only', accessVersion: 1, status: 'active', city: 'sydney', hostName: 'Host' };
  f.data.set('invitationOnlyEvents/ordinary:event-1', event);
  await f.api.addPrivateEventInvitees(f.request({ numbers: [f.phone, '+61499999999'] }));
  await f.api.setMyWhatsAppInvitationPreference(f.request({ allowed: true, noticeVersion: CONSENT_VERSION }));
  assert.deepEqual(await f.api.sendPrivateEventInvitations(f.request({ numbers: ['+61400000000'] })),
    { queued: 1, consentRequired: 1, alreadyAttempted: 0 });
  assert.equal(f.data.has('whatsappInvitationOutbox/' + f.keyFor('ordinary:event-1:+61400000000')), false);
  await f.api.sendPrivateEventInvitations(f.request());
  assert.equal([...f.data.keys()].filter(key => key.startsWith('whatsappInvitationOutbox/')).length, 2);
  assert.equal((await f.api.getPrivateEventInvitationStatus(f.request())).total, 2);
  f.data.set('invitationOnlyEvents/ordinary:event-1', { ...event, hidden: true });
  await assert.rejects(f.api.sendPrivateEventInvitations(f.request()), { code: 'unavailable' });
  f.data.set('invitationOnlyEvents/ordinary:event-1', { ...event, ownerUid: 'other' });
  f.data.set('users/host', { ...f.data.get('users/host'), role: 'superAdmin' });
  f.data.set('users/other', { fullName:'Synthetic Owner',email:'owner@example.invalid',defaultCity:'sydney',role:'user' });
  await assert.rejects(f.api.sendPrivateEventInvitations(f.request()), { code: 'unavailable' });
  await assert.rejects(f.api.addPrivateEventInvitees(f.request({ numbers: [f.phone] })), { code: 'unavailable' });
  await assert.rejects(f.api.getPrivateEventInvitationStatus(f.request()), { code: 'unauthorised' });
});

test('preference does not present stale, incomplete or future-dated consent as valid', async () => {
  const f = fixture();
  const key = 'whatsappInvitationConsent/' + f.keyFor(f.phone);
  const valid = { allowed: true, scope: 'event-invitations-and-reminders', recordedByUid: 'host', recordedAt: 9000,
    evidenceId: 'receipt', noticeVersion: CONSENT_VERSION };
  for (const override of [{ recordedByUid: 'previous-owner' }, { revokedAt: 9999 }, { scope: 'other' },
    { evidenceId: '' }, { recordedAt: 11000 }, { noticeVersion: 'old' }]) {
    f.data.set(key, { ...valid, ...override });
    assert.equal((await f.api.getMyWhatsAppInvitationPreference(f.request())).allowed, false);
  }
});
