# Compact attendance design — 4 December 2026

Approved design implemented on web, iOS and Android. Transparent outline response
icon with a short label underneath; collapsed controls occupy existing utility
space without increasing the card height. Expanded viewers get their response
among the actions; authorised organisers/admins see three small icon/count totals
and their response control. Four response choices remain available in the menu.
Guest support, server permissions, counters and registration privacy are unchanged.

Native source commit: 80ece466946b0d4a6f3b7b8f81e7125fdcf28826.
Web source commit: d3f4564.

## Testing-channel publication

No new binary or public production OTA was needed or published.

| Platform | Testing build | Runtime | Group | Update |
| --- | --- | --- | --- | --- |
| iOS | 2.1.2 (17) | c3e6110a5d8864ea50484364ab6d1c836deb5004 | 7e226670-9b62-48ef-9b28-a7c7a947c2c0 | 01a23e5f-96f0-7924-a107-54feb0e8e50f |
| Android | 2.1.2 (111) | 0a2bf88d3a7dbb88cacd50229feea7f4f3e42d2d | 420c49b1-4b3f-4858-abfe-c4c8a6d2ee4c | 01a23e5f-96f0-7092-81cb-186ecb4df797 |

Channel and branch: preview. Each platform's runtime matched its signed build;
Expo manifest requests returned the exact update IDs above. Web Hosting is live
and its index/attendance bundle hashes match the tested local output.

Checks passed: 9 attendance/backend/UI cases; 57 native registration integration
cases; 327 web cases; source/UI binding and web production build. Browser fixture
at 320, 390 and 768 px confirmed exact card-height parity, transparent control,
choice/clear without card click propagation, keyboard focus/Escape and three
summary icons. Physical-device receipt/application is for the user's testing.

To apply: fully close and reopen the installed testing app twice while online.
The first launch downloads; a following launch applies. No forced reload is
introduced during an active registration or event edit.

Git fetch/push was attempted, but non-interactive credentials are unavailable.
Commits remain local until GitHub authentication is restored.
