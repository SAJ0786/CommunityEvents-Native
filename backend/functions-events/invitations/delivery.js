'use strict';

const { createHmac, randomUUID } = require('node:crypto');
const { InvitationError, normalisePhone, eventSuffix, safeId } = require('./meta-client');
const { hasCurrentConsent } = require('./consent');
const { prepareBudget } = require('./budget');
const TERMINAL = new Set(['accepted', 'sent', 'delivered', 'read', 'failed', 'sending', 'review-required', 'rejected', 'retired']);
const RANK = { sending: 0, accepted: 1, sent: 2, failed: 3, delivered: 4, read: 5 };

// Server-only service. Deliberately not exported as Firebase functions until
// private event access and verified-recipient consent are integrated in both clients.
function createInvitationDelivery({ db, client, authoriseEvent, authoriseRecipient = async () => false, limits,
  enabled = () => false, phoneKeySecret, now = () => Date.now() }) {
  if (typeof phoneKeySecret !== 'string' || phoneKeySecret.length < 32 || typeof authoriseEvent !== 'function') {
    throw new InvitationError('not-configured', 'Invitation authorisation is not configured.');
  }
  const keyFor = value => createHmac('sha256', phoneKeySecret).update(value).digest('hex');
  const phoneKey = phone => keyFor(normalisePhone(phone));
  const listRef = (kind, id) => db.collection(kind==='registration'?'registrationInvitationLists':'whatsappInvitationLists').doc(kind==='registration'?id:keyFor(`ordinary:${id}`));
  const jobRef = id => db.collection('whatsappInvitationOutbox').doc(id);
  const consentRef = phone => db.collection('whatsappInvitationConsent').doc(phoneKey(phone));
  function checkEnabled() {
    if (!enabled()) throw new InvitationError('disabled', 'WhatsApp invitations are not available yet.');
  }
  async function event(tx, context) {
    if (!safeId(context.actorUid)) throw new InvitationError('unauthorised', 'Sign in as the organiser.');
    eventSuffix(context.kind, context.eventId);
    // Mandatory integration hook: read current server-owned event/profile/ACL in
    // this transaction; never authorise from a client-supplied event or role.
    const value = await authoriseEvent(tx, context);
    if (!value || value.ownerUid !== context.actorUid || value.visibility !== 'invitation-only'
        || !['personal', 'private'].includes(value.organiserType) || value.hidden
        || value.available !== true || typeof value.hostName !== 'string' || !value.hostName.trim()
        || value.hostName.length > 80 || /[\u0000-\u001f\u007f]/.test(value.hostName)) {
      throw new InvitationError('unavailable', 'The organiser cannot send invitations for this event.');
    }
    return value;
  }
  const allowed = async (tx, context, phone, consent) => hasCurrentConsent(consent, now())
    && await authoriseRecipient(tx, { ...context, phone, recipientUid: consent.recordedByUid }) === true;

  async function addInvitees(context, numbers) {
    checkEnabled();
    if (!Array.isArray(numbers) || !numbers.length || numbers.length > 100) throw new InvitationError('invalid-invitees', 'Select up to 50 unique mobile numbers.');
    const selected = [...new Set(numbers.map(normalisePhone))];
    return db.runTransaction(async tx => {
      await event(tx, context);
      const ref = listRef(context.kind, context.eventId);
      const existing = (await tx.get(ref)).data();
      const phones = [...new Set([...(existing?.phones || []), ...selected])];
      if (phones.length > 50) throw new InvitationError('invite-limit', 'An event can have at most 50 unique invited mobile numbers.');
      tx.set(ref, { kind: context.kind, eventId: context.eventId, phones, updatedAt: now() });
      return { total: phones.length, added: phones.length - (existing?.phones?.length || 0) };
    });
  }

  async function queue(context, selectedPhones = null) {
    checkEnabled();
    if(selectedPhones!==null&&(!Array.isArray(selectedPhones)||!selectedPhones.length||selectedPhones.length>50))throw new InvitationError('invalid-invitees','Choose up to 50 guests.');
    const selection=selectedPhones===null?null:[...new Set(selectedPhones.map(normalisePhone))];
    return db.runTransaction(async tx => {
      const current = await event(tx, context);
      const list = (await tx.get(listRef(context.kind, context.eventId))).data();
      const phones = selection===null?(list?.phones || []):selection.filter(phone=>list?.phones?.includes(phone));
      if (!phones.length || phones.length > 50) throw new InvitationError('invalid-invitees', 'Save the invitation list first.');
      const reads = [];
      for (const phone of phones) {
        const id = keyFor(`${context.kind}:${context.eventId}:${phone}`);
        const ref = jobRef(id);
        const previous = (await tx.get(ref)).data(), consent = (await tx.get(consentRef(phone))).data();
        reads.push({ id, ref, phone, previous, permitted: await allowed(tx, context, phone, consent) });
      }
      const result = { queued: 0, consentRequired: 0, alreadyAttempted: 0 };
      for (const item of reads) {
        // A request ID supplied by the caller cannot create another send. The
        // immutable event+phone key prevents double taps/concurrent retries.
        if (item.previous && (item.previous.state==='pending'||TERMINAL.has(item.previous.state))) { result.alreadyAttempted++; continue; }
        const state = item.permitted ? 'pending' : 'consent-required';
        result[state === 'pending' ? 'queued' : 'consentRequired']++;
        tx.set(item.ref, { kind: context.kind, eventId: context.eventId, ownerUid: context.actorUid,
          phone: item.phone, hostName: current.hostName.trim(), state, queuedAt: now() });
      }
      return result;
    });
  }

  async function deliver(id) {
    checkEnabled();
    if (!/^[a-f0-9]{64}$/.test(id || '')) throw new InvitationError('invalid-job', 'Invalid invitation reference.');
    const ref = jobRef(id);
    const attemptId = randomUUID();
    const job = await db.runTransaction(async tx => {
      const value = (await tx.get(ref)).data();
      if (value?.state !== 'pending') return null;
      const control = (await tx.get(db.collection('whatsappInvitationControl').doc('outbound'))).data();
      if (control?.paused === true) {
        tx.set(ref, { ...value, state:'blocked', reason: 'outbound-paused', updatedAt: now() }); return null;
      }
      try { await event(tx, { actorUid: value.ownerUid, kind: value.kind, eventId: value.eventId }); }
      catch (error) {
        if (!(error instanceof InvitationError)) throw error;
        tx.set(ref, { ...value, state: 'cancelled', reason: 'event-unavailable', updatedAt: now() }); return null;
      }
      const list = (await tx.get(listRef(value.kind, value.eventId))).data();
      const consent = (await tx.get(consentRef(value.phone))).data();
      if (!list?.phones?.includes(value.phone) || !await allowed(tx, value, value.phone, consent)) {
        tx.set(ref, { ...value, state: 'consent-required', reason: 'recipient-or-permission-changed', updatedAt: now() }); return null;
      }
      let budget;
      try { budget = await prepareBudget({ tx, db, keyFor, ownerUid: value.ownerUid, now: now(), limits }); }
      catch (error) {
        if (!(error instanceof InvitationError)) throw error;
        tx.set(ref, { ...value, state:'blocked', reason: error.code, updatedAt: now() }); return null;
      }
      budget.write();
      tx.set(ref, { ...value, state: 'sending', reason: null, attemptId, startedAt: now(), budgetDay: budget.day, reservedMinor: budget.reservedMinor });
      return value;
    });
    if (!job) return { attempted: false };
    let outcome;
    try { outcome = await client.send({ ...job, jobId: id }); }
    catch { outcome = { state: 'review-required', reason: 'provider-outcome-unknown' }; }
    await db.runTransaction(async tx => {
      const current = (await tx.get(ref)).data();
      if (current?.attemptId !== attemptId) return;
      // A signed webhook may arrive before the HTTP response. Never regress it.
      if (['sent', 'delivered', 'read', 'failed'].includes(current.state)) return;
      tx.set(ref, { ...current, ...outcome, updatedAt: now() });
    });
    return { attempted: true };
  }

  async function applyStatus(status) {
    const id = status?.biz_opaque_callback_data;
    if (!/^[a-f0-9]{64}$/.test(id || '') || !['sent', 'delivered', 'read', 'failed'].includes(status.status)
        || typeof status.id !== 'string' || !status.id.startsWith('wamid.') || status.id.length > 512) return false;
    let phone;
    try { phone = normalisePhone(status.recipient_id); } catch { return false; }
    return db.runTransaction(async tx => {
      const ref = jobRef(id), current = (await tx.get(ref)).data();
      if (!current?.attemptId || current.phone !== phone || current.messageId && current.messageId !== status.id) return false;
      if ((RANK[status.status] ?? -1) <= (RANK[current.state] ?? -1)) return false;
      tx.set(ref, { ...current, messageId: status.id, state: status.status, updatedAt: now(),
        ...(status.status==='delivered'?{deliveredAt:current.deliveredAt||now()}:status.status==='read'?{deliveredAt:current.deliveredAt||now(),readAt:current.readAt||now()}:{}),
        ...(status.status === 'failed' ? { providerCode: Number.isSafeInteger(status.errors?.[0]?.code) ? status.errors[0].code : null } : {}) });
      return true;
    });
  }
  async function revokeConsent({ phone }) {
    // Only call this from the verified webhook or an authenticated settings
    // handler using the caller's verified phone. Not a public callable itself.
    const ref = consentRef(phone);
    await db.runTransaction(async tx => {
      const previous = (await tx.get(ref)).data() || {};
      tx.set(ref, { ...previous, allowed: false, scope: 'event-invitations', revokedAt: now() });
    });
  }
  async function markStale(id) {
    if (!/^[a-f0-9]{64}$/.test(id || '')) throw new InvitationError('invalid-job', 'Invalid invitation reference.');
    return db.runTransaction(async tx => {
      const ref = jobRef(id), current = (await tx.get(ref)).data();
      if (current?.state !== 'sending' || current.startedAt > now() - 600000) return false;
      tx.set(ref, { ...current, state: 'review-required', reason: 'interrupted-delivery', updatedAt: now() });
      return true;
    });
  }
  return { addInvitees, queue, deliver, applyStatus, revokeConsent, markStale, phoneKey };
}
module.exports = { createInvitationDelivery };
