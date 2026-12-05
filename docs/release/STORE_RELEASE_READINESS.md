# Community Connect Australia — store release readiness

Status date: 9 September 2026

Current testing candidate: 2.1.2 — authorised 4 December 2026. See
[testing release record](TESTING_RELEASE_2_1_2.md) for the new build/submission status.
The older 2.1.1 launch notes below are historical.

17 October authorization is limited to registration-enabled tester builds:
`registration-testflight` then `registration-apk`, not public-store submission.
The current `COPILOT-HANDOVER.md` records deployed backend/Web status, actual build
delivery and remaining device acceptance. The store checklist below remains a
future gate; historical device evidence does not certify the new registration flow.

Android application ID: `info.siza.communityevents.app`

iOS bundle ID: `info.siza.communityevents`

Use [FINAL_LAUNCH_CHECKLIST.md](FINAL_LAUNCH_CHECKLIST.md) for the final Deployers-account build, signing, artifact inspection and store-submission hand-off.

## Upcoming iOS SDK requirement

- [ ] Before the April 2027 deadline stated in Apple's ITMS-90725 notice received
  for build 17, move to an available Xcode 27 / iOS 27 SDK build image and validate
  Expo, Firebase, native streaming/PiP, signing and notifications. The current
  2.1.2 (17) build uploaded successfully; the notice is a future requirement.
  Do not replace the tested Xcode image with a guessed or unavailable image name.

## Current testing release follow-up

- [ ] Include the 5 December native-library extraction mitigation in the next combined Android build. Run the [startup crash package checks and installation tests](ANDROID_STARTUP_CRASH_2026_12_05.md) on the actual new AAB before release. Build 111 is not certified as fixing this crash. User requested holding the replacement build until the remaining changes are ready.
- [x] Bundle the validated Android image and R8 mapping improvements in the 2.1.2 testing candidate. The user lifted the release hold on 4 December 2026 and requested TestFlight/Play internal testing. Production acceptance and Play's re-evaluation remain pending. See the [Android performance review](../ANDROID_PERFORMANCE_REVIEW_2026_11_05.md).
- [ ] Before submission, check signed-in flows, uploads, push notifications, deep links and crash reporting on the release candidate.
- [ ] Include and device-test the required store-version gate on both platforms. Check startup, returning from the SMS app, sending a code, confirming a code, offline Retry and the Update button.
- [ ] After the relevant store release is available to every intended user, verify that platform's `appReleases/{ios|android}` version/build, application ID and valid publication/expiry dates, then set `mandatory: true` alongside `enabled: true` and `storeVerified: true`. Verify each platform separately. Setting `mandatory: false` disables the required-update policy.
- [ ] Plan adoption for installations predating the version gate. Only clients containing this check can show the blocking update screen. A separate server access-policy migration is required if all legacy clients must be rejected regardless of their client code.
- [ ] Review Android vitals for a significant crash or freeze spike, a threshold breach or a Play enforcement deadline. Reprioritise the release if any of these appear. After Google evaluates the next production build, recheck the original recommendations.

## Automated gates now enforced

Required-version implementation prepared on 21 November 2026. Production entry checks now exist in the native source before phone-code sending/confirmation and on startup/foreground. Required checks fetch current server metadata without the optional Home banner's six-hour cache or Later snooze. Failed network checks cover the app with Retry. An already-mounted login/OTP form survives foreground checks. The code supports a per-platform required policy but activation and distribution are release tasks above. Direct Firebase sign-in requests do not carry a trusted application version to our profile-completion callable, so this UI gate is not server-side version attestation. Keep the name/email/city completion requirement as an independent entry check.

- Store name is Community Connect Australia; in-app module titles remain Community Events Australia and Community Businesses Australia.
- Android compile and target SDK are pinned to API 36 for the Google Play requirement effective 31 August 2026.
- Production EAS builds set `APP_RELEASE_MODE=production`; internal builds retain tester safeguards.
- iOS production and simulator builds are pinned to EAS `macos-sequoia-15.6-xcode-26.0`, which meets Apple's iOS 26 SDK upload requirement effective 28 April 2026. HaishinKit 1.9.3 is compiled per-file without Swift optimisation because its source triggers an Xcode 26 compiler crash even outside whole-module mode; the workaround is isolated to that legacy pod. Livestream performance must be tested on a real iPhone and this workaround must be removed when the api.video SDK updates its pinned HaishinKit version.
- The api.video React Native wrapper carries a local patch so its Objective-C++ bridge imports the generated Swift header through the CocoaPods module name when static frameworks are used. Keep this patch until the upstream wrapper supports the same Xcode 26/CocoaPods configuration.
- This release is intentionally not advertised as iPad-compatible until tablet QA is completed.
- Store icon is an opaque 1024×1024 PNG. The in-app logo remains unchanged.
- Android and iOS Firebase application files and stable package identifiers are checked.
- Expo Doctor's generic app-config/native-sync warning is intentionally disabled because Android is checked in for native streaming support. The release check separately enforces every mirrored Android release value.
- `npm run check` parses the application source; `npm run check:release` validates release configuration, production Firebase/App Check identity and canonical SIZA.info legal links.
- `react-native-maps` remains pinned to the device-tested `1.27.2`. This deliberate Expo Doctor exception avoids a late downgrade of the map implementation after device QA.
- Non-breaking npm advisory updates are applied. Remaining audit findings are inside the Expo/Metro/Xcode build toolchain; npm's offered resolution is a breaking Expo 57 upgrade, so that migration is deferred to a separately tested post-launch SDK update rather than forced into this candidate.

## Mandatory manual gates before public submission

1. Perform the short store-signed Android and iPhone smoke test in `FINAL_LAUNCH_CHECKLIST.md`; earlier real-device, Firebase Test Lab and AWS Device Farm testing is recorded there.
2. Confirm the live consolidated Privacy Policy and Terms on SIZA.info have completed the required legal/owner review and still cover both Events and Business Directory, including the operator's legal name, business name/ABN disclosure, contact details, effective date and retention periods.
3. Keep the Account Deletion page public and confirm the in-app deletion callable removes the Firebase Authentication account plus associated personal data as stated.
4. Purge fictional/test Events, Businesses, Promotions, messages, notifications, uploads and crash data before production, while retaining only approved demo data needed by store reviewers.
5. Complete Apple App Privacy and Google Play Data safety declarations, including Firebase, Crashlytics, Google Maps/Places, notifications, phone authentication, location, calendar, camera, microphone, image uploads, messaging and YouTube streaming.
6. Create store screenshots from the final production candidate. Required scenes: login/guest choice, Events home, event drawer, map marker popup, prayer/Hijri view, Business Directory, business page, Promotions and profile/account deletion.
7. Provide reviewers a working Australian test phone flow or a fully featured review/demo path, and keep all backend services available during review.
8. Confirm `support@siza.info` monitoring and publish the refreshed Privacy Policy, Terms, Support, User Guide and Account Deletion content. AWS SES sender/reply-to is configured in source as `support@siza.info`; deployment and live-mail verification remain release gates.
9. Run a closed Android test and iOS TestFlight test before production release.

## iOS signing hand-off

A signed iPhone `.ipa` and App Store/TestFlight upload require the company Apple Developer Program team. An organisation Account Holder/Admin, or an App Manager with Certificates, Identifiers & Profiles access, must either:

- sign in once when EAS requests Apple authentication and let EAS create the certificate/profile; or
- upload the company's existing distribution certificate and provisioning profile to the shared Expo project.

Required Apple values after the company app record is created:

- Apple Developer Team ID
- App Store Connect app numeric ID
- App Store SKU chosen by the company
- authorised Apple account role

Do not sign the production app with a personal team and later attempt to replace it. The first store record and signing setup should belong to the company team that will publish and maintain the app.

## Build commands

Preflight:

```powershell
npm.cmd run check
npm.cmd run check:release
npx.cmd expo-doctor
```

iOS simulator artifact (not installable on a physical iPhone and not uploadable to the App Store):

```powershell
npx.cmd --yes eas-cli@latest build --platform ios --profile ios-simulator
```

Signed iOS App Store/TestFlight build after company credentials are available:

```powershell
npx.cmd --yes eas-cli@latest build --platform ios --profile production
```

Android Play Store AAB:

```powershell
npx.cmd --yes eas-cli@latest build --platform android --profile production
```

## Current external requirements checked

- Apple App Review Guidelines and account deletion: https://developer.apple.com/app-store/review/guidelines/
- Apple iOS 26 SDK upload requirement: https://developer.apple.com/news/?id=ueeok6yw
- Apple App Privacy: https://developer.apple.com/help/app-store-connect/manage-app-information/manage-app-privacy/
- Google Play API level requirement: https://support.google.com/googleplay/android-developer/answer/11926878
- Google Play account deletion: https://support.google.com/googleplay/android-developer/answer/13327111
- Expo build infrastructure: https://docs.expo.dev/build-reference/infrastructure/
- Expo Apple roles and permissions: https://docs.expo.dev/app-signing/apple-developer-program-roles-and-permissions/
