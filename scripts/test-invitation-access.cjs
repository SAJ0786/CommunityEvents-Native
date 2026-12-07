'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { createHmac } = require('node:crypto');
const { actorFromRecords, validateVisibility, privateEventRights, createPrivateEventAccess } = require('../backend/functions-events/invitations/access-policy');
const phone = '+61412345678';
const user = (uid = 'guest', changes = {}, profile = {}) => actorFromRecords({ uid, phoneNumber: phone, ...changes }, { fullName:'Synthetic Member',email:'member@example.invalid',defaultCity:'sydney',role: 'user', ...profile });
const event = kind => ({ kind, eventId: 'one', ownerUid: 'host', organiserType: 'personal', accessVersion: 1,
  visibility: 'invitation-only', status: kind === 'registration' ? 'approved' : 'active', city: 'sydney', hostName: 'Host' });
const rights = (kind, actor, changes = {}, invitedPhones = [phone]) => privateEventRights({ kind, actor, event: { ...event(kind), ...changes }, invitedPhones });

test('verification matches the Firebase account phone, ignoring editable profile phone and caller roles', () => {
  assert.equal(user('guest', { phoneNumber: undefined }, { phoneNumber: phone, phone }).phone, null);
  assert.equal(user('guest', { phoneNumber: '0412 345 678' }).phone, phone);
  for (const auth of [{ disabled: true }]) assert.equal(user('guest', auth), null);
  for (const profile of [{ accountStatus: 'banned' }, { migratedToUid: 'another' }, { isActive: false }]) assert.equal(user('guest', {}, profile), null);
});

test('centre/organisation remain public and a published public event can never become private', () => {
  for (const organiserType of ['centre', 'org', 'organisation']) {
    assert.equal(validateVisibility({ organiserType, visibility: 'public' }), 'public');
    assert.throws(() => validateVisibility({ organiserType, visibility: 'invitation-only' }), { code: 'centre-public-only' });
  }
  for (const organiserType of ['private', 'personal']) {
    assert.equal(validateVisibility({ organiserType, visibility: 'invitation-only' }), 'invitation-only');
    assert.throws(() => validateVisibility({ organiserType, visibility: 'invitation-only', creating: false }), { code: 'public-to-private' });
    assert.equal(validateVisibility({ organiserType, visibility: 'public', previousVisibility: 'invitation-only', creating: false }), 'public');
  }
});

for (const kind of ['ordinary', 'registration']) {
  test(`${kind}: only owner, verified invitees and correctly scoped moderators can view`, () => {
    assert.equal(rights(kind, null).canView, false);
    assert.equal(rights(kind, user()).canView, true);
    assert.equal(rights(kind, user('guest', { phoneNumber: '+61400000000' })).canView, false);
    assert.equal(rights(kind, user('guest', { phoneNumber: undefined }, { phone })).canView, false);
    assert.equal(rights(kind, user('host')).canManage, true);
    assert.equal(rights(kind, user('admin', { phoneNumber: undefined }, { role: 'admin', adminCity: 'sydney' })).canView, true);
    assert.equal(rights(kind, user('admin', { phoneNumber: undefined }, { role: 'admin', adminCity: 'melbourne' })).canView, false);
    assert.equal(rights(kind, user('admin', { phoneNumber: undefined }, { role: 'admin', defaultCity: 'sydney' })).canView, false);
    assert.equal(rights(kind, user('super', { phoneNumber: undefined }, { role: 'superAdmin' })).canView, true);
    const moderator = rights(kind, user('super', { phoneNumber: undefined }, { role: 'superAdmin' }), { registrationOpen: true });
    assert.equal(moderator.canRespond, false); assert.equal(moderator.canRegister, false);
  });
  test(`${kind}: hidden events stay owner-only; moderators retain dashboard deletion only`, () => {
    assert.equal(rights(kind, user(), { hidden: true }).canView, false);
    const superAdmin = user('super', {}, { role: 'superAdmin' });
    assert.equal(rights(kind, superAdmin, { hidden: true }).canView, false);
    assert.equal(rights(kind, superAdmin, { hidden: true }).canDeleteFromDashboard, true);
    const ownerAdmin = user('host', {}, { role: 'superAdmin' });
    assert.equal(rights(kind, ownerAdmin, { hidden: true }).canView, true);
    assert.equal(rights(kind, ownerAdmin, { hidden: true }).canManage, true);
    assert.equal(rights(kind, ownerAdmin, { hidden: true }).canRespond, false);
  });
  test(`${kind}: cancellation/history permits read-only viewing but pending events do not leak to invitees`, () => {
    for (const status of ['cancelled', 'canceled', 'archived']) {
      const result = rights(kind, user(), { status });
      assert.equal(result.canView, true); assert.equal(result.readOnly, true);
      assert.equal(result.canRespond, false); assert.equal(result.canRegister, false);
    }
    assert.equal(rights(kind, user(), { status: 'pending' }).canView, false);
    assert.equal(rights(kind, user('host'), { status: 'pending' }).canView, true);
    assert.equal(rights(kind, user(), { deletedAt: 100 }).canView, false);
    assert.equal(rights(kind, user(), { accessVersion: undefined }).canView, false);
    assert.equal(rights(kind, user(), { organiserType: 'centre' }).canView, false);
  });
}

test('invitation never creates registration eligibility when registration is closed', () => {
  assert.equal(rights('registration', user()).canRegister, false);
  assert.equal(rights('registration', user(), { registrationOpen: true }).canRegister, true);
  assert.equal(rights('ordinary', user(), { registrationOpen: true }).canRegister, false);
});

function fixture() {
  const secret = 'test-only-key-do-not-use-in-production-12345';
  const data = new Map([
    ['users/host', { fullName:'Synthetic Member',email:'member@example.invalid',defaultCity:'sydney',role: 'user' }], ['users/guest', { fullName:'Synthetic Member',email:'member@example.invalid',defaultCity:'sydney',role: 'user', phone: '+61400000000' }],
    ['invitationOnlyEvents/ordinary:one', event('ordinary')],
    ['whatsappInvitationLists/' + createHmac('sha256', secret).update('ordinary:one').digest('hex'), { phones: [phone] }],
    ['events/one', { ...event('ordinary'), hostName: 'Must never read this legacy document' }],
  ]);
  const seen = [];
  const ref = key => ({ key, doc: id => ref(key + '/' + id), collection: id => ref(key + '/' + id) });
  const db = { collection: ref };
  const tx = { get: async ref => { seen.push(ref.key); return { data: () => data.get(ref.key) }; },
    set: (ref, value) => data.set(ref.key, value) };
  let returnedUid;
  const service = createPrivateEventAccess({ db, phoneKeySecret: secret,
    getAuthUser: async uid => ({ uid: returnedUid || uid, phoneNumber: phone }) });
  return { service, tx, data, seen, impersonate: () => { returnedUid = 'another'; } };
}

test('transaction hook reads confidential store and saved list; only owner can authorise a send', async () => {
  const f = fixture();
  const result = await f.service.checkAccess(f.tx, { actorUid: 'guest', kind: 'ordinary', eventId: 'one' });
  assert.equal(result.canView, true); assert.equal(result.phone, undefined);
  assert.equal(f.seen.some(path => path.startsWith('events/')), false);
  await assert.rejects(f.service.authoriseEvent(f.tx, { actorUid: 'guest', kind: 'ordinary', eventId: 'one' }), { code: 'unavailable' });
  const approved = await f.service.authoriseEvent(f.tx, { actorUid: 'host', kind: 'ordinary', eventId: 'one' });
  assert.equal(approved.ownerUid, 'host'); assert.equal(approved.hostName, 'Host');
});

for(const kind of ['ordinary','registration'])test(`${kind}: delivery consent must belong to the current verified phone owner and invitation binding`,async()=>{
 const f=fixture(),context={kind,eventId:'one',phone,recipientUid:'guest'};
 assert.equal(await f.service.authoriseRecipient(f.tx,context),true);
 assert.equal(await f.service.authoriseRecipient(f.tx,{...context,phone:'+61499999999'}),false);
 f.data.get('users/guest').isActive=false;
 assert.equal(await f.service.authoriseRecipient(f.tx,context),false);f.data.get('users/guest').isActive=true;
 const key=createHmac('sha256','test-only-key-do-not-use-in-production-12345').update(phone).digest('hex');
 f.data.set(`${kind==='registration'?'registrationInvitees':'privateEventRecipients'}/${key}/events/one`,{boundUid:'previous-owner'});
 assert.equal(await f.service.authoriseRecipient(f.tx,context),false);
 f.impersonate();assert.equal(await f.service.authoriseRecipient(f.tx,context),false);
});

test('hook rejects mismatched auth UID, event identity and hidden access through an old link', async () => {
  const context = { actorUid: 'guest', kind: 'ordinary', eventId: 'one' };
  const f = fixture(); f.impersonate();
  await assert.rejects(f.service.checkAccess(f.tx, context), { code: 'unavailable' });
  const hidden = fixture(); hidden.data.get('invitationOnlyEvents/ordinary:one').hidden = true;
  await assert.rejects(hidden.service.checkAccess(hidden.tx, context), /organiser has chosen to hide/);
  const mismatch = fixture(); mismatch.data.get('invitationOnlyEvents/ordinary:one').kind = 'registration';
  await assert.rejects(mismatch.service.checkAccess(mismatch.tx, context), { code: 'unavailable' });
});

for (const kind of ['ordinary', 'registration']) {
  test(`${kind}: first authenticated access binds the invitation and a reassigned phone cannot inherit it`, async () => {
    const f = fixture(), secret = 'test-only-key-do-not-use-in-production-12345';
    const key = value => createHmac('sha256', secret).update(value).digest('hex');
    if (kind === 'registration') {
      f.data.set('registrationEvents/one', event(kind));
      f.data.set('registrationInvitationLists/one', { phones: [phone] });
    }
    const context = { actorUid: 'guest', kind, eventId: 'one' };
    await f.service.claimAccess(f.tx, context);
    const binding = `${kind === 'registration' ? 'registrationInvitees' : 'privateEventRecipients'}/${key(phone)}/events/one`;
    assert.equal(f.data.get(binding).boundUid, 'guest');
    f.data.set('users/new-owner-of-phone', { fullName:'Synthetic Member',email:'member@example.invalid',defaultCity:'sydney',role: 'user' });
    await assert.rejects(f.service.checkAccess(f.tx, { ...context, actorUid: 'new-owner-of-phone' }), { code: 'unavailable' });
    assert.equal(f.data.get(binding).boundUid, 'guest');
    assert.equal((await f.service.checkAccess(f.tx, context)).canView, true);
  });
}
