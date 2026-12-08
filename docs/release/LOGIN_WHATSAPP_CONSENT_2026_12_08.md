# Optional WhatsApp consent at sign-in

Adds the existing optional WhatsApp invitations/reminders choice alongside the
legal consent on AuthLandingScreen and the alternate Profile guest sign-in form.
The choice is initially unchecked and separate from mandatory terms acceptance.
It is submitted only with successful phone verification and tied to the verified
Firebase identity. An untouched existing choice is preserved; an untouched new
choice is recorded as off so Home does not immediately repeat the same question.
An explicit switch change saves the new choice. Changing the OTP phone resets
the pending WhatsApp choice. Profile retains the permanent opt-out control.

The server preference setter now performs a transaction, checks an optional
expected identity against authenticated identity, and can preserve a concurrently
recorded decision. A failed optional-preference write does not reject successful
SMS sign-in: it displays a clear not-saved message directing the user to Profile.

The new store-release build profile extends production with the production OTA
channel and ordinary private events enabled. Existing production defaults and
private-registration gates are preserved. Preparing this profile is not a public
release. Testing builds 19/114 must not be promoted as production-channel binaries.

Copy-ready public update text and private reviewer notes are in
[STORE_UPDATE_TEXT_2026_12_08.txt](STORE_UPDATE_TEXT_2026_12_08.txt).
Automated WhatsApp sending remains inactive. Do not advertise it as currently
working, and do not use OTA as a means of bypassing store review for new features.

Validation: actual login form choice/OTP handoff, preserved acceptance and decline,
first-time default-off, explicit opt-in/withdrawal, stale notice and identity
rejection, concurrent preference preservation, existing consent controls, required
update gate and release profile checks. 33 focused tests passed; source/UI and
release checks passed. The user reports invitation acceptance on one platform. The other platform and
the new sign-in consent need final physical acceptance.

Testing-channel publication verified 8 December 2026.


- Implementation commit: `004dd92`.
- ios: update `01a2547d-01bf-76b5-9f18-b67950a9d15f`, group `757c04bd-a0c9-4a93-b24d-f6ba5588fedc`, runtime `573c81d5f3a454b864aa3081a8dce500d4e56374`.
- android: update `01a2547d-01bf-7333-ab0f-97f8b8f19ef2`, group `ea43c303-00e0-4cb7-bb0c-4f0fd9a6fb98`, runtime `fc827f7d76321e123f9fbdd9a05295fd470007b8`.
- Served Expo manifests select the exact updates; downloaded bundle hashes and
  login-consent labels verified on both platforms. App Check and feature gates
  preserved. Open the testing app online for 30 seconds, fully close and reopen.
- Firestore emulator passed concurrent join and preference-preservation checks.
  No SMS or WhatsApp messages were sent by these tests.
- Only setMyWhatsAppPreference deployed. ACTIVE, private-events gate enabled,
  phone secret bound, unauthenticated request rejected with HTTP 401.
- The release-only profile was kept out of the testing OTA source snapshot.
  Its addition changes the fingerprint for future store-release binaries; no
  native dependency changes or runtime override were used for this testing OTA.
- Public store publication and production builds have not been performed.
- GitHub push attempted; noninteractive authentication is still unavailable.
  Commits remain local until repository credentials are restored.
