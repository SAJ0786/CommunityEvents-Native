'use strict';

const CHOICES = ['going', 'unsure', 'notGoing'];
const active = (profile, uid) => Boolean(profile) && profile.active !== false && profile.isActive !== false
  && !profile.bannedAt && !profile.archivedAt && !profile.accountDeletedAt
  && !['inactive', 'banned', 'archived', 'deleted', 'suspended'].includes(profile.accountStatus)
  && (!profile.migratedToUid || profile.migratedToUid === uid);
const emptyTotals = () => ({ going: 0, unsure: 0, notGoing: 0 });

function createAttendanceHandlers({ db, HttpsError, enabled = () => false, now = () => new Date(), getAuthUser, phoneKeySecret = () => '' }) {
  const fail = (code, message) => { throw new HttpsError(code, message); };
  const validId = value => typeof value === 'string' && value.length > 0 && value.length <= 200
    && !/[\/\u0000-\u001f]/.test(value) && !['__proto__', 'prototype', 'constructor'].includes(value);
  function reference(data) {
    if (!['ordinary', 'registration'].includes(data?.kind) || !validId(data?.eventId)) fail('invalid-argument', 'Choose a valid event.');
    const key = `${data.kind}:${data.eventId}`;
    return { key, kind: data.kind, eventId: data.eventId,
      event: db.collection(data.kind === 'registration' ? 'registrationEvents' : 'events').doc(data.eventId),
      totals: db.collection('eventAttendanceTotals').doc(key) };
  }
  const ownRef = (uid, key) => db.collection('eventAttendanceMembers').doc(uid).collection('responses').doc(key);
  async function actor(request, tx) {
    if (!enabled()) fail('failed-precondition', 'Attendance responses are not available yet.');
    if (!validId(request.auth?.uid)) fail('unauthenticated', 'Open the app as a guest or sign in to respond.');
    const uid = request.auth.uid;
    const anonymous = request.auth.token?.firebase?.sign_in_provider === 'anonymous';
    if (anonymous) return { uid, anonymous, profile: {} };
    const profile = (await tx.get(db.collection('users').doc(uid))).data();
    if (!active(profile, uid)) fail('permission-denied', 'An active account is required.');
    return { uid, anonymous, profile, appVerified:Boolean(request.app?.appId) };
  }
  async function access(caller, event, kind, tx, eventId) {
    let invitationRights;
    if(event.visibility==='invitation-only') {
      if(!getAuthUser || caller.anonymous || !caller.appVerified || !phoneKeySecret())fail('not-found','Event unavailable.');
      const policy=require('./invitations/access-policy').createPrivateEventAccess({db,getAuthUser,phoneKeySecret:phoneKeySecret()});
      try{invitationRights=await policy.checkAccess(tx,{actorUid:caller.uid,kind,eventId});}catch{fail('not-found','Event unavailable.');}
    }
    const owner = kind === 'registration' ? event.ownerUid
      : event.createdByUserId || event.ownerUid || event.createdByUid || event.userId;
    const owns = !caller.anonymous && owner === caller.uid;
    const city = String(event.metroArea || event.city || event.address?.city || 'sydney').toLowerCase();
    const scope = String(event.visibility==='invitation-only' ? caller.profile.adminCity || '' : caller.profile.adminCity || caller.profile.defaultCity || '').toLowerCase();
    const admin = !caller.anonymous && (caller.profile.role === 'superAdmin'
      || caller.profile.role === 'admin' && Boolean(scope) && scope === city);
    if (event.hidden === true && !owns) fail('not-found', 'The organiser has chosen to hide this event.');
    const available = !event.hidden && !event.deleted && !event.deletedAt && !event.archivedAt
      && event.active !== false && event.isActive !== false
      && !['cancelled', 'canceled', 'deleted', 'archived'].includes(event.status)
      && (kind === 'registration' ? event.status === 'approved' : event.status === 'active');
    if (kind === 'ordinary' && event.status !== 'active' && !owns && !admin) fail('not-found', 'Event unavailable.');
    if (kind === 'registration' && event.status !== 'approved' && event.status !== 'cancelled' && !owns && !admin) fail('not-found', 'Event unavailable.');
    return { canRespond: Boolean(available && (!invitationRights || invitationRights.canRespond)), canViewTotals: owns || admin };
  }
  async function claimPrivate(tx,caller,ref,event) {
    if(event.visibility!=='invitation-only')return;
    const policy=require('./invitations/access-policy').createPrivateEventAccess({db,getAuthUser,phoneKeySecret:phoneKeySecret()});
    await policy.claimAccess(tx,{actorUid:caller.uid,kind:ref.kind,eventId:ref.eventId});
  }
  function totalsFrom(snapshot) {
    const data = snapshot.data() || emptyTotals();
    const totals = emptyTotals();
    for (const choice of CHOICES) {
      const value = data[choice] ?? 0;
      if (!Number.isSafeInteger(value) || value < 0) fail('internal', 'Attendance totals need administrator review.');
      totals[choice] = value;
    }
    return totals;
  }
  const ownState = value => ({ response: CHOICES.includes(value?.response) ? value.response : null, revision: value?.revision || 0 });

  async function getEventAttendance(request) {
    const ref = reference(request.data);
    return db.runTransaction(async tx => {
      const caller = await actor(request, tx);
      const event = (await tx.get(ref.event)).data();
      if (!event) fail('not-found', 'Event unavailable.');
      const rights = await access(caller, event, ref.kind, tx, ref.eventId);
      const own = (await tx.get(ownRef(caller.uid, ref.key))).data();
      const totals = rights.canViewTotals ? totalsFrom(await tx.get(ref.totals)) : null;
      await claimPrivate(tx,caller,ref,event);
      return { ...ownState(own), ...rights, totals };
    });
  }
  async function setEventAttendance(request) {
    const ref = reference(request.data);
    const { response, expectedRevision, requestId } = request.data;
    if (response !== null && !CHOICES.includes(response)) fail('invalid-argument', 'Choose Going, Not sure or Not going.');
    if (!Number.isSafeInteger(expectedRevision) || expectedRevision < 0 || !validId(requestId)) fail('invalid-argument', 'Reload your attendance response and try again.');
    return db.runTransaction(async tx => {
      const caller = await actor(request, tx);
      const event = (await tx.get(ref.event)).data();
      const own = ownRef(caller.uid, ref.key);
      const previous = (await tx.get(own)).data();
      // Clearing an existing response remains possible when an event is removed.
      const rights = event ? await access(caller, event, ref.kind, tx, ref.eventId) : { canRespond: false, canViewTotals: false };
      if (response !== null && !rights.canRespond) fail('failed-precondition', 'This event is not accepting attendance responses.');
      const before = ownState(previous);
      if (previous?.requestId === requestId || before.response === response) return { ...before, ...rights };
      if (before.revision !== expectedRevision) fail('aborted', 'Your response changed on another device. Reload before trying again.');
      const totals = totalsFrom(await tx.get(ref.totals));
      if (before.response) {
        if (totals[before.response] < 1) fail('internal', 'Attendance totals need administrator review.');
        totals[before.response]--;
      }
      if (response) totals[response]++;
      const revision = before.revision + 1;
      const updatedAt = now().toISOString();
      if(event)await claimPrivate(tx,caller,ref,event);
      tx.set(ref.totals, { ...totals, updatedAt });
      // Keep a cleared response's revision so a stale device cannot recreate it.
      tx.set(own, { kind: ref.kind, eventId: ref.eventId, response, revision, requestId, updatedAt });
      return { response, revision, ...rights };
    });
  }
  async function removeAccount(uid) {
    if (!validId(uid)) throw Error('Invalid attendance account reference.');
    const responses = db.collection('eventAttendanceMembers').doc(uid).collection('responses');
    let page;
    do {
      page = await responses.limit(50).get();
      for (const item of page.docs) await db.runTransaction(async tx => {
        const value = (await tx.get(item.ref)).data();
        if (!value) return;
        const ref = reference(value);
        const totals = totalsFrom(await tx.get(ref.totals));
        if (CHOICES.includes(value.response)) totals[value.response] = Math.max(0, totals[value.response] - 1);
        tx.set(ref.totals, { ...totals, updatedAt: now().toISOString() });
        tx.delete(item.ref);
      });
    } while (page.docs.length === 50);
  }
  return { getEventAttendance, setEventAttendance, removeAccount };
}

function register() {
  const admin = require('firebase-admin');
  const { onCall, HttpsError } = require('firebase-functions/v2/https');
  const phoneKey=require('firebase-functions/params').defineSecret('PRIVATE_EVENT_PHONE_KEY');
  const handlers = createAttendanceHandlers({ db: admin.firestore(), HttpsError, getAuthUser:uid=>admin.auth().getUser(uid),phoneKeySecret:()=>phoneKey.value(),
    enabled: () => process.env.EVENT_ATTENDANCE_ENABLED === 'true' });
  const options = { region: 'australia-southeast1', maxInstances: 5, enforceAppCheck: false, secrets:[phoneKey] };
  return {
    getEventAttendance: onCall(options, handlers.getEventAttendance),
    setEventAttendance: onCall(options, handlers.setEventAttendance),
    cleanupAttendanceAccount: require('firebase-functions/v1').region(options.region)
      .runWith({ timeoutSeconds: 540, failurePolicy: true }).auth.user().onDelete(user => handlers.removeAccount(user.uid)),
  };
}
module.exports = { createAttendanceHandlers, register };
