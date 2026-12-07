'use strict';
const CONSENT_VERSION = 'whatsapp-event-invitations-v1';
const CONSENT_TEXT = 'I agree to receive event invitations through WhatsApp from Community Connect Australia. I can stop these messages at any time.';
function hasCurrentConsent(value, now) {
  return value?.allowed === true && value.scope === 'event-invitations' && !value.revokedAt
    && value.noticeVersion === CONSENT_VERSION && typeof value.recordedByUid === 'string' && Boolean(value.recordedByUid)
    && typeof value.evidenceId === 'string' && Boolean(value.evidenceId)
    && Number.isFinite(value.recordedAt) && value.recordedAt <= now;
}
module.exports = { CONSENT_VERSION, CONSENT_TEXT, hasCurrentConsent };
