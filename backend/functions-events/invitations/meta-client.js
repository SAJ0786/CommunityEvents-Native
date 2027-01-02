'use strict';

const { createHmac, timingSafeEqual } = require('node:crypto');
class InvitationError extends Error {
  constructor(code, message) { super(message); this.code = code; }
}
const safeId = value => typeof value === 'string' && /^[A-Za-z0-9_-]{1,128}$/.test(value);

function normalisePhone(value) {
  if (typeof value !== 'string' || value.length > 40 || !/^[+\d ().-]+$/.test(value)) {
    throw new InvitationError('invalid-phone', 'Enter a valid Australian mobile number.');
  }
  let number = value.replace(/[ ().-]/g, '');
  if (/^04\d{8}$/.test(number)) number = '+61' + number.slice(1);
  if (/^614\d{8}$/.test(number)) number = '+' + number;
  if (!/^\+614\d{8}$/.test(number)) throw new InvitationError('invalid-phone', 'Enter a valid Australian mobile number.');
  return number;
}

function eventSuffix(kind, eventId) {
  if (!['ordinary', 'registration'].includes(kind) || !safeId(eventId)) {
    throw new InvitationError('invalid-event', 'Choose a valid event.');
  }
  // Matches both clients' existing event-card links; never a registration form.
  return `${kind === 'registration' ? 'registration' : 'event'}=${eventId}`;
}

function verifySignature(rawBody, signature, appSecret) {
  if (!Buffer.isBuffer(rawBody) || typeof signature !== 'string'
      || !/^sha256=[a-f0-9]{64}$/.test(signature) || typeof appSecret !== 'string' || !appSecret) return false;
  const expected = createHmac('sha256', appSecret).update(rawBody).digest();
  return timingSafeEqual(expected, Buffer.from(signature.slice(7), 'hex'));
}

function createMetaClient({ accessToken, phoneNumberId, graphVersion, templateName, language,
  templateButtonUrl='https://communityconnect.siza.com.au/?{{1}}',templateKind='invitation',fetchImpl = globalThis.fetch, timeoutMs = 15000 }) {
  if (typeof accessToken !== 'string' || !accessToken.trim() || !/^\d{5,30}$/.test(phoneNumberId || '')
      || !/^v\d+\.0$/.test(graphVersion || '') || !/^[a-z0-9_]{1,512}$/.test(templateName || '')
      || !/^[a-z]{2,3}(?:_[A-Z]{2})?$/.test(language || '') || typeof fetchImpl !== 'function'
      ||!['https://communityconnect.siza.com.au/?{{1}}','https://communityconnect.siza.com.au/{{1}}'].includes(templateButtonUrl)
      ||!['invitation','reminder'].includes(templateKind)) {
    throw new InvitationError('not-configured', 'WhatsApp sending is not configured.');
  }
  const endpoint = `https://graph.facebook.com/${graphVersion}/${phoneNumberId}/messages`;
  async function send({ phone, hostName, eventName, dateLabel, timeLabel, kind, eventId, jobId }) {
    const to = normalisePhone(phone).slice(1);
    // Meta may normalise the editor's trailing question mark out of the saved
    // prefix. Supply it in the suffix only when absent from the approved URL.
    const suffix = (templateButtonUrl==='https://communityconnect.siza.com.au/{{1}}'?'?':'')+eventSuffix(kind, eventId);
    if (!safeId(jobId) || typeof hostName !== 'string' || !hostName.trim()
        || hostName.length > 80 || /[\u0000-\u001f\u007f]/.test(hostName)) {
      throw new InvitationError('invalid-message', 'Invitation details are invalid.');
    }
    const fields=templateKind==='reminder'?[eventName,hostName,dateLabel,timeLabel]:[hostName];
    if(fields.some(value=>typeof value!=='string'||!value.trim()||value.length>120||/[\u0000-\u001f\u007f]/.test(value)))throw new InvitationError('invalid-message','Template details are invalid.');
    const payload = {
      messaging_product: 'whatsapp', recipient_type: 'individual', to, type: 'template',
      biz_opaque_callback_data: jobId,
      template: { name: templateName, language: { code: language }, components: [
        { type: 'body', parameters: fields.map(text=>({type:'text',text:text.trim()})) },
        { type: 'button', sub_type: 'url', index: '0', parameters: [{ type: 'text', text: suffix }] },
      ] },
    };
    let response;
    try {
      response = await fetchImpl(endpoint, {
        method: 'POST', redirect: 'error',
        headers: { Authorization: `Bearer ${accessToken}`, 'Content-Type': 'application/json' },
        body: JSON.stringify(payload), signal: AbortSignal.timeout(timeoutMs),
      });
    } catch {
      // A timeout/reset may happen after Meta accepted the message. No blind resend.
      return { state: 'review-required', reason: 'provider-outcome-unknown' };
    }
    let body;
    try { body = await response.json(); } catch { body = {}; }
    const providerCode = Number.isSafeInteger(body?.error?.code) ? body.error.code : null;
    if (!response.ok) {
      if (response.status >= 400 && response.status < 500 && response.status !== 408) {
        return { state: 'rejected', providerCode, retryable: response.status === 429 };
      }
      return { state: 'review-required', reason: 'provider-outcome-unknown', providerCode };
    }
    const messageId = body?.messages?.[0]?.id;
    if (typeof messageId !== 'string' || !messageId.startsWith('wamid.') || messageId.length > 512) {
      return { state: 'review-required', reason: 'missing-provider-confirmation' };
    }
    return { state: 'accepted', messageId };
  }
  return { send };
}

module.exports = { InvitationError, safeId, normalisePhone, eventSuffix, verifySignature, createMetaClient };
