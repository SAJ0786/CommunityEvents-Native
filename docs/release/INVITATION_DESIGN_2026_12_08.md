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
