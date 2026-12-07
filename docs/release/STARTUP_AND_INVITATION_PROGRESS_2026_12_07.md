# Coding progress — 7 December 2026

Current continuation: see [Invitation-only events and SDK 27 release record](PRIVATE_EVENTS_AND_SDK27_2026_12_07.md).
Business verification is now approved. Native/web private-event code and SDK 27
cloud validation builds have progressed; API sender coexistence/Tech Provider
onboarding and sending remain pending. Earlier stage descriptions below are
historical and must not be read as current deployment status.

## Native startup

Implemented a shared Community Connect Australia branded startup screen using
the existing logo and native splash background. Initial version and account
resolution use this screen, replacing the separate technical checking screen.
Returning to the foreground checks the server version policy without flashing a
full-screen spinner. A required update or failed check still blocks access, and
both phone verification actions await a fresh result. Existing OTP state remains
mounted. The Home screen's existing optional-update banner remains in place.

Automated checks exercise first launch, mandatory updates, foreground refresh,
network failure, retry, branding/accessibility and both OTP actions. No physical
iPhone/Android UI acceptance has been performed for this change.

## WhatsApp invitation backend

Prepared app-facing handler factories for saved invitee additions, queueing,
owner-only status and a recipient's own WhatsApp preference. Identity comes from
Firebase Auth and server profiles. Client-supplied owner IDs, roles, phone numbers
for consent and arbitrary send content cannot override server identity or the
saved invitation list. Delivery status excludes provider payloads and evidence.
Consent requires a versioned notice and saves a server receipt.

The 34-test invitation suite includes integration between these handlers, the
real access policy and outbox using an in-memory transactional database fixture.
It checks owner changes, hidden events, recipient consent, deduplication and
unauthorised guest-list access. These are automated source/unit integration
checks, not a Firebase emulator or live Meta acceptance test.

## Remaining release work

Invitation functions remain unregistered and disabled. Complete confidential
event storage/read paths, native/web invitation screens and contact/manual entry,
nonmember consent, App Check callable registration, rate/spend controls,
phone/account lifecycle cleanup, durable workers and live delivery acceptance.
The sender's Cloud API/coexistence onboarding, approved template, credentials and
webhook delivery also remain prerequisites while business verification is reviewed.

The separate SDK 27 migration and new-device verification of the Android startup
mitigation remain outstanding. No OTA, deployment, new store build or public
rollout is included in this coding stage.

## Validation

- WhatsApp invitation suite: 34 passed.
- Required store update/startup suite: 6 passed.
- Store update policy/reader/Home suite: 11 passed.
- Member registration regression suite: passed.
- Source checks: passed (157 JavaScript files).
- Release configuration checks: passed for the current SDK 26 baseline; this is
  not evidence that the SDK 27 migration is complete.

GitHub fetch failed because credentials are unavailable to this shell. Changes
are saved locally; a successful remote push must be confirmed separately.
