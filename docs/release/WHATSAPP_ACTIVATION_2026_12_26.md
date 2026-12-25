# WhatsApp production activation — 26 December 2026

The owner reports Facebook/Meta App Review approval. The live Firebase configuration was checked read-only: outbound sending, webhook and approval deployment flags are still off; production account/template configuration and all three WhatsApp Secret Manager values are absent. No paid test or guest messages have been sent.

## Completed while setup details are pending
- The worker dispatches only a transition into pending. Status writes no longer recursively trigger delivery.
- A pre-send pause/budget block has its own blocked state. The host can explicitly retry it after the cause is fixed; accepted or uncertain external sends retain duplicate suppression.
- Webhook verification, delivery/read receipts and STOP can run independently of an access token, approved sending template or spending budget. The receipt-only runtime cannot send.
- Cleanup remains available with inbound webhooks while outbound is paused. It preserves current-number opt-outs for verified web-only guests and verified STOP suppression received before registration/global consent.
- Reminder eligibility includes selected, opted-in app guests who have not responded, as well as joined web guests. Not going, revocation and mismatched account identity remain excluded.
- Added hidden local credential prompts and a read-only setup checker. Client status text recognises a paused/limited job.

## Owner setup: secrets
Run scripts/Set-WhatsAppSecrets.ps1 locally in PowerShell. It asks for the production system-user access token and Meta developer App Secret using hidden prompts, then stores them in Google Secret Manager for community-event-8b639. It creates a webhook verification token only when no enabled version already exists. It does not deploy, enable sending, change the phone account or send any message.

Do not enter a WhatsApp two-step verification PIN. Do not paste credentials into chat, source, command arguments, EXPO_PUBLIC/VITE variables or .env files. The helper passes values only through an in-memory stdin pipe and direct Secret Manager requests; console output contains status only. Existing Firebase CLI sign-in is required. The installer itself has been tested with a fake API; it has not been run against production with dummy values.

Check status with: node scripts/setup-whatsapp-secrets.cjs --check

## Required non-secret details
- Production WhatsApp Business/Messaging Account ID; approved invitation and reminder template names, exact language codes and components/button URL prefixes.
- Known production candidate: +61 466 569 225, Phone Number ID 1531507963372981. Meta App 1890344609074156, business portfolio 1401928408638866. Verify their current association using production credentials. Do not use the old locked Test Messaging Account 1829848654829667.
- The reminder timetable: owner confirmation requested; no default has been activated.
- Whole-app daily message and AUD spending limits, per-host limits, and a per-attempt reservation ceiling that covers the verified actual template cost. No spending default or bill cap is assumed. Existing accounting resets by UTC calendar day.

## Remaining implementation/activation
After the owner confirms timing and template contracts, finish the reminder scheduler with the event city's timezone, DST validation, per-slot deduplication, event-edit cancellation, and a consent/Not going recheck immediately before delivery. Scheduler implementation/activation is not claimed complete by this readiness change.

With credentials available, verify real sender health, approved template components, token access, billing and account/app association; adapt the transport to the actual approved contract. Deploy the inbound webhook first, verify a real signed POST/STOP path and subscribe the app to the correct production WABA's messages field. Delivery/read statuses are within messages; there is no separate statuses subscription field.

Keep outbound off until templates, budget, existing queue review and consent checks are complete. Ask the owner for one explicit opted-in test recipient before any live test message. A successful HTTP acceptance alone is not delivered/read confirmation. Do not replay historical invitation lists or uncertain sends.

Official references: https://developers.facebook.com/docs/graph-api/reference/whats-app-business-account/subscribed_apps/ and https://developers.facebook.com/documentation/business-messaging/whatsapp/templates/overview

No new production sender or worker was activated in this phase. The existing app/private invitation flow remains available. Test results and Git sync are appended after validation.

## Validation
- Native invitation/access/delivery/cleanup/setup suite: 109 tests passed.
- Native source/UI binding check: 175 JavaScript files passed; release configuration passed.
- Web suite: 335 tests passed; production build passed.
- Read-only production readiness check confirms sending/webhooks remain disabled and required secrets/configuration are missing.
- No deployment, live send or reminder scheduler activation was performed.

## Non-secret configuration reference
Keep these in the ignored backend/functions-events/.env.community-event-8b639 only after provider verification. Never store secrets there. False gates below are intentional; changing a gate alone is not an activation procedure.

```dotenv
WHATSAPP_APPROVAL_CONFIRMED=false
WHATSAPP_INVITATIONS_ENABLED=false
WHATSAPP_WEBHOOK_ENABLED=false
WHATSAPP_TEMPLATE_APPROVED=false
WHATSAPP_PHONE_NUMBER_ID=
WHATSAPP_MESSAGING_ACCOUNT_ID=
WHATSAPP_GRAPH_VERSION=v27.0
WHATSAPP_INVITATION_TEMPLATE=
WHATSAPP_TEMPLATE_LANGUAGE=
WHATSAPP_INVITATION_LIMITS=
```

The secure prompt script requires PowerShell 7 or later (pwsh).
