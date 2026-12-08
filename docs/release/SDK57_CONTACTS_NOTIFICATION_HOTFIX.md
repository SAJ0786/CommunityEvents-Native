# SDK 57 contacts and notification tray correction

The native root expo-contacts entry point now throws for legacy getContactsAsync.
The invitation picker now uses Contact.getAllDetails with only FULL_NAME/PHONES,
handles the array/pagination API and limited contact access, and keeps names local.
Loaded contacts appear without requiring an initial search. Two visible buttons
offer phone contacts or manual entry. Selected invitees show name/number, count,
selection state and removal, with saved invitees kept locked. Native error details
are replaced by a usable retry/manual-entry message.

React Native 0.86 removed StyleSheet.absoluteFillObject. Spreading the undefined
property left the notification backdrop in normal layout flow, producing the grey
footer and hiding the animated tray. All 14 affected app source files now use
StyleSheet.absoluteFill; notification travel also measures the sheet height.
No native dependencies/configuration changed.

38 focused checks passed. The new regression cases execute the installed RN
StyleSheet module and actual picker/drawer components, including limited contacts,
pagination, selection/removal/manual entry, raw-error suppression and fullscreen
positioning/dismissal. Source/UI and release configuration checks also pass.

Native compatibility matches the existing testing builds exactly:
- iPhone 2.1.2 (19): 573c81d5f3a454b864aa3081a8dce500d4e56374.
- Android 2.1.2 (114): fc827f7d76321e123f9fbdd9a05295fd470007b8.
Use the testing channel only. Production and older runtimes must not be targeted.
App updates check at cold launch and download in the background; a subsequent
cold launch applies the downloaded correction. Physical acceptance is pending.

Current consent guard remains sender-wide prepared v1, with live sending disabled.
Recommended guest-facing design before enabling API invitations: optional unchecked
host-specific opt-in naming Community Connect as sender; verified guest phone/UID,
host, channel, purpose, notice revision and timestamp recorded server-side. The
host cannot provide the guest's consent. A saved number, RSVP, delivered/read
receipt or opening a link is not the opt-in action. New guests can receive a
manually shared link and decide after verified sign-in. Declining WhatsApp does
not block in-app RSVP. STOP suppresses the sender globally; settings can also
withdraw host-specific permission. This narrower scope needs implementation and
tests before activation; the proposal is not claimed as a deployed consent UI.

References:
- https://docs.expo.dev/guides/sdk-libraries-migration/contacts/
- https://docs.expo.dev/eas-update/runtime-versions/
- https://whatsappbusiness.com/policy/
