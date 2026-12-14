# Member invitations and personal sharing

Hosts have two choices on ordinary invitation-only event creation/editing and
Manage invitation. The app-member picker shows names and verified AU mobile
numbers in a scrollable multi-select tray. Available previous-guest/contact
matches are combined and visible before typing; search filters the list. Native
FlatList virtualizes large lists without a 100-member display cutoff. Older
previous-event pages load through the explicit Load more button. Personal sharing generates the
existing signed invitation link for the host's WhatsApp, SMS or email. An optional
form checkbox opens the share sheet after saving. Cancellation never reports a
message as sent or removes the saved event. Failures after saving return to the
existing event rather than creating another event.

The picker is restricted to selected phone contacts and UID-bound guests from
that host's own events. It is not a member directory. Contacts are read locally
using the existing Expo Contacts API. Only numbers explicitly selected for
checking (at most 50 per request) are processed by the matching endpoint; names
and unselected contacts are not uploaded. Lookup requests retain a rate counter,
not queried contact lists. Matching requires an active complete member profile,
Firebase Admin verified phone, current global invitation/reminder consent and
matching consent UID. Event-only reminders are insufficient for new invitations.
Previous guests also require their original UID binding to prevent disclosure
after number recycling. Profiles and consent remain directly client-inaccessible.

Selection grants the member private event access without changing their RSVP.
Existing responses, joins and event reminder consent survive repeat selections.
Shared-link acceptance retains SMS verification, Going default and deduplication.
The 50-guest event limit applies across both routes. Registration-only events
retain their existing flow and independent rollout gate.

The server rechecks consent and identity at selection, queue and delivery.
Only selected saved members enter the queue; other guests are not messaged
implicitly. Deterministic event/phone jobs and atomic worker claims prevent
repeat sends. Duplicate selections avoid unnecessary guest/list writes. Personal
shares do not provide delivery/read receipts; those apply to business API sends.

## Activation boundary

Meta App Review was last reported as in progress. Matching/selection endpoints
can run now with sendingEnabled=false: eligible selections are saved, but no
outbox jobs or real messages are created. Hosts can share personally or return
after activation to request sending. Activation does not automatically flush
previous selections.

Outbound registration requires WHATSAPP_INVITATIONS_ENABLED=true,
WHATSAPP_APPROVAL_CONFIRMED=true and WHATSAPP_WEBHOOK_ENABLED=true. Also required:

- Real WHATSAPP_PHONE_NUMBER_ID and WHATSAPP_MESSAGING_ACCOUNT_ID.
- WHATSAPP_GRAPH_VERSION, WHATSAPP_INVITATION_TEMPLATE,
  WHATSAPP_TEMPLATE_LANGUAGE and WHATSAPP_TEMPLATE_APPROVED=true.
- WHATSAPP_INVITATION_LIMITS JSON: currency AUD and positive integer
  maxGlobalMessagesPerDay, maxHostMessagesPerDay, maxGlobalMinorPerDay,
  maxHostMinorPerDay and reservationMinorPerMessage. Owner chooses these limits.
- Secret Manager WHATSAPP_ACCESS_TOKEN, WHATSAPP_APP_SECRET,
  WHATSAPP_VERIFY_TOKEN and existing PRIVATE_EVENT_PHONE_KEY.
- Verified webhook subscription and controlled receipt/STOP/opt-out acceptance.

Keep the webhook enabled independently when outbound is paused. Worker, webhook
and messaging cleanup are conditionally registered for the later activation
deployment; none are deployed or enabled by the matching/selection-only release.
No native modules, SDKs, permissions, entitlements, IDs or dependencies changed.
The compatible interface is delivered by OTA; backend functions deploy separately.

## Validation

105 focused invitation/access/consent/cleanup cases and 333 web cases passed.
Source/UI binding and native release checks passed. The web shared API contract
is synchronized. Browser adapter QA of actual presentation components passed at
320/390/768 pixels: previous/contact selection, selected-only contact payload,
personal sharing, existing attendance/trays and no horizontal overflow. This
does not replace physical-device acceptance. All QA guests/provider responses
are synthetic; no production user records or real SMS/WhatsApp messages used.

Deployment, emulator and OTA publication evidence follows after verification.
