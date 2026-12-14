# Member invitations and personal sharing

## Known-number search correction, 14 December

A targeted read-only diagnostic confirmed that the reported guest has an active,
complete verified account and current matching-UID WhatsApp invitation consent.
No account, consent or guest-list records were changed by the diagnostic.
The member picker previously compared local 04 searches literally against +614
numbers, and its initial list contains previous guests and explicitly checked
contacts rather than every opted-in account. The shared search helper now accepts
local/international/formatted numbers and preserves the full untruncated list.
Hosts may also enter a complete known AU mobile and explicitly press Check this
mobile number. It uses the existing consent-protected selected-contact lookup;
typing alone does not query accounts, names are not uploaded, and a successful
match is not automatically selected or invited. No global directory is exposed.
No new backend deployment, native dependencies, permissions or build is required.
15 focused native tests and actual UI adapter checks at 320/390/768px passed,
including local-number filtering, no query while typing and exact-number lookup.
The 333 web tests passed with the shared helper kept identical.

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

## Verified publication, 14 December 2026

- Implementation commit `0c935db`; full-list UI refinement `abf29fd`.
- Matching and selection callables deployed in australia-southeast1. Both are
  ACTIVE, reject unauthenticated probes with HTTP 401, bind the existing phone
  identity secret, and retain PRIVATE_EVENTS_ENABLED=true. Outbound is false.
- Isolated Firestore emulator completed successfully after reducing duplicate
  writes. Eight simultaneous selections produce one UID-bound guest, one event
  revision increment and one stub send. Repeated selection preserves RSVP;
  withdrawn consent excludes the member. No real messages sent.
- ios testing update `01a2722b-31b8-7f7d-a299-3ca29afd0223`, group `7765f486-3ddc-491f-8132-7ade7166f006`, runtime `573c81d5f3a454b864aa3081a8dce500d4e56374`.
- android testing update `01a2722b-31b8-7dde-89cb-9f892b4d59e7`, group `2f366228-3bc6-429a-98e7-f7e56708cfc4`, runtime `fc827f7d76321e123f9fbdd9a05295fd470007b8`.
- Both live Expo manifests and downloaded bundle hashes verified, including
  both invitation choices, available-list and matching/selection client code.
  Existing App Check/private-event gates preserved.
- Existing testing-profile configuration was used to match builds 19/114;
  fingerprints matched both installed native runtimes without runtime overrides.
  The store-release profile was restored afterwards. No new store build.
- Web API contract commit `1382c54`; 333 tests and unified web build passed.
- Rollback: prior login-consent testing groups iOS
  `757c04bd-a0c9-4a93-b24d-f6ba5588fedc`, Android
  `ea43c303-00e0-4cb7-bb0c-4f0fd9a6fb98`.
- Open testing app online for 30 seconds, fully close and reopen. Test either
  Add Event > personal organiser > Invitation only, or My invitations > Hosting
  > Manage invitation. Final physical iPhone/Android acceptance remains pending.
- No public store release, web hosting change, real outbound message, worker,
  webhook or reminder activation was performed.

## Verified known-number correction OTA

- Source commit `ca1e6be`; both existing native runtimes matched before publishing.
- ios: update `01a27237-5a76-73f6-af7d-30ac4347b768`, group `e3f9f791-5827-418e-93f2-1753ed065af2`, runtime `573c81d5f3a454b864aa3081a8dce500d4e56374`.
- android: update `01a27237-5a76-717c-a9b6-01e6e725b419`, group `d8e20d50-4075-4b10-bf27-e2908d467dac`, runtime `fc827f7d76321e123f9fbdd9a05295fd470007b8`.
- Served manifests, bundle hashes, new exact-number action and search labels
  verified on testing. App Check and feature gates retained; production release
  profile restored. No new native build or backend deployment.
- Web helper source commit `e37b516`; 333 web tests and unified build passed.
- Guest picker: enter the full AU mobile, tap Check this mobile number if the
  guest is not already shown, then explicitly select the returned eligible row.
- No consent/user record was modified by diagnostic reads; no invitation sent.
  Automated business sending remains off pending approval/provider setup.
