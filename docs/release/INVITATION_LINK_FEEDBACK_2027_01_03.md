# Invitation link failure feedback — 3 January 2027

## Production diagnosis
Read-only Cloud Logging checks for getEventInvitationLink showed successful callable verification followed by HTTP 404 responses. The existing private test event was dated 20 December 2026. The public invitation service intentionally rejects expired events. The latest native Diagnostics Register timeline contained navigation/lifecycle events but no invitation failure entry because that catch path did not report diagnostics.

The owner created a new private test event dated 10 January 2027 and successfully copied its link. Its public preview returned HTTP 200. No event record, account default, MWA configuration or messaging setting was changed during investigation. Reads used the explicit Community Connect Google account and project community-event-8b639. Private invitation tokens and customer details are omitted from this handover.

## Client changes
- Prepare and validate the invitation link before copying/sharing. Ignore results from previous event selections and obsolete requests.
- Show loading, request failure and Retry invitation link beside the copy control. Web no longer silently discards link failures.
- Show a selectable host-only invitation link on mobile and PC. Provide a dedicated web copy button and a manual selection fallback when clipboard writing rejects or returns false.
- Confirm copying only after the clipboard operation succeeds. Native failures are recorded with a fixed message and bounded error code, without invitation URLs, event contents or guest data.
- Preserve server ownership, App Check, expiry and hidden-event checks. No backend access controls were relaxed and no invitation messages were sent.

## Validation and release boundary
Native source/UI binding verification passed for 177 JavaScript files; six focused invitation contract/clipboard tests passed. All 336 web tests passed and the production web build passed. Offline tests exercise the actual native screen through a DOM adapter and the actual web workspace, with mocked callable/clipboard responses: success, denied writes, visible unavailable errors, retry recovery and delayed responses after event navigation. These are not physical-device clipboard acceptance tests.

No Firebase, web hosting or OTA deployment is included in this change. Creating a future-dated test event unblocks the existing installed app without deployment. The clearer client feedback is prepared for the next web/OTA release.
