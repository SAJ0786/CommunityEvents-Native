# Android startup crash — 5 December 2026

Status: native packaging mitigation implemented in source; replacement build and
device acceptance pending. The user requested a single combined future build
after deciding the invitation messaging provider. No new build, OTA publication,
store submission or production rollout was performed for this repair.

## Confirmed evidence

- Crashlytics issue `b0e65b507db0c4b6ce31473598ed4ab4`, project
  `community-event-8b639`, Android app `info.siza.communityevents.app`.
- Signed-in console snapshot: 13 events / 6 reported users in 29 November–5 December,
  all version 2.1.1 (110). Earlier email was 11 events / 5 reported users.
- Fatal `com.facebook.soloader.x`: `couldn't find DSO to load: libreactnative.so`.
  Stack enters ReactNativeFeatureFlagsCxxInterop, DefaultNewArchitectureEntryPoint,
  ReactNativeApplicationEntryPoint.loadReactNative and MainApplication.kt:48.
  This occurs before JavaScript/OTA starts, usually within one second.
- OS distribution by crash events: Android 8 46%, Android 11 39%, Android 12 15%.
  Brand distribution: Google 54%, Samsung 31%, Qemu 15%. Some samples are rooted;
  the Pixel 6 Pro / Android 12 sample is marked non-rooted. These labels alone
  cannot distinguish real customers from test environments.
- Sample source lists contain ApplicationSoSource, DirectApkSoSource pointing at
  base.apk, and system/vendor directories. The inspected ARM samples do not list
  an ABI config split. This is consistent with missing splits or loading-path
  problems, but does not prove which installation mechanism caused the failure.
- Inspected original 110 AAB and held 2.1.2 (111) AAB: libreactnative.so,
  libhermes.so and libc++_shared.so exist for armeabi-v7a, arm64-v8a, x86 and
  x86_64. SHA-256 comparisons confirm libreactnative.so is identical in both
  bundles for all four ABIs. Build 111 must not be described as a confirmed fix.
- Google's bundletool dump confirms 110 uses uncompressNativeLibraries.enabled
  true. Its merged manifest does not enable extractNativeLibs. The new artifact
  verifier correctly rejects this historical package on both checks.
- The installed React Native 0.81.5 Gradle plugin already generates
  SoLoader.init(context, OpenSourceMergedSoMapping.INSTANCE). Adding a second
  loader initialization or using SoLoader.init(context, false) is inappropriate.

## Repair

Enable `useLegacyPackaging: true` in expo-build-properties and
`expo.useLegacyPackaging=true` in the checked-in Android Gradle project. Android
will extract the native libraries at installation rather than relying on direct
APK loading. Both sources must agree: cloud builds use the committed Android
directory, whereas later prebuild/SDK migration must regenerate the same setting.

Keep all four ABIs, existing React Native initialization, R8/resource shrinking,
streaming implementation and fingerprint runtime policy. No dependencies were
upgraded, and no crash is caught/suppressed to pretend startup succeeded.

This is a supported mitigation for the loading path, not proof of a reproduced
root cause. It cannot supply a library genuinely omitted by a base-only sideload,
cloning or transfer tool. Such installs require reinstalling the complete app
from Google Play. Extraction may increase installed disk usage; measure the
new bundle instead of claiming a fixed size delta. Revisit this setting during
the separate Expo/iOS 27 SDK migration, retaining it until equivalent validation.

## Validation completed

- `npm run test:android-startup`: 3 checks pass. Runs the actual installed Expo
  config plugin for fresh properties and an existing false setting, and checks
  that the committed Gradle build consumes the aligned property.
- `python scripts/test-android-native-package.py`: 5 checks pass for package
  inspection, including rejecting direct-APK packaging, a conflicting manifest,
  a missing React Native library and a wrong-architecture ELF.
- `npm run check:release`, `npm run test:ota`, `npm run test:android-images`: pass.
- Historical build 110 deliberately fails the new package gate on the two
  extraction settings. Existing libraries pass the architecture/inclusion checks.
- No Android device/emulator is attached; no install/launch test or native build
  has been performed. Do not mark the issue fixed in Crashlytics yet.

## Required acceptance on the next combined build

Run from the native repository, with Google's bundletool and Java installed:

```text
python scripts/verify-android-native-package.py PATH_TO_NEW_RELEASE.aab --bundletool PATH_TO_BUNDLETOOL.jar
```

The command inspects the actual bundle configuration, merged manifest, app ID,
and React Native/Hermes/C++ ELF libraries for all four ABIs. It does not print the
full merged manifest, which can contain the protected Maps key.

1. Generate Play-style device-specific APK sets. Verify the resulting install
   includes its ABI split and extracted native libraries, not only base.apk.
2. Test clean install, force-stop/relaunch and upgrade from Play-signed build 110
   through a Play testing track. Include ARM64 physical devices and older Android
   versions represented by the report. Test x86_64 if that ABI remains supported.
3. Check startup/login, notifications/azan, maps, deep links, calendar, OTA and
   streaming. A packaging-only change still needs a native startup smoke test.
4. Monitor the new version in Crashlytics, distinguishing Play installs from
   incomplete sideloads/test devices before claiming real-user resolution.
5. Keep the public release held until this acceptance and the separate SDK 27
   migration/feature acceptance are complete. No runtime override or OTA to old
   binaries can deliver this native packaging change.

## References

- [Crashlytics issue](https://console.firebase.google.com/project/community-event-8b639/crashlytics/app/android:info.siza.communityevents.app/issues/b0e65b507db0c4b6ce31473598ed4ab4?time=7d)
- [Expo build-properties: useLegacyPackaging](https://docs.expo.dev/versions/latest/sdk/build-properties/)
- [Matching React Native issue and SDK 54 / RN 0.81.5 field reports](https://github.com/react/react-native/issues/55562)
- [Android Gradle packaging configuration](https://developer.android.com/build/releases/past-releases/agp-4-2-0-release-notes#compress-native-libs-dsl)
