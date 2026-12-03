# Event attendance responses — next release candidate

Status: 4 December 2026 — the user authorised push, deployment, new iOS/Android
builds and TestFlight/Google Play testing submission. Version 2.1.2 enables the
attendance feature. Production store publication remains a separate step.

## Agreed behaviour

- Every ordinary and registration-only event card offers Going, Not sure, Not going and Clear response. Selecting a choice keeps the card collapsed.
- Guests use the existing anonymous Firebase session. No name, phone, email or `users` profile is collected for a response. Registered accounts use their existing identity.
- One response per event occurrence per identity. A change moves the count; a clear removes it. Recurring occurrences are independent.
- The opened card shows the viewer's choice. Only the organiser or an authorised city administrator/super administrator sees the three totals. Names are not included.
- Hidden events remain owner-only, including when the owner also has an admin role. Hidden, cancelled, removed, archived and unapproved events do not accept responses.
- Going on a registration-only event is intent, not a booking, payment, capacity reservation or consent. The card reminds the viewer to complete registration.

These are indicative response counts, not verified attendance or headcounts. A guest using another browser/device, clearing application storage, or subsequently signing into a different identity may count again. No fingerprinting or cross-device identity matching is introduced. A response is for one identity, not a family/group size.

## Security and performance

`getEventAttendance` and `setEventAttendance` in the native checkout's `backend/functions-events/event-attendance.js` are the canonical backend implementation for both clients. Event kind is namespaced so identical ordinary and registration event IDs cannot mix.

Server transactions validate authentication, account status, current event visibility and role/city scope. Writes use request IDs, revision checks and atomic counter moves to prevent retry duplication, lost counter updates and stale writes. Client-supplied roles, owners and totals are not trusted.

`eventAttendanceTotals` is unreadable and unwritable by clients. Clients can read only their own `eventAttendanceMembers/{uid}/responses` subcollection and cannot write to it directly. Counts are returned only after server authorisation. Both repositories contain matching rules additions. Anonymous responses do not create incomplete member profiles or expose participant contact details.

Collapsed cards share one listener for the current identity's own responses; they make no totals requests. Opened cards request authorised totals and offer manual refresh. Background/account/role changes discard opened totals. Failed saves retain the last confirmed choice. Firebase Authentication account deletion triggers retry-safe response cleanup and counter reduction.

Anonymous sessions remain susceptible to deliberate repeat identities. Existing callable App Check rollout remains unenforced; these totals must never be used for ticket allocation or eligibility. Revisit enforcement/rate controls if abuse or material traffic appears.

## Activation checklist for a future authorised release

1. Deploy and emulator-check the two rules additions while preserving existing production rules. Check that each user can read only their own responses and no client, including admin, can directly read/write totals.
2. Configure `EVENT_ATTENDANCE_ENABLED=true` in the events-email function environment. Deploy only `getEventAttendance`, `setEventAttendance`, and `cleanupAttendanceAccount` from that codebase; avoid redeploying unrelated email jobs.
3. Enable `EVENT_ATTENDANCE_CLIENT_ENABLED=true` for the native candidate and `VITE_EVENT_ATTENDANCE_ENABLED=true` for the web candidate. Read-only web previews remain disabled.
4. Smoke-test guest/account responses, edit/clear/retry, registration reminder, separate recurring dates, scoped admin totals, hidden/cancelled events, foreground/account changes and account cleanup on staging and physical devices.
5. Release clients only after the rules and callables are available. Turning off the client flag hides the feature; turning off the backend flag rejects attendance calls. Existing events, registration records and capacity are untouched by attendance writes.

## Local verification

- `node scripts/test-event-attendance.cjs`: server concurrency/retry/counting, guest/no-profile flow, role/visibility boundaries, account cleanup, shared listener recovery, session isolation and mounted native/web control behaviour.
- `node scripts/test-registration-integration.cjs`: existing registration flows with the new child component isolated in established fixtures.
- `node scripts/verify-source.js`: source and UI bindings.
- Web: `node --test tests/*.test.mjs`, `node tools/check-unified-web.mjs`, production build.

The exact additive rules candidate also passed isolated Firebase Auth and Firestore
emulators: real concurrent transactions, own-query access, cross-user denial,
direct totals read/write denial, own-write denial and private callable totals.
Physical-device acceptance is still required. Deployment/build outcomes are
recorded in `TESTING_RELEASE_2_1_2.md`. GitHub synchronisation remains blocked by
the account-suspended HTTP 403 response; retain local commits until access returns.
