> Current activation status (26 December 2026): the owner reports Meta App Review
> approval. Production WhatsApp credentials, account/template configuration and
> spending limits are not installed. Sending/webhooks remain disabled. Use
> scripts/setup-whatsapp-secrets.cjs --check for a read-only readiness report and
> scripts/Set-WhatsAppSecrets.ps1 for hidden local credential prompts. Never paste
> credentials into chat or client environment files. Receipt/STOP processing is
> independent of sending; pre-send budget/pause blocks require an explicit owner
> retry and cannot recursively retrigger the worker. Web-only guest opt-outs are
> preserved. The reminder timetable and approved reminder-template contract still
> need owner confirmation before scheduler implementation/activation.
>
> Current URL target (7 December): https://communityconnect.siza.com.au.
>
> 14 December: selected opted-in members and personal sharing are implemented.
> See docs/release/PARTIAL_INVITATIONS_2026_12_14.md for the current activation
> boundary. Matching is limited to selected contacts and owner-bound prior
> guests. New send, worker, webhook and cleanup wiring is gated off pending Meta
> review and provider setup; historical unregistered-factory notes below describe
> the previous staging state.
> The template approval example now uses this domain. An already submitted or
> approved Meta template is not changed by editing this file; verify its actual
> button URL and obtain approval before sending with the new domain.

# Meta invitation integration — prepared, not activated

The user selected direct Meta WhatsApp API on 6 December 2026. On 7 December,
private-event CRUD, access checks and retention were registered through
register-private.js. On 8 December the ordinary-event callables, read-only host
delivery-status callable and private-event cleanup were deployed with the gate
enabled and a stable Secret Manager key. The store-testing profile enables the
ordinary client option; production clients and registration-private visibility
remain separate. See docs/release/PRIVATE_INVITATIONS_TESTING.md.

Meta transport, send/consent handlers, delivery workers and webhook factories remain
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
current owner, excluding provider payloads and consent evidence. Ordinary-event
retention/account closure cleanup is implemented. Prepared messaging cleanup
redacts outbox personal data after 90 days or organiser closure, keeping only an
immutable send-suppression tombstone. It removes consent for closed accounts and
changed verified phones, preserves current-number opt-outs, and exposes stale
sends for review. It does not delete Registration Only answers or their ACLs;
those remain governed by the existing registration deletion workflow.

Consent entries are server-authored evidence records with allowed=true,
scope=event-invitations, current noticeVersion, recordedByUid, recordedAt (epoch
milliseconds), evidenceId and optional revokedAt. Delivery rechecks the current
Admin Auth phone, active profile and invitation UID binding at queue and send
time. No client or host may self-certify another recipient's permission.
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
verification. Phone changes, number recycling and account deletion are checked
again before delivery. An unresolved opt-out is persisted for operator resolution
and pauses all outbound delivery; database failure returns a retryable response.

## Delivery semantics

pending -> sending -> accepted -> sent -> delivered -> read, as reported.
An explicit provider rejection is rejected, not delivered. Timeout, malformed
acceptance, server error and interrupted writes are review-required. There is no
safe blanket retry after an ambiguous external send, so these jobs never
automatically requeue. Provider callbacks correlate using biz_opaque_callback_data,
the provider message ID and the recipient number. Repeated/out-of-order updates
cannot regress a delivered/read status. A crash after provider acceptance can
leave sending; the prepared messaging cleanup marks these stale jobs
to make that uncertainty visible. Signed callbacks can subsequently resolve it.

Bind onStatus to applyStatus and onOptOut to persisted suppression. Webhook
handlers must receive Firebase's original rawBody, not JSON reserialization.
Keep webhook endpoints active when outbound sending is paused so late delivery
updates and opt-outs still persist. Signed payloads have byte/item bounds.
Rejected and uncertain sends are never automatically retried.

## Spending and activation configuration

Delivery fails closed without explicit server-only AUD limits:
maxGlobalMessagesPerDay, maxHostMessagesPerDay, maxGlobalMinorPerDay,
maxHostMinorPerDay and reservationMinorPerMessage. No live budget or Meta price
is assumed. Use conservative per-attempt reservations that cover the actual
approved template's current cost; these are guardrail counters, not billing or
reconciled invoices. Global/organiser reservations and send claims share one
Firestore transaction. All attempts, including uncertain/failed outcomes, keep
their reservation. Counters reset on UTC calendar days. Limits and cost ceilings
must be chosen by the owner before activation. Monetary limits do not guarantee
a provider invoice cap if the configured cost ceiling is insufficient.

Wire authoriseRecipient: access.authoriseRecipient, verified webhook onStatus:
delivery.applyStatus, and onOptOut: createOptOutHandler(...). Register the bounded
createMessagingCleanup scheduler and alert on review-required jobs, unresolved
opt-outs and budget blocks. Messaging cleanup, workers and webhook factories
remain unregistered. Ordinary private storage/access/status and its identity
secret are deployed separately; no Meta secret or live sender was activated.
Use backend/firebase.private-emulator.json for the private-event rules scenario;
the registration-emulator deny-all fixture is not an authenticated rules test.

All account IDs and template/language/API version values come from server
configuration. Access token, Meta App Secret, webhook verify token and phone
HMAC secret belong in Secret Manager. No EXPO_PUBLIC/VITE secret configuration.

Run `npm run test:whatsapp-invitations` from the native repository root.
See docs/release/WHATSAPP_META_SETUP_2026_12_06.md for setup and remaining gates.
