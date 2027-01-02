# WhatsApp daily limits — 3 January 2027

Admin Dashboard > Operations > WhatsApp Messaging now lets an active Super Admin
read and save the whole app's daily message and AUD spending caps. The defaults
are 500 message attempts and AUD $20.00. Both native and web clients use the same
protected backend settings; changing either client changes the shared caps.

Amounts are stored as integer cents. Valid values are 0–10,000 messages and
AUD $0–$10,000, with at most two decimal places. Either zero pauses automatic
sending. Daily accounting resets at 00:00 UTC, matching the existing send budget.
The screen displays today's attempts and reserved spending. Reservations cover
attempted sends, including ambiguous outcomes; they are not an invoice estimate.
These caps cover this application's automatic invitations and reminders, not
other services or manual sends through the WhatsApp Business account.

The settings API requires App Check, a non-anonymous Firebase account and a fresh
active Super Admin profile. City admins and ordinary users have no access.
Changes are transactional, revision checked and audited under
`whatsappInvitationControl/limits/history`. Today's budget counters are never
rewritten by a settings save. Reducing a cap below consumption stops new claims;
raising a cap preserves consumption and any independent outbound safety pause.
An in-flight message already reserved before a reduction can still complete.
The send-claim transaction reads these caps together with consumption, so queued
jobs use the latest settings. No Firestore client-write rule is added.

Missing settings use the defaults on the server, even before the first save.
Malformed saved limits or counters fail closed. Failed loads disable Save;
failed saves retain the draft, and uncertain results ask the admin to reload.
Concurrent admin edits cannot silently overwrite one another.

## Validation and release

- 53 focused backend/configuration/secret-helper tests passed, including strict
  roles, exact cents, stale revisions, currency guards and concurrent budgets.
- All 337 web tests, native source checks (181 files), release configuration
  checks and web production build passed.
- Actual native/web settings components passed synthetic browser QA at
  320/390/768px: defaults, saves, errors, stale edits, reload, zero pause, denied
  roles, failed initial load and no horizontal overflow. No real sends or
  production Super Admin writes were performed by these tests.
- The two settings callables are deployed in `australia-southeast1` in
  `community-event-8b639`, using `sajjadzaheer@gmail.com` explicitly. They bind no
  WhatsApp secrets. Existing MWA authentication was not changed.
- Web hosting was released; live verification and native update identifiers are
  recorded below after publication.
- Both testing fingerprints match installed binaries: iOS
  `573c81d5f3a454b864aa3081a8dce500d4e56374`, Android
  `fc827f7d76321e123f9fbdd9a05295fd470007b8`. The audited testing EAS snapshot was
  used temporarily and current EAS configuration restored byte for byte. No
  native dependencies or runtime overrides were introduced.

Evidence is retained locally in
`C:/Users/sajja/Documents/Codex/2026-10-18/th/work/whatsapp-admin-*`.
Physical-device and signed-in production form acceptance remain user checks.

## Published verification

Source commits: native `954281fc93dad9cc4fb1a3df1ddd0958ad83f9a9`, web
`6d29ecdb60133638e9528e902f7ba1bd755531e8`; both pushed and verified at origin/main.
Web hosting version `sites/community-event-8b639/versions/bd9890232bf3789f`
released at `2027-01-02T16:31:54.616Z`. Seven entry assets and the Admin Dashboard
chunk match the tested build byte for byte on the canonical domain. Both new
settings functions are ACTIVE, have no secret bindings and reject unauthenticated
calls with HTTP 401. Outbound remains false.

Testing OTA updates were published and their served manifests, runtime selection,
launch SHA-256 hashes and settings labels verified on both platforms:

- iOS update `01a2d742-a7f8-7d61-9449-8d218da2bbde`, group
  `d9c1e97a-d691-4692-a628-c1d7092bb1e0`.
- Android update `01a2d742-a7f8-7bda-b4a7-3bdb965b73aa`, group
  `7b12d231-22ee-4fce-aaa8-50ca2017aa15`.

Open the matching testing app online for about 30 seconds, fully close and reopen
to apply. No new binary, app-store submission or production-channel update was
made. Previous rollback points are the 17 December invitation navigation updates.

## WhatsApp setup state

Saving these limits does not enable outbound sending. Invitation/reminder
activation remains off. A verified per-attempt AUD reservation ceiling must be
configured before paid sending; no price was guessed. Scheduler delivery at
24 hours and 2 hours before the event is still outstanding.

The preceding setup work verified the production sender, approved templates and
stored secrets without logging their values. Meta approved language `en` for
`community_event_invitation` (host body variable) and
`community_event_reminder` (event, host, date, time body variables). Both use the
actual approved button prefix `https://communityconnect.siza.com.au/{{1}}`.
The sender adapter preserves the leading query separator in the dynamic suffix;
reminders use the four approved variables. No real WhatsApp message was sent.

The receipt-only `whatsAppInvitationWebhook` is deployed independently of outbound
sending. Meta dashboard callback verification and subscription to `messages`,
delivery/STOP acceptance and controlled paid sending remain outstanding. The
secure setup helper supports copying the webhook verifier directly to the
Windows clipboard without printing it. Do not paste tokens into chat or Git.
