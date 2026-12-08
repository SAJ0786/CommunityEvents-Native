# My Events and My Invitations design update

Requested after testing the invitation flow on 8 December 2026. Native interface
changes only; invitation permissions, SMS verification, guest identity, RSVP
transactions, WhatsApp consent and outbound sending configuration are unchanged.

## Design

- My Events presents its five existing choices as two count/navigation cards,
  a shared event-type segmented control, and a prominent private-invitations tile.
  Organising/attending selection, registration filtering, history and account reset
  keep their existing behaviour.
- My Invitations adopts MemberPageHeader/PageHeader, the shared typography/palette,
  icon tabs with proper selected state, and compact event cards with the existing
  app artwork, date badges, host/date/time metadata and privacy/hosting labels.
- Private invitation cards intentionally avoid public poster/attendance services.
  They render only the confidential event data already authorised by the API.
- Invitation details use separate event information, attendance, response and host
  sections. RSVP choices use icons/selected state; sharing is primary, copying is
  secondary, and guest-list navigation carries the saved guest count.
- Editing/visibility controls are grouped; public conversion and deletion remain
  behind More event options and retain their existing confirmation handlers.
- Guest tray matches the card system with avatars, separate attendance/reminder
  badges, delivery labels and a clear close button. Empty lists have icon artwork.

## Validation

- 57 existing registration integration cases passed, including organiser/attendee
  routing, filtering, history, permission-safe event actions and account changes.
- 13 focused SDK/UI/invitation/consent regression checks passed.
- Shared header, typography hierarchy, event actions, source/UI bindings and release
  configuration checks passed.
- Visual/interaction QA renders the actual presentation components in a local DOM
  adapter at 320, 390 and 768px. Screenshots cover My Events navigation, invitation
  list, detail and guest tray; checks cover all five choices, event navigation,
  RSVP selection, tray dismissal and horizontal overflow. Long-name and empty-list
  cases are also checked. This adapter is not a physical iOS/Android device test.
- Both native fingerprints match existing testing builds: iOS build 19 and Android
  build 114. No dependencies, native config, backend or web hosting changes.

## Publication

Testing-channel publication and served-bundle evidence are recorded below once
completed. Do not claim a production store release or physical-device acceptance.

- Published to testing, source `175c33137774415eaef925013e3fdfc60a68fd8f`.
- iPhone update `01a2545c-64c2-7bf5-b1f6-d9b569d757d5`, group
  `8f4fac09-fdd7-4dba-afd0-e4d0b0f62822`, existing build 19/runtime
  `573c81d5f3a454b864aa3081a8dce500d4e56374`.
- Android update `01a2545c-64c2-77f6-8ef0-31f2a591bc3f`, group
  `da240bb7-4832-4612-bf84-5b5859fe6207`, existing build 114/runtime
  `fc827f7d76321e123f9fbdd9a05295fd470007b8`.
- Live Expo manifests select both exact updates on testing. Downloaded launch
  bundles match their manifest hashes and contain the redesigned navigation,
  invitation/attendance/host sections. App Check and feature gates are preserved.
- Activation: open the testing app online for about 30 seconds, fully close and
  reopen. No new store binary or production store release was made.
- Rollback is the preceding invitation-flow testing update: iPhone group
  `f80ad37f-570f-4bc7-a811-d7c4cb0cfdcf`, Android group
  `50f342dc-c5fe-4935-8b3f-8b4056e5f3c6`.
- Physical-device acceptance remains pending. GitHub sync was attempted and is
  still blocked by credential-manager authentication; commits remain local.
