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

Backend/rules deployment, build IDs and store submission outcomes: in progress.
