'use strict';
const CONSENT_VERSION = 'whatsapp-invitations-reminders-v2';
const CONSENT_TEXT = 'Send me event invitations and reminders on WhatsApp from Community Connect Australia. I can opt out anytime.';
function hasCurrentConsent(value, now) {
  return value?.allowed === true && value.scope === 'event-invitations-and-reminders' && !value.revokedAt
    && value.noticeVersion === CONSENT_VERSION && typeof value.recordedByUid === 'string' && Boolean(value.recordedByUid)
    && typeof value.evidenceId === 'string' && Boolean(value.evidenceId)
    && Number.isFinite(value.recordedAt) && value.recordedAt <= now;
}
module.exports = { CONSENT_VERSION, CONSENT_TEXT, hasCurrentConsent };
