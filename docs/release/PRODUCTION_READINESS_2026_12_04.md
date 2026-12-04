# Production OTA readiness — 4 December 2026

## OTA routing resolved

The user requested production rollout readiness and an iOS 27 SDK upgrade.
The approved, user-tested compact attendance bundles were republished unchanged
to the production OTA branch for the existing 2.1.2 runtimes.

| Platform | Build | Production group | Production update |
| --- | --- | --- | --- |
| iOS | 2.1.2 (17) | 166cfa78-69f3-4e1f-a2e1-2ae49329ad42 | 01a23ee8-52e2-764d-99cf-9b7298867f34 |
| Android | 2.1.2 (111) | 879cd54c-e1c2-494e-a127-fc30010e0ead | 01a23ee8-7995-7dd1-8a82-b15e40993cb3 |

Both production and the legacy embedded preview channel now map to production.
The preview name embedded in builds 17/111 is retained, but no longer routes them
to test-only updates. New testing channel/branch: testing. All future test build
profiles now use testing; future production builds remain on production.

Manifest checks passed for preview and production against each 2.1.2 runtime.
The testing channel returns no release update. Legacy public runtime manifests
still return the prior November iOS/Android update IDs; they were not replaced.
No store production rollout or mandatory-update policy activation has occurred.

## Compatible future OTA work

The local release/2.1.2-sdk54 Git branch preserves the exact EAS/native config
that generated runtimes c3e6110a5d8864ea50484364ab6d1c836deb5004 (iOS) and
0a2bf88d3a7dbb88cacd50229feea7f4f3e42d2d (Android). Use that release branch for
compatible fixes to builds 17/111. Keep main for future build/native migration
work, cherry-picking applicable fixes to both after review.

EAS configuration is fingerprinted. Changing future test profile channel names
on main changes its conservative fingerprint even without an ABI change. Do not
publish a main export and claim delivery to 17/111 without resolving/comparing
the runtime. Do not override runtime compatibility or blindly pin a mismatched
runtime. Never publish experimental updates to preview: it now routes released
clients to production. Use testing with matching future test binaries.

## iOS 27 SDK finding and pending decision

Apple's April 2027 deadline does not block the accepted Xcode 26 build today.
An Xcode 27 image is available, but Expo documents that apps built against iOS 27
must adopt the UIKit scene lifecycle to launch. This app uses Expo SDK 54.
The supported Expo path starts with SDK 57.0.23 and scene opt-in; SDK 58 enables
the lifecycle by default. Updating the image alone is not a validated migration.
Firebase initialization and custom livestream/PiP dependencies need validation.

The user confirmed the native SDK 27 migration and testing must finish before
public rollout, accepting the delay. Public rollout stays held. A separate
personal/invitation-only events brief is being finalised before implementing that
new feature. npm metadata confirms stable Expo 58 packages are available; the
supported scene lifecycle and all native dependencies still require migration
and validation. No SDK 27 readiness is claimed yet.

Primary references:

- https://developer.apple.com/app-store/submitting/
- https://docs.expo.dev/build-reference/infrastructure/
- https://github.com/expo/expo/issues/46664
- https://docs.expo.dev/versions/latest/sdk/build-properties/
