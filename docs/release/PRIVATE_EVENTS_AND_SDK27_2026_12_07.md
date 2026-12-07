# Invitation-only events and SDK 27 release record

Version 1.0 — 7 December 2026. Canonical source is the native repository and the
separate CommunityConnect-WebApp checkout. This is a development/validation
record, not a production deployment or store approval record.

## Implemented

- Personal terminology replaces the old Private organiser label. Centre and
  organisation events remain public. Visibility is a separate field.
- Personal single-date events may be public or invitation only. New private
  lists accept manual Australian mobile numbers or explicitly selected contacts,
  normalise/deduplicate them, and enforce 50 unique numbers on the server.
- A published public event cannot become private. Only the owner may explicitly
  confirm making a private event public. Saved invitees are add-only.
- Native and web have invitation lists, hosting/admin entry points, confidential
  details, owner controls and Going/Not sure/Not going responses. Hosts/scoped
  moderators see totals; an uninvited moderator cannot participate as an invitee.
- Ordinary private events use a new server-only collection, never public /events.
  Registration events retain their server-only store and apply invitation ACL to
  detail, forms, registrations, private posters, management and attendance reads.
- Authenticated Firebase Admin phone identity, complete member profile, enabled
  default city and verified App Check context govern access. Editable profile
  phone/role/city and forwarded links cannot grant invitation access. Moderator
  scope uses explicit adminCity. Hidden cards are owner-only; moderators retain
  a minimal delete-only dashboard projection.
- Existing phone accounts are bound by UID at invite creation. New accounts are
  bound on first authorised access. A later account receiving that phone number
  cannot inherit an already bound invitation. Additions preserve old bindings.
- Direct Firestore access to lists, indexes, outbox/consent and private documents
  is denied in both rule sets. Client writes cannot put private events in /events.
- Public calendar feeds, legacy reminders and public streaming exclude private
  registrations. Private approval notices do not broadcast private event details.
- Ordinary-event removal/account closure revokes access; a bounded retention
  sweep erases private events, responses and mobile indexes 90 days after the
  event. The creation screen discloses this retention period.
- Branded startup is already implemented; foreground version checks are silent,
  while required updates and phone-verification entry points remain enforced.

## SDK/build upgrade

Expo 57.0.34, React Native 0.86.3 and React 19.2.3 are installed with compatible
Expo modules. iOS uses Xcode 27.0 on macos-tahoe-26.6, scene support and minimum
iOS 16.4. Android uses the updated ReactHost template, Gradle 9.3.1, API 36 and
its existing library extraction mitigation.

Xcode 27 exposed a Swift compiler ownership crash in HaishinKit 1.9.3. The build
hook moves two AudioComponentDescription values from stored properties to local
initialiser variables before throwing super.init. Values/flags are unchanged;
the patch is idempotent and fails if upstream source changes.

Successful cloud validation builds:

- iOS simulator: d0724947-ea2f-4f7b-b5ae-098b3da9c8c3, Xcode 27.0. This is not
  a signed device/TestFlight build or physical iPhone acceptance.
- Android store-testing AAB: 956de49d-53b9-4220-a29a-73a11495b634, version 2.1.2
  (112). No Play submission was made. Package inspection confirms the correct
  application identity, extractNativeLibs=true and React Native, Hermes V1 and
  C++ ELF libraries for all four ABIs. A generated universal APK has all 92 native
  libraries compressed for extraction. Installation/upgrade testing is still due.

These builds validate the native dependency stack. Later JavaScript/backend
privacy refinements require the final candidate build/update; the private-events
client flag was off in these validation binaries. They do not demonstrate an
end-to-end private invitation flow on a physical device.

## Verification

- 150 focused tests pass across private event CRUD, registration access and
  submission, UID binding, attendance, messaging integration factories,
  notification projections, shared native/web client contracts and Swift patch.
- 327 existing web tests pass. The web production bundle also builds with the
  private-events client flag enabled; it was not deployed.
- Native source/UI binding and release configuration checks pass. Android native
  Kotlin compilation and both platform Expo/Hermes JS exports passed.
- Firestore emulator scenarios pass against native and web rules: direct private
  reads and public-collection private writes denied, verified invitation access,
  reassigned-phone denial, real concurrent responses and hidden admin projection.
  Both scenario scripts exit 0; the CLI reports an unexpected teardown error
  after the emulator has shut down. No production services are involved.
- Existing native regressions passed through streaming, navigation, messaging,
  support and email checks; the export allowlist fixture was updated to include
  new gated private CRUD and attendance exports while excluding WhatsApp sends.
- Dependency audit fix removed critical findings. Fifteen remaining npm advisories
  (12 high, 3 moderate) require review; no force downgrade of Expo/Firebase was made.

## Deliberate initial limits and remaining activation work

Private events currently support one date, with recurrence disabled/rejected.
Ordinary private posters, public streaming, calendar subscriptions and direct
host chat are not offered for confidential ordinary events. Existing registration
private posters retain their authorised flow. No invitation message is sent yet.

Registration invitation-list retention/account-closure policy, outbox/consent
lifecycle, nonmember WhatsApp opt-in, host/global spend limits, worker/webhook
registration and live provider acceptance remain pre-activation work. Do not
interpret being in the host's contacts as the recipient's messaging consent.

The feature remains off: native PRIVATE_EVENTS_CLIENT_ENABLED, web
VITE_PRIVATE_EVENTS_ENABLED and backend PRIVATE_EVENTS_ENABLED are separate gates.
Provision the same stable PRIVATE_EVENT_PHONE_KEY in both backend codebases;
install tighter rules and deploy the gated backend first. Exercise authorised
and unauthorised callable/App Check paths in staging before enabling clients.
Never rotate the phone HMAC key without migrating indexes/consent/deduplication.
No credentials belong in source, EXPO_PUBLIC/VITE values or chat.

Before public rollout: physical iPhone acceptance, a signed TestFlight candidate,
Android full Play installation plus upgrade from build 110, contact permissions,
private registration/address/poster checks, deep links, background revocation,
streaming/PiP smoke and version/profile gates. SDK 57 has a different native
runtime; do not publish these updates to the legacy SDK 54 OTA release branch.

## Meta status and Git sync

Business verification is approved (owner confirmation, 7 December). Production
setup still does not show the real API sender; Try out shows only Meta's test
number. The owner has started Tech Provider onboarding; the dashboard now shows App
Review in review and requests two video demonstrations. Keep the existing
WhatsApp Business phone account; use supported coexistence onboarding. Real
Phone Number ID/API status, template approval, live webhook tracking and secure
credentials are still required before enabling delivery. Callback URL and verify
token must come from our deployed endpoint, not guessed or copied test values.

Local work is saved. Git command-line credentials are unavailable. The connected
GitHub account returned 403, 'Your account was suspended', for both approved
repositories. No successful push or remote SHA verification is claimed. Do not
use the former-deployer remote as a workaround.

## Follow-up: real WhatsApp sender delivery confirmed

On 7 December the owner completed production setup and confirmed receiving a
message from +61 466 569 225. The supplied dashboard shows registered phone,
added payment and complete business verification; the approved template remains
Not created. This confirms real-sender delivery for the tested Meta API flow.
It does not yet establish Community Connect in-app delivery, app-review approval,
webhook/opt-out acceptance or continued phone-app coexistence. Production asset
IDs must be confirmed before configuring the sender; do not reuse the old
+1 555 test sender IDs. The template draft now begins with fixed wording to
satisfy Meta's leading/trailing parameter rule, retaining one host body parameter
and one dynamic URL button. No cloud deployment or live send was performed by
this source change.

Production identifier follow-up: the owner confirmed Phone Number ID
1531507963372981 for +61 466 569 225. The current production Messaging Account ID
was not displayed in that setup view. Earlier Business Settings showed
1651750789979218 for Community Connect Australia; that remains an unverified
candidate until its association with this production phone is checked. Never
reuse test sender 1463439980189505 / test Messaging Account 1829848654829667 for
the real sender configuration. No access token has been requested or stored in
this documentation.

## Follow-up: template in review and both videos recorded

On 7 December the owner confirmed the invitation template is in review and both
App Review videos are recorded. A template message delivered; a typed API message
did not send. No error code was supplied for the typed attempt and an active
24-hour customer-service window was not demonstrated, so its cause remains
unconfirmed. This does not invalidate the observed template delivery or establish
free-form API readiness. No video inspection, Meta App Review submission, template
approval, webhook activation or in-app invitation send is claimed by the agent.
The next owner action is to attach both recordings to the appropriate permissions
in the developer App Review form. Automated invitations remain disabled pending
the recorded activation gates.
