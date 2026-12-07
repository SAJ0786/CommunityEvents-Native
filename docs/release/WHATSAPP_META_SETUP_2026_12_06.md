# WhatsApp event invitations — Meta setup and implementation record

Latest account update, 7 December 2026: production setup is complete and the
owner confirmed receipt of a template message from the real business sender
+61 466 569 225 (Phone Number ID 1531507963372981). The dashboard shows Phone
Number Registered, Payment Added and Business Verification Complete. The owner
subsequently submitted the invitation template, which is now in review.

Both App Review videos are recorded per owner confirmation: message sending/
receipt and template creation. The video files have not been supplied for
inspection, and the agent has not uploaded/submitted them to Meta. A typed
(non-template) message did not send. Its error response and whether a customer
service window was open are unknown, so no root cause is confirmed. Meta permits
free-form API messages only within a 24-hour customer-service window initiated
or refreshed by the recipient messaging/calling the business. Template delivery
alone does not prove that window is open. This distinction affects free-form
messages; planned outbound invitations use approved templates.

Messaging Account ID association, exact approved-template language/components,
webhook/opt-out acceptance and secure server credentials remain to be confirmed.
Successful real-sender delivery does not establish that the older test account
lock was resolved or that phone-app coexistence remains enabled. Automated
invitations in Community Connect remain off.

Current continuation: see [Invitation-only events and SDK 27 release record](PRIVATE_EVENTS_AND_SDK27_2026_12_07.md).
Business verification is now approved. Native/web private-event code and SDK 27
cloud validation builds have progressed; API sender coexistence/Tech Provider
onboarding and sending remain pending. Earlier stage descriptions below are
historical and must not be read as current deployment status.

Version 1.4 — updated 7 December 2026. Direct Meta API replaces the manual-share delivery
proposal in the earlier invitation brief. The host's one Send invitations action
will target the saved list through Community Connect's business sender, not open
the host's personal WhatsApp composer or create a group.

## Completed first stage

Prepared backend-only Meta transport, saved-list/outbox service and signed webhook
handler under backend/functions-events/invitations. This is an integration
foundation, not a completed invitation-only feature. No production functions
were exported, deployed or configured. No messages were sent, paid services
purchased, new native builds started or existing public events changed.

The proposed approved-template contract is one positional body variable (host
name) and one dynamic URL button. Messages contain no private address, poster,
guest list or sensitive event title. Template button targets the existing event
card URL, using event=ID for ordinary or registration=ID for registration-only.
Opening the link must still enforce the future invitation ACL against verified
Firebase phone identity; possession of a forwarded URL must not grant access.

Automated tests cover AU number validation/deduplication, adding to the 50-number
list, host/private/hidden controls, consent suppression, queue idempotency,
concurrent delivery, provider ambiguity, callback ordering/recipient checks,
webhook signatures, account/number scoping, opt-outs and webhook persistence
failure. Tests use fake providers and a transactional Firestore fixture. They
are not live Meta, Firebase emulator, mobile device or paid-delivery acceptance.

## What the account owner needs to provide after Meta setup

Follow-up implementation: private-event policy and the real transaction hook
are now prepared in access-policy.js, still not exported/deployed. They use
Firebase Admin account phoneNumber, ignoring editable profile phone fields,
and read invitationOnlyEvents/{kind:eventId}, not the public legacy collection.
The hook has been exercised with the saved-list/outbox service. The combined
suite now contains 34 passing tests. New code enforces explicit adminCity scope,
owner-only hidden cards (moderators may delete from dashboard), cancelled-event
read-only access, public-to-private prohibition and centre-public-only writes.
Uninvited moderators get moderation visibility, not participation entitlement.
This does not yet enforce those policies on existing production read/write
paths: client screens, storage writers, callables and rules migration remain.

The 7 December continuation adds handlers.js: an authenticated/App Check context
adapter for saved-list additions, queue requests, owner-only delivery status and
the verified caller's versioned WhatsApp preference. Tests exercise the real
access policy and outbox through this adapter, including a transferred event
that a super admin cannot send as its former owner. This is still a factory;
Firebase callable exports and production registration are not enabled. The
callable binding, rate/spend controls, lifecycle cleanup and full client flow
remain required. Business verification has been resubmitted by the account owner;
approval alone will not activate sending or prove Cloud API/coexistence setup.

The owner has submitted business verification, obtained a real phone number,
installed WhatsApp Business, and reports linking it to the Meta account. A Meta
account link alone does not demonstrate Cloud API registration. Preserve the
phone account until production Phone Number ID and API status are confirmed.
Using the phone app and API together requires supported coexistence onboarding;
Meta documents this as a Solution Partner/Tech Provider Embedded Signup route.
For an API-only direct migration, review the phone-app impact before changing
registration. Do not delete the phone WhatsApp account as routine troubleshooting.

Reference: https://developers.facebook.com/documentation/business-messaging/whatsapp/embedded-signup/onboarding-business-app-users

Nonsecret details can be supplied in chat:

1. Meta App ID and business portfolio name/ID.
2. WhatsApp Business/Messaging Account ID, exactly as labelled in the dashboard.
3. Business Phone Number ID and the actual registered sender phone number.
4. Approved display name and confirmation the number is registered/connected.
5. Approved template name, exact language code, assigned category and approval
   status. Prefer community_event_invitation, English (en); adapt server config
   if Meta approves en_US or another name instead. Template name/language and
   component counts must match exactly.
6. Confirmation billing is active and any business/publishing requirements shown
   in the dashboard are completed. Agree a monthly messaging budget before live
   activation; do not assume that 50 per event bounds overall platform spending.

Secret values must be installed directly into Google Secret Manager through a
secure setup step, never pasted into chat or committed to source:

- META_WHATSAPP_ACCESS_TOKEN: production system-user token, not temporary test token.
- META_WHATSAPP_APP_SECRET: Meta developer App Secret for POST HMAC validation.
- META_WHATSAPP_VERIFY_TOKEN: our generated webhook verification token, not the
  sender's two-step verification PIN. We generate and securely store this.
- PRIVATE_EVENT_PHONE_KEY: our generated stable random HMAC secret. Internal
  only; not a Meta field or a value the account owner needs to choose.

We will provide the callback URL and webhook verify-token setup once the
deployed handler is ready. Subscribe to the messages webhook field and ensure
the app is subscribed to the correct account. Receipt of a valid GET challenge
does not prove POST delivery tracking or opt-out processing works.

## Proposed template to submit

Use backend/functions-events/invitations/template.example.json as the reference.
This file is only a draft; Meta must approve the actual template and category.

Name: community_event_invitation
Language: English / en
Proposed category: MARKETING (do not assume a new event invitation is utility).

Body:

> You have an event invitation from {{1}} through Community Connect Australia. Open your invitation to view the details and respond.

Example body variable: Example Host.
Footer: Reply STOP to stop invitations.
Button: View invitation — dynamic URL https://communityconnect.siza.info/?{{1}}
Example URL: https://communityconnect.siza.info/?event=example_event_id

Keep the button prefix aligned with the deployed/app-linked domain. If Meta
rejects that URL-variable shape, revise the server routing/template together;
do not approve a button that bypasses the event card or invites arbitrary URLs.

## Remaining implementation / activation gates

- Separate Personal/Centre organiser type from Public/Invitation only visibility.
  Centre remains public; existing personal events keep their current visibility.
- Implement secure invitation-only storage and every read path for ordinary and
  registration events: queries/direct APIs, privacy/posters, feeds/calendars,
  notifications, shared links, registration and attendance operations. Apply
  the agreed owner/invitee/scoped-admin access and separate owner-only hidden rule.
- Add client contact/manual selection and My Events invitations in native/web.
  Store only selected numbers; phone verified by Firebase Auth is authoritative.
- Add server-enforced public-to-private prohibition and add-only list limits;
  invitation-only-to-public remains allowed. Define invite revocation carefully
  before exposing it, preserving audit/history and remaining quota semantics.
- Build verified recipient consent, including first-time nonmembers, evidence,
  preferences and opt-out. Hosts cannot turn contact selection into recipient
  consent. Meta setup alone does not resolve this product-policy requirement.
- Bind authenticated/app-checked Firebase callables to the core service with
  trusted owner/profile/ACL reads, protected Firestore rules and redacted status
  responses. No admin sending impersonation. Add spend/rate caps and retention.
- Register durable worker triggers, stale-send reconciliation and signed webhook
  ingress; implement BSUID-only identity/suppression handling before activation.
- Exercise duplicate jobs, revoked/hidden/deleted/converted/transferred events,
  cancellation races, provider callback races and real Meta delivery failures.
  An external send already accepted cannot be retracted by hiding an event.
- Activate only after exact template approval, credentials and live tests with
  consenting test numbers. Hold the combined production build/rollout until
  Android startup mitigation and separate SDK 27 migration acceptance also pass.

## References

- https://developers.facebook.com/documentation/business-messaging/whatsapp/get-started
- https://developers.facebook.com/documentation/business-messaging/whatsapp/access-tokens
- https://developers.facebook.com/documentation/business-messaging/whatsapp/templates/overview
- https://developers.facebook.com/documentation/business-messaging/whatsapp/webhooks/create-webhook-endpoint
- https://whatsappbusiness.com/policy/

Production identifier follow-up: the owner confirmed Phone Number ID
1531507963372981 for +61 466 569 225. The current production Messaging Account ID
was not displayed in that setup view. Earlier Business Settings showed
1651750789979218 for Community Connect Australia; that remains an unverified
candidate until its association with this production phone is checked. Never
reuse test sender 1463439980189505 / test Messaging Account 1829848654829667 for
the real sender configuration. No access token has been requested or stored in
this documentation.

## Video completion and next submission steps — 7 December 2026

The owner reported both videos recorded and successful template delivery, with
unsuccessful typed-message delivery. The next owner action is to attach the
sending/receiving recording to whatsapp_business_messaging and the separate
template-creation recording to whatsapp_business_management in the Tech Provider
App Review form, complete accurate service descriptions and any displayed
reviewer requirements, then submit. App Review and message-template review are
separate processes; neither approval is confirmed by recorded videos alone.

If free-form messaging is tested again, first establish the customer-service
window by sending an inbound message from the receiving WhatsApp account to
+61 466 569 225, then retry once and retain the actual error if it fails. Do not
assume an app bug or account lock from the reported typed-message failure alone.

Reference: https://developers.facebook.com/documentation/business-messaging/whatsapp/messages/send-messages
