'use strict';
const { timingSafeEqual } = require('node:crypto');
const { verifySignature } = require('./meta-client');
const equal = (a, b) => typeof a === 'string' && typeof b === 'string'
  && Buffer.byteLength(a) === Buffer.byteLength(b) && timingSafeEqual(Buffer.from(a), Buffer.from(b));

function createMetaWebhook({ appSecret, verifyToken, phoneNumberId, messagingAccountId, onStatus, onOptOut }) {
  if (!appSecret || !verifyToken || !/^\d+$/.test(phoneNumberId || '') || !/^\d+$/.test(messagingAccountId || '')
      || typeof onStatus !== 'function' || typeof onOptOut !== 'function') throw Error('Meta webhook is not configured.');
  return async (req, res) => {
    if (req.method === 'GET') {
      const challenge = req.query?.['hub.challenge'];
      if (req.query?.['hub.mode'] !== 'subscribe' || !equal(req.query?.['hub.verify_token'], verifyToken)
          || typeof challenge !== 'string' || !/^\d{1,100}$/.test(challenge)) return res.status(403).send('Forbidden');
      return res.status(200).send(challenge);
    }
    if (req.method !== 'POST') return res.status(405).send('Method not allowed');
    if (!verifySignature(req.rawBody, req.get('x-hub-signature-256'), appSecret)) return res.status(403).send('Forbidden');
    let payload;
    try { payload = JSON.parse(req.rawBody.toString('utf8')); } catch { return res.status(400).send('Invalid JSON'); }
    if (payload.object !== 'whatsapp_business_account' || !Array.isArray(payload.entry)) return res.status(400).send('Invalid payload');
    try {
      for (const entry of payload.entry) {
        if (entry.id !== messagingAccountId) continue;
        for (const change of entry.changes || []) {
          const value = change.value;
          if (change.field !== 'messages' || value?.metadata?.phone_number_id !== phoneNumberId) continue;
          for (const status of value.statuses || []) await onStatus(status);
          for (const message of value.messages || []) {
            const text = message.type === 'text' ? message.text?.body
              : message.type === 'button' ? message.button?.text
              : message.type === 'interactive' ? message.interactive?.button_reply?.title : null;
            if (typeof text === 'string' && /^(stop|unsubscribe|opt out|stop invitations)$/i.test(text.trim())) {
              // Can be phone or BSUID-only; integration must persist suppression
              // before acknowledging, and must not infer consent from other replies.
              await onOptOut({ phone: message.from || null, userId: message.from_user_id || null, messageId: message.id });
            }
          }
        }
      }
    } catch { return res.status(503).send('Retry later'); }
    return res.status(200).send('EVENT_RECEIVED');
  };
}
module.exports = { createMetaWebhook };
