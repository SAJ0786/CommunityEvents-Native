# Community Connect Australia 2.1.2 — testing release

Authorised 4 December 2026 (Australia/Sydney): push and deploy current changes,
build both platforms and submit to TestFlight/Google Play for testing.

## Included changes

- Guest and member Going / Not sure / Not going responses on event cards, with private organiser/admin totals. Registration-only intent stays separate from booked places.
- Android image caching/downscaling, lazy directory rows, coalesced image URL lookup and retained R8/Crashlytics mapping artifacts.
- Required store-version checks at startup, foreground and phone verification, with offline Retry. The mandatory production policy remains off until a matching release is publicly available.
- Latest complete-profile/city entry checks and existing accumulated event/registration/business fixes are included in the source. No unrelated candidate city-management or promotion-audience feature is activated.
- Current Hijri date defaults, validation on leaving the field, and prayer-time selection fixes already delivered by OTA remain included.

## What's New

Let organisers know whether you're Going, Not sure or Not going—guests can respond too. Organisers can view attendance totals. This update also improves Android image loading and scrolling, and strengthens app update and sign-in checks.

## What to Test

Try guest/member attendance responses and change or clear them; confirm organiser totals and separate recurring dates. Check registration-only bookings still require the form. Test login/profile/city completion, cold launch/offline Retry, event/business image scrolling, uploads, notifications, deep links and Azan playback/alarms.

## Delivery controls

Both platforms use `store-testing`, extending production settings with the existing
store IDs and the isolated `preview` OTA channel. EAS increments remote build
numbers. Android submission is restricted to the internal testing track; iOS
uploads to App Store Connect/TestFlight. No public production release or production
OTA is requested. New native image code changes runtime fingerprints; do not send
these changes as OTA to the old binaries.

## Verification and status

Attendance: 9 focused tests; real isolated Auth/Firestore emulator checks passed.
Android image tests: 9 passed. Required update tests: 4 passed. Additional release,
source, OTA and web verification are recorded with delivery results below.

GitHub fetch for both approved origins returned HTTP 403, account suspended.
Local commits are retained; remote sync cannot be claimed.

Backend and rules: deployed and verified. The three attendance functions are
ACTIVE with the feature enabled. The deployed rules exactly match the backed-up
live rules plus the reviewed attendance-only addition. Both callables reject
unauthenticated requests. No real event/attendance records were written for checks.

Web: 327 tests and unified production build passed. Hosting deployed; live index
and attendance JavaScript were SHA-256 verified at https://communityconnect.siza.info.
Web source commit: `9a4aac7`. Native build source: `0100223`.

Native checks passed: source/UI binding, release config, complete-profile gate,
required-city gate, image tests, attendance tests and OTA configuration/runtime
probes. Physical-device acceptance is for the testing builds.

- iOS 2.1.2 (17): build `30b00378-812f-4c7f-bb0d-ad2a0b7e5517`,
  submission `adb35070-f226-403d-bc5d-29609b8357c3`.
- Android 2.1.2 (111): build `cc8d9495-da43-485c-9682-38ae687ebcd7`,
  internal submission `5678d9ae-f065-4c6d-8073-db42460de1da`.

Both builds and both EAS submissions finished successfully on 4 December 2026
(Australia/Sydney). App Store Connect confirms build 17 is VALID and
IN_BETA_TESTING; external testing is READY_FOR_BETA_SUBMISSION. Android was
submitted to the internal track with releaseStatus=completed. Store device
availability may take time to propagate. Public production release is unchanged.
Apple initially required a current agreement; the user confirmed accepting it.
The first iOS submission scheduling attempt rejected the paid What to Test option;
rescheduling without that parameter succeeded without rebuilding.

OTA runtime fingerprints: iOS `c3e6110a5d8864ea50484364ab6d1c836deb5004`,
Android `0a2bf88d3a7dbb88cacd50229feea7f4f3e42d2d`; both use preview.

Apple sent ITMS-90725 after the successful iOS upload: the notice states that
uploads/distribution submissions from April 2027 must use iOS 27 SDK / Xcode 27
or later. This is recorded as a future SDK migration task, not a rejection of
the current testing upload. The signed IPA confirms the expected app identity,
2.1.2 (17), enabled OTA, preview channel and matching bundled runtime fingerprint.
The matching non-secret attendance flag is also set in the EAS production
environment so future compatible exports retain the feature.

## Final package checks

Both downloaded archives passed ZIP integrity, application-ID and version checks.
Both bundled runtime fingerprints match EAS metadata. The Android bundle contains
the native ExpoImageModule and R8 mapping; bundletool validation passed and
jarsigner reported jar verified. The IPA contains signing resources and the
expected preview OTA channel. Physical-device acceptance remains with the testers.

Artifact SHA-256:

- IPA: 0912ca7bf51a6d84379b2b1863c8a2edcafe97bffff583fb6a655b4199452cf7
- AAB: b33f61452dfb3e39b25a34ab5fde0a01f730fe2f2a83d51dd701b4f277e477ac

Packages and machine-readable evidence are saved in
C:/Users/sajja/Documents/Codex/2026-10-18/th/work/release-2026-12-04.

Delivery pages:

- https://expo.dev/accounts/siza-apps/projects/community-events-australia-native/submissions/adb35070-f226-403d-bc5d-29609b8357c3
- https://expo.dev/accounts/siza-apps/projects/community-events-australia-native/submissions/5678d9ae-f065-4c6d-8073-db42460de1da

Before public promotion, settle the OTA delivery channel: these testing packages
use preview. Use the production build profile for a production-channel binary,
or deliberately remap the preview channel after QA and reserve a new isolated
channel for future testing. Store track promotion does not change the channel
embedded in a package.

GitHub pushes were attempted after explicit approval and rejected by the
account-suspended HTTP 403 response for both approved repositories. Local commits
are preserved for synchronisation after account recovery.

## Compact attendance refinement — 4 December 2026

The user approved the visual preview. The response control is now a transparent
outline icon with its short label beneath, in the collapsed card's existing
utility space. It adds no row or card height. Expanded attendee controls sit with
the existing actions; authorised organiser/admin totals use three compact icons
and numbers, without repeated labels or panels. Tap opens Going, Not sure,
Not going and Clear response. Refresh, error recovery and the registration-only
booking reminder are inside the menu so they cannot enlarge collapsed cards.

This is a UI-only change. Release-environment runtime resolution matches the
existing testing binaries exactly on both platforms. No new build is required.
Delivered via web Hosting plus preview OTA for iOS 17 / Android 111.
Old production binaries are not targeted.

Checks: 9 attendance/backend/UI cases, 57 registration integration cases, 327 web
cases, native source/UI binding and web production build passed. A browser fixture
at 320/390/768 px measured exact collapsed height parity, transparent backgrounds,
choice/clear without expansion, keyboard focus/Escape and three summary icons.
Git fetch is currently blocked by unavailable non-interactive GitHub credentials.

Published iOS group: 7e226670-9b62-48ef-9b28-a7c7a947c2c0;
update: 01a23e5f-96f0-7924-a107-54feb0e8e50f.
Published Android group: 420c49b1-4b3f-4858-abfe-c4c8a6d2ee4c;
update: 01a23e5f-96f0-7092-81cb-186ecb4df797.
Source: native 80ece46, web d3f4564. Live web files were hash-verified; requests
to Expo with each testing runtime and preview channel returned the exact expected
new update ID. Physical-device receipt/application is not claimed. Fully close
and reopen the testing app twice while online to download and apply the update.
