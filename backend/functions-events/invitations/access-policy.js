'use strict';

const { createHmac } = require('node:crypto');
const { InvitationError, normalisePhone, safeId, eventSuffix } = require('./meta-client');
const PERSONAL = new Set(['personal', 'private']); // Legacy private means personal, not confidential.
const PUBLIC_ORGANISERS = new Set(['centre', 'org', 'organisation']);
const active = (profile, uid) => Boolean(profile) && profile.active !== false && profile.isActive !== false
  && !profile.bannedAt && !profile.archivedAt && !profile.accountDeletedAt
  && !['inactive', 'banned', 'archived', 'deleted', 'suspended'].includes(profile.accountStatus)
  && (!profile.migratedToUid || profile.migratedToUid === uid);

function validateVisibility({ organiserType, visibility, previousVisibility, creating = true }) {
  if (!PERSONAL.has(organiserType) && !PUBLIC_ORGANISERS.has(organiserType)) throw new InvitationError('invalid-organiser', 'Choose a valid organiser type.');
  if (!['public', 'invitation-only'].includes(visibility)) throw new InvitationError('invalid-visibility', 'Choose a valid event visibility.');
  if (!PERSONAL.has(organiserType) && visibility !== 'public') throw new InvitationError('centre-public-only', 'Centre and organisation events must be public.');
  // No legacy personal event silently becomes private during the terminology change.
  if (!creating && visibility === 'invitation-only' && previousVisibility !== 'invitation-only') {
    throw new InvitationError('public-to-private', 'A published public event cannot become invitation only.');
  }
  return visibility;
}

function actorFromRecords(authUser, profile) {
  // authUser must be the Firebase Admin getUser result, never request.data or
  // the editable phone on users/{uid}. Non-phone sign-in is okay if that same
  // Firebase account has a linked, verified phone number.
  if (!safeId(authUser?.uid) || authUser.disabled || !active(profile, authUser.uid)) return null;
  let phone = null;
  try { phone = normalisePhone(authUser.phoneNumber); } catch { /* Cannot match an invitation without a verified AU mobile. */ }
  return Object.freeze({ uid: authUser.uid, phone, role: profile.role,
    adminCity: typeof profile.adminCity === 'string' ? profile.adminCity.trim().toLowerCase() : '' });
}

function privateEventRights({ kind, event, actor, invitedPhones = [] }) {
  const denied = { canView: false, canManage: false, canRespond: false, canRegister: false,
    canDeleteFromDashboard: false, readOnly: true, reason: 'event-unavailable' };
  if (!['ordinary', 'registration'].includes(kind) || !event || event.accessVersion !== 1
      || event.visibility !== 'invitation-only' || !PERSONAL.has(event.organiserType) || !safeId(event.ownerUid)
      || event.deleted || event.deletedAt) return denied;
  const owns = Boolean(actor) && actor.uid === event.ownerUid;
  const city = typeof event.city === 'string' ? event.city.trim().toLowerCase() : '';
  // Explicit assigned admin scope only. A user's editable defaultCity must not
  // become a way for an admin to acquire another city's private invitations.
  const moderates = Boolean(actor) && (actor.role === 'superAdmin'
    || actor.role === 'admin' && Boolean(actor.adminCity) && Boolean(city) && actor.adminCity === city);
  if (event.hidden === true && !owns) return { ...denied,
    canDeleteFromDashboard: moderates, reason: 'organiser-hidden' };
  const invited = Boolean(actor?.phone) && Array.isArray(invitedPhones) && invitedPhones.length <= 50
    && invitedPhones.includes(actor.phone);
  const published = event.status === (kind === 'registration' ? 'approved' : 'active');
  const historical = ['cancelled', 'canceled', 'archived'].includes(event.status) || Boolean(event.archivedAt);
  if (!owns && !moderates && (!invited || !published && !historical)) return denied;
  const available = published && !historical && !event.hidden && event.active !== false && event.isActive !== false;
  const participant = owns || invited;
  return { canView: true, canManage: owns, canDeleteFromDashboard: owns || moderates,
    canRespond: Boolean(available && participant), canRegister: kind === 'registration' && Boolean(available && participant) && event.registrationOpen === true,
    readOnly: !available, reason: null };
}

function createPrivateEventAccess({ db, getAuthUser, phoneKeySecret }) {
  if (typeof getAuthUser !== 'function' || typeof phoneKeySecret !== 'string' || phoneKeySecret.length < 32) {
    throw new InvitationError('not-configured', 'Private event access is not configured.');
  }
  const keyFor = value => createHmac('sha256', phoneKeySecret).update(value).digest('hex');
  async function read(tx, context) {
    eventSuffix(context.kind, context.eventId);
    if (!safeId(context.actorUid)) throw new InvitationError('unauthorised', 'Sign in to view this invitation.');
    const [authUser, profile, event, list] = await Promise.all([
      getAuthUser(context.actorUid),
      tx.get(db.collection('users').doc(context.actorUid)),
      // New confidential records are isolated from the broadly-readable legacy
      // events collection. Never use this as a client-side filter for /events.
      tx.get(db.collection(context.kind==='registration'?'registrationEvents':'invitationOnlyEvents').doc(context.kind==='registration'?context.eventId:`ordinary:${context.eventId}`)),
      tx.get(db.collection(context.kind==='registration'?'registrationInvitationLists':'whatsappInvitationLists').doc(context.kind==='registration'?context.eventId:keyFor(`ordinary:${context.eventId}`))),
    ]);
    const stored=event.data();
    const value = context.kind==='registration' && stored ? {...stored,kind:'registration',eventId:context.eventId,accessVersion:1} : stored;
    const actor = authUser?.uid === context.actorUid ? actorFromRecords(authUser, profile.data()) : null;
    if (!actor || !value || value.kind !== context.kind || value.eventId !== context.eventId) {
      throw new InvitationError('unavailable', 'Event unavailable.');
    }
    const member=profile.data();
    if(typeof member.fullName!=='string'||!member.fullName.trim()||!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(member.email || '')||typeof member.defaultCity!=='string')throw new InvitationError('unavailable','Complete your member profile before opening invitations.');
    const {BUNDLED_CITY_CATALOGUE,validateCityCatalogue}=await import('../cityCatalogue.mjs');
    const saved=(await tx.get(db.collection('settings').doc('cityCatalogue'))).data();
    const catalogue=saved?validateCityCatalogue(saved):BUNDLED_CITY_CATALOGUE;
    if(!catalogue?.cities.some(city=>city.id===member.defaultCity&&city.enabled))throw new InvitationError('unavailable','Choose an enabled default city.');
    const ownerAuth=value.ownerUid===actor.uid?authUser:await getAuthUser(value.ownerUid);
    const ownerProfile=value.ownerUid===actor.uid?member:(await tx.get(db.collection('users').doc(value.ownerUid))).data();
    if(!ownerAuth||ownerAuth.uid!==value.ownerUid||!actorFromRecords(ownerAuth,ownerProfile))throw new InvitationError('unavailable','Event unavailable.');
    const phones=list.data()?.phones || [];
    const bindingRef=actor.phone && phones.includes(actor.phone)?db.collection(context.kind==='registration'?'registrationInvitees':'privateEventRecipients').doc(keyFor(actor.phone)).collection('events').doc(context.eventId):null;
    const binding=bindingRef?(await tx.get(bindingRef)).data():null;
    const invitedPhones=binding?.boundUid && binding.boundUid!==actor.uid?phones.filter(phone=>phone!==actor.phone):phones;
    const rights = privateEventRights({ kind: context.kind, event: value, actor, invitedPhones });
    return { value, rights, actor, bindingRef, binding };
  }
  async function checkAccess(tx, context) {
    const { rights } = await read(tx, context);
    if (!rights.canView) throw new InvitationError('unavailable', rights.reason === 'organiser-hidden'
      ? 'The organiser has chosen to hide this event.' : 'Event unavailable.');
    // Return rights, not a raw event/guest-list payload. Existing registration
    // poster/address privacy and capability checks must still run afterward.
    return rights;
  }
  async function authoriseEvent(tx, context) {
    const { value, rights } = await read(tx, context);
    if (!rights.canManage || rights.readOnly) throw new InvitationError('unavailable', 'Only the current organiser can send invitations for an available event.');
    return { ownerUid: value.ownerUid, organiserType: value.organiserType, visibility: value.visibility,
      available: true, hidden: Boolean(value.hidden), hostName: value.hostName };
  }
  async function claimAccess(tx,context) {
    const {rights,actor,bindingRef,binding}=await read(tx,context);
    if(!rights.canView)throw new InvitationError('unavailable','Event unavailable.');
    if(bindingRef&&!binding?.boundUid)tx.set(bindingRef,{eventId:context.eventId,...(context.kind==='ordinary'?{kind:'ordinary'}:{}),boundUid:actor.uid});
  }
  async function authoriseRecipient(tx,{kind,eventId,phone,recipientUid}) {
    eventSuffix(kind,eventId);
    if(!safeId(recipientUid))return false;
    let authUser;
    try { authUser=await getAuthUser(recipientUid); }
    catch(error) { if(error.code==='auth/user-not-found')return false;throw error; }
    const profile=(await tx.get(db.collection('users').doc(recipientUid))).data();
    const actor=authUser?.uid===recipientUid?actorFromRecords(authUser,profile):null;
    if(actor?.phone!==phone)return false;
    const binding=(await tx.get(db.collection(kind==='registration'?'registrationInvitees':'privateEventRecipients')
      .doc(keyFor(phone)).collection('events').doc(eventId))).data();
    return !binding?.boundUid || binding.boundUid===recipientUid;
  }
  return { checkAccess, authoriseEvent, claimAccess, authoriseRecipient };
}

module.exports = { actorFromRecords, validateVisibility, privateEventRights, createPrivateEventAccess };
