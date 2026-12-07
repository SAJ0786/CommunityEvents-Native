> Current URL target (7 December): https://communityconnect.siza.com.au.
> The template approval example now uses this domain. An already submitted or
> approved Meta template is not changed by editing this file; verify its actual
> button URL and obtain approval before sending with the new domain.

# Meta invitation integration — prepared, not activated

The user selected direct Meta WhatsApp API on 6 December 2026. On 7 December,
private-event CRUD, access checks and retention were registered through
register-private.js, behind PRIVATE_EVENTS_ENABLED=false by default. These
exports are source changes only: they have not been deployed or activated.

Meta transport, send handlers, delivery workers and webhook factories remain
unregistered and disabled. Creating an invitation list sends no messages.
Business verification is approved. The owner confirmed successful real-sender
API delivery from +61 466 569 225 on 7 December, with production Phone Number ID
1531507963372981. Messaging Account ID association, coexistence, exact template
approval and webhook/opt-out acceptance remain to be confirmed. Tech Provider
App Review is separate from this successful own-sender API test.

- private-events.js: confidential ordinary event CRUD, verified member/phone ACL,
  UID-bound mobile indexes, owner-only changes, attendance and 50-number limit.
- register-private.js: App Check callables and a gated cleanup scheduler.
- cleanup-private.js: bounded, retryable event/account/90-day retention cleanup.
- meta-client.js: Node 22 fetch adapter, approved template, strict AU mobiles,
  fixed Meta endpoint, bounded request timeout, redacted outcome classification,
  raw-body webhook signature verification.
- delivery.js: dependency-injected Firestore list/outbox and consent checks.
  Requires a real server-side authoriseEvent transaction hook before integration.
- webhook.js: HTTP handler factory with GET verification, POST HMAC, correct
  account/number filtering, status callbacks and STOP handling callbacks.
- access-policy.js: staged confidential-event access/visibility policy and
  transaction hook using Firebase Admin phone identity and server profiles.
- handlers.js: callable handler factory for owner-only list additions, saved-list
  queueing/status and the caller's own versioned WhatsApp consent preference.
  Requires Firebase Auth and App Check context. No function is registered yet.
- template.example.json: proposed approval request, not an approved template.

## Integration contract

authoriseEvent(tx, {actorUid, kind, eventId}) MUST read the current event and active
account in the transaction. The actor UID comes from verified Firebase auth, not
request.data. Return only trusted fields: ownerUid, organiserType, visibility,
available, hidden, hostName. The service additionally requires current ownership,
personal/private organiser type, invitation-only visibility and availability.
No implicit admin override permits sending as another organiser.

The access hook reads ordinary events from invitationOnlyEvents/ordinary:{id}
and registration events from registrationEvents/{id}, with separate server-only
invitation lists and UID-bound indexes. Confidential ordinary records never
enter /events unless the organiser explicitly publishes them. Native/web
screens, registration ACL and calendar/reminder/stream guards are implemented
behind default-off client/server gates. Existing organiserType=private means
personal organiser, not confidential visibility.

See docs/release/PRIVATE_EVENTS_AND_SDK27_2026_12_07.md for activation order,
validation evidence, deliberate first-version limits and remaining release gates.

Persist only selected AU numbers, deduplicated and normalised, max 50 per event.
List creation/additions do not send. queue() accepts only event context, reads
the saved list and queues one deterministic HMAC-indexed job per event+phone.
Consent-required is distinct from pending; being in a host's address book is
not permission for our business to send WhatsApp messages. Keep the phone index
secret stable; rotating it requires a deduplication/consent migration.

Use private server-only Firestore collections whatsappInvitationLists,
whatsappInvitationOutbox and whatsappInvitationConsent. Current rules deny
unknown collections; retain direct-client denial when integrating. Any host
status/list view must be a separately authorised callable, never a public
collection read. The prepared handler returns at most 50 safe status rows to the
current owner, excluding provider payloads and consent evidence. Ordinary-event retention/account closure cleanup is implemented; registration
invitation-list retention and messaging evidence/outbox cleanup still need their
release lifecycle policy completed before activation.

Consent entries are server-authored evidence records with allowed=true,
scope=event-invitations, recordedAt (epoch milliseconds), evidenceId and optional
revokedAt. No client or host may self-certify another recipient's permission.
Implement the first-time nonmember permission workflow before activation. A
general inbound greeting never grants consent. Verified STOP callbacks call
revokeConsent(), suppressing future invitations across the Community Connect
sender; recheck consent at delivery time. Recipient usernames/BSUID-only webhook
events require persistent identity mapping or quarantining for resolution;
do not silently acknowledge an unresolvable opt-out. No automatic SMS fallback.

The prepared preference handlers bind records to Admin Auth phoneNumber and the
authenticated UID. They ignore caller-supplied phone numbers and require the
current notice version. Registration must use enforceAppCheck:true; the context
guard in the factory is additional validation, not a substitute for middleware
verification. Phone changes, number recycling and account deletion still need
explicit consent/identity lifecycle handling before activation.

## Delivery semantics

pending -> sending -> accepted -> sent -> delivered -> read, as reported.
An explicit provider rejection is rejected, not delivered. Timeout, malformed
acceptance, server error and interrupted writes are review-required. There is no
safe blanket retry after an ambiguous external send, so these jobs never
automatically requeue. Provider callbacks correlate using biz_opaque_callback_data,
the provider message ID and the recipient number. Repeated/out-of-order updates
cannot regress a delivered/read status. A crash after provider acceptance can
leave sending; a future scheduled reconciler must call markStale on stale jobs
to make that uncertainty visible. Signed callbacks can subsequently resolve it.

Bind onStatus to applyStatus and onOptOut to persisted suppression. Webhook
handlers must receive Firebase's original rawBody, not JSON reserialization.
Keep webhook endpoints active when outbound sending is paused so late delivery
updates and opt-outs still persist. Add payload bounds, queue monitoring,
per-host/global spending limits, abuse limits and an explicit safe-retry flow
for confirmed rejections during the deployment integration.

All account IDs and template/language/API version values come from server
configuration. Access token, Meta App Secret, webhook verify token and phone
HMAC secret belong in Secret Manager. No EXPO_PUBLIC/VITE secret configuration.

Run `npm run test:whatsapp-invitations` from the native repository root.
See docs/release/WHATSAPP_META_SETUP_2026_12_06.md for setup and remaining gates.
