# Invitation links, verified guests and WhatsApp preferences

Implements the agreed requirements in INVITATION_AND_WHATSAPP_CONSENT_REQUIREMENTS.md.
Publication evidence is appended after live verification. WhatsApp outbound sending
is not activated by this release; sender credentials/templates/webhooks still need
their separate validation.

## Guest and host behaviour

- The host saves an invitation-only personal event without entering contacts, then
  shares/copies its invitation link from the event screen.
- The public invitation page shows event type, host, date/time and short subject.
  Full address, host phone, notes and guest list are not exposed in its API response.
- A guest explicitly joins as Going and optionally chooses WhatsApp reminders for
  this event. First-time visitors verify an Australian mobile through Firebase SMS
  with reCAPTCHA. A valid persisted phone session is reused on subsequent visits;
  changing number/device/browser or clearing/expiring the session requires a code.
- SMS verification creates a Firebase authentication identity, not a completed
  Community Connect member profile. Guests can remain web-only and still be saved.
- One server transaction joins a phone once per event and increments Going once.
  Repeat/concurrent submissions preserve RSVP and consent. A reassigned phone with
  a different Firebase identity cannot silently inherit an old guest's access.
- After saving, the guest is handed to the app/download page. The app restores the
  most recent joined event after member profile completion (within seven days),
  once per guest entry/device. Invitation lists remain available afterwards.
- Host "View guests" opens a scrollable modal tray with mobile/name, attendance,
  reminder preference and separately labelled WhatsApp delivery/read information.
- Selecting Not going in the app updates the same guest and attendance totals.

## Permission and sending boundaries

- All app members, including existing users, receive a new optional Home-screen
  WhatsApp choice, initially off. A saved acceptance or decline suppresses repeat
  prompting. Profile notifications contain the persistent WhatsApp consent switch.
- App consent v2 covers invitations and reminders from Community Connect Australia.
  Privacy/terms acceptance and verified phone identity never imply WhatsApp consent.
- Web consent covers only this event's reminders. Web guests can return and disable
  WhatsApp messages without completing an app profile. Sender-wide revocation wins
  over event permission; revisiting a link cannot silently reactivate it.
- Eligibility includes Going, Maybe and unanswered consenting guests, excludes Not
  going, revoked permissions and unavailable events. The eligibility function does
  not schedule/send a WhatsApp message. No Meta sender/worker/webhook is exported.
- Existing confidential member endpoints retain App Check. Separate web preview
  endpoints require an unguessable authenticated invitation token; joins/preferences
  also verify current Firebase Admin phone identity. Firestore client access remains
  denied. SMS throttling and app verification are provided by Firebase phone auth.

## Validation

- 91 focused invitation/access/retention/delivery/SDK regression checks passed.
- Four actual native consent-component interaction checks passed.
- 331 existing web checks passed; unified web check, release build and native
  source/release validation passed.
- Real isolated Firestore emulator: 12 concurrent submissions produce one guest and
  one Going count; subsequent Not going, app-profile linking and opt-out survive
  repeated joins. No production records or real messages used.
- Actual mobile (390px) and desktop (1280px) browser integration of the invitation
  component passed with synthetic Firebase/SMS adapters: unchecked opt-in, incorrect
  code retry, choice retained through verification, app handoff, remembered verified
  visitor, no duplicate join and no horizontal overflow.
- Live read-only Firebase configuration: communityconnect.siza.com.au is authorised
  for authentication and phone sign-in is enabled. Physical-device SMS acceptance
  still requires a real guest to request their own code.

## Deployment targets and rollback

- Firebase: community-event-8b639, australia-southeast1. Only eight new invitation/
  preference endpoints and four changed private-event endpoints are targeted.
- Web: communityconnect.siza.com.au; existing root SIZA site/policies unchanged.
- Native: testing channel only, iPhone 2.1.2 (19) and Android 2.1.2 (114), preserving
  existing production App Check and private registration gates.
- Native source before this feature: 6715687. Web source before feature: 48d4ffd.
  Roll back using the prior testing updates/hosting release recorded in the UI
  hotfix notes; preserve guest records/consent and never reset attendance.
- GitHub credential-manager authentication is unavailable. Local changes must be
  committed and the failed remote sync reported, not represented as pushed.
