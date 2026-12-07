'use strict';

const { createHmac, randomUUID } = require('node:crypto');
const { actorFromRecords } = require('./access-policy');
const { InvitationError, safeId, eventSuffix } = require('./meta-client');
const CONSENT_VERSION = 'whatsapp-event-invitations-v1';
const CONSENT_TEXT = 'I agree to receive event invitations through WhatsApp from Community Connect Australia. I can stop these messages at any time.';
const STATES = new Set(['pending', 'consent-required', 'sending', 'accepted', 'sent', 'delivered', 'read',
  'failed', 'rejected', 'review-required', 'cancelled']);

// Callable handler factory only, not a deployed export. Production registration
// MUST set enforceAppCheck:true as well as passing verified Firebase context.
function createInvitationHandlers({ db, getAuthUser, delivery, access, phoneKeySecret, enabled = () => false, now = () => Date.now() }) {
  if (typeof getAuthUser !== 'function' || typeof phoneKeySecret !== 'string' || phoneKeySecret.length < 32) {
    throw new InvitationError('not-configured', 'Invitation endpoints are not configured.');
  }
  const keyFor = value => createHmac('sha256', phoneKeySecret).update(value).digest('hex');
  async function actor(request) {
    if (!enabled()) throw new InvitationError('disabled', 'Invitations are not available yet.');
    if (!request.app?.appId) throw new InvitationError('app-check-required', 'Please open the current Community Connect app.');
    const uid = request.auth?.uid;
    if (!safeId(uid) || request.auth.token?.firebase?.sign_in_provider === 'anonymous') throw new InvitationError('unauthorised', 'Sign in to continue.');
    const [authUser, snapshot] = await Promise.all([getAuthUser(uid), db.collection('users').doc(uid).get()]);
    const current = authUser?.uid === uid ? actorFromRecords(authUser, snapshot.data()) : null;
    if (!current?.phone) throw new InvitationError('unauthorised', 'An active account with a verified Australian mobile number is required.');
    return current;
  }
  function context(request, current) {
    const { kind, eventId } = request.data || {};
    eventSuffix(kind, eventId);
    return { actorUid: current.uid, kind, eventId };
  }
  async function addPrivateEventInvitees(request) {
    const current = await actor(request);
    return delivery.addInvitees(context(request, current), request.data?.numbers);
  }
  async function sendPrivateEventInvitations(request) {
    const current = await actor(request);
    // No numbers, message text, sender, role or UID from this payload enter the
    // queue. It reads only the previously saved event invitation list.
    return delivery.queue(context(request, current));
  }
  async function getPrivateEventInvitationStatus(request) {
    const current = await actor(request), ctx = context(request, current);
    return db.runTransaction(async tx => {
      const rights = await access.checkAccess(tx, ctx);
      if (!rights.canManage) throw new InvitationError('unauthorised', 'Only the organiser may view the invitation list.');
      const list = (await tx.get(db.collection(ctx.kind==='registration'?'registrationInvitationLists':'whatsappInvitationLists').doc(ctx.kind==='registration'?ctx.eventId:keyFor(`ordinary:${ctx.eventId}`)))).data();
      const phones = list?.phones || [];
      if (!Array.isArray(phones) || phones.length > 50) throw new InvitationError('invalid-list', 'The invitation list needs review.');
      const rows = [];
      for (const phone of phones) {
        const job = (await tx.get(db.collection('whatsappInvitationOutbox').doc(keyFor(`${ctx.kind}:${ctx.eventId}:${phone}`)))).data();
        rows.push({ phone, state: !job ? 'not-queued' : STATES.has(job.state) ? job.state : 'review-required',
          updatedAt: Number.isFinite(job?.updatedAt) ? job.updatedAt : Number.isFinite(job?.queuedAt) ? job.queuedAt : null });
      }
      // Do not expose provider payloads/IDs, tokens, consent evidence or errors
      // containing another person's data to any client, including the owner.
      return { kind: ctx.kind, eventId: ctx.eventId, total: rows.length, invitations: rows };
    });
  }
  async function getMyWhatsAppInvitationPreference(request) {
    const current = await actor(request);
    const saved = (await db.collection('whatsappInvitationConsent').doc(delivery.phoneKey(current.phone)).get()).data();
    return { allowed: saved?.allowed === true && saved.scope === 'event-invitations' && !saved.revokedAt
        && saved.recordedByUid === current.uid && saved.noticeVersion === CONSENT_VERSION
        && typeof saved.evidenceId === 'string' && Boolean(saved.evidenceId)
        && Number.isFinite(saved.recordedAt) && saved.recordedAt <= now(),
      noticeVersion: CONSENT_VERSION, notice: CONSENT_TEXT };
  }
  async function setMyWhatsAppInvitationPreference(request) {
    const current = await actor(request), data = request.data || {};
    if (typeof data.allowed !== 'boolean' || data.noticeVersion !== CONSENT_VERSION) {
      throw new InvitationError('invalid-consent', 'Review the current WhatsApp invitation preference before saving.');
    }
    const ref = db.collection('whatsappInvitationConsent').doc(delivery.phoneKey(current.phone));
    const recordedAt = now(), evidenceId = randomUUID();
    await db.runTransaction(async tx => {
      const previous = (await tx.get(ref)).data() || {};
      tx.set(ref, { allowed: data.allowed, scope: 'event-invitations', noticeVersion: CONSENT_VERSION,
        recordedByUid: current.uid, evidenceId, recordedAt,
        ...(data.allowed ? {} : { revokedAt: recordedAt }),
        // Retain only a previous revocation timestamp, not old recipient data.
        ...(previous.revokedAt ? { lastRevokedAt: previous.revokedAt } : {}) });
    });
    return { allowed: data.allowed, noticeVersion: CONSENT_VERSION };
  }
  return { addPrivateEventInvitees, sendPrivateEventInvitations, getPrivateEventInvitationStatus,
    getMyWhatsAppInvitationPreference, setMyWhatsAppInvitationPreference };
}
module.exports = { createInvitationHandlers, CONSENT_VERSION, CONSENT_TEXT };
