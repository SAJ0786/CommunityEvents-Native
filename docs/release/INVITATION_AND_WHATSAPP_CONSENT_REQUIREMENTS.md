# Agreed invitation and WhatsApp consent flow

Confirmed by the user on 8 December 2026. These are requirements for the next
update, not a claim that the flow or WhatsApp sending is already deployed.
This agreement supersedes earlier host-specific consent and web consent proposals.

## Shared invitation page

- Show the inviting host, event title, date and brief description.
- Offer an "Open app to view event" button.
- Do not collect phone numbers, verify phones or collect consent on this page.
- Full details and RSVP are inside the app. New users install/register and then
  return to the invited event; retain the invitation through authentication.
- A webpage visit alone must not create an identified guest or an RSVP.

## Explicit app consent and profile preference

- On rollout, present the WhatsApp choice to every user, including existing users.
  The Home screen prompt is the latest agreed placement, rather than requiring
  users to encounter the login screen again after updating.
- Keep this separate from required terms/privacy acceptance, optional and initially
  unchecked when there is no valid recorded consent. Login, event access and RSVP
  must remain available after declining.
- Suggested brief wording: "Send me event invitations and reminders on WhatsApp
  from Community Connect Australia. I can opt out anytime."
- Record the user's explicit action server-side against their verified mobile
  number/current identity, with notice revision, scope, timestamp and source.
- This is permission to Community Connect Australia for invitations and reminders,
  not a separate permission request for every host or event.
- Add a WhatsApp invitations/reminders preference to Profile alongside the other
  consent settings. Switching it off must revoke permission for future sends.
- Prior policy acceptance, phone verification, a link visit or RSVP is not consent.
- Present the new notice once per user/relevant notice revision, remembering both
  acceptance and decline. Do not silently enable it for any existing user.

## Invitation entry and guest status

- A signed-in user with valid recorded consent follows the invitation link directly
  to the invited event and is recorded as that event's guest, idempotently.
- Do not ask that user for the same permission again. Reuse current consent and
  reflect it in Profile. Re-entry must not duplicate the guest record.
- Joining as a guest is distinct from RSVP: do not automatically mark "Going".
- Users without current permission may still view/respond in the app; the new
  optional prompt handles their WhatsApp choice.
- Keep event access controls in force when resolving invitation links.

## Reminder eligibility

- Send only to invited guests with current verified identity/phone and active consent.
- Include Going, Maybe and no RSVP; exclude Not going and revoked consent.
- Recheck eligibility at send time, including event cancellation/invitation removal.
- WhatsApp templates, credentials, webhook handling and sending activation still
  require their separate implementation and validation before outbound automation.

