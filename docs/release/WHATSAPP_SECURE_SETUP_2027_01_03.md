# Owner credential entry — 3 January 2027

The WhatsApp setup helper requires an explicit Firebase account for both installation and read-only checks. It selects only that signed-in account and the fixed Community Connect Firebase project community-event-8b639. It does not change global/project account defaults, revoke credentials, log out any Google account or touch MWA configuration.

In Windows PowerShell 5.1 or PowerShell 7, run scripts/Set-WhatsAppSecrets.ps1 -Account <Community Connect Google email>. Paste the production system-user access token and developer App Secret only into the two hidden prompts. No secret belongs in command arguments, chat, screenshots or source. Both values are validated before secret writes. The existing verifier is retained; a verifier is generated only when absent. The installer does not deploy functions, enable WhatsApp sending or send messages.

Readiness command: node scripts/setup-whatsapp-secrets.cjs --check --account <Community Connect Google email>.

Select the developer App Secret belonging to Meta app 1890344609074156. This is separate from the WhatsApp phone two-step verification PIN. Template submissions and App Review approval do not replace credential and provider verification.

Validation: three fake-API/account-isolation tests and PowerShell syntax parsing pass. The Windows PowerShell 5.1 subprocess argument/stdin path is checked with a local echo fixture and synthetic data only, without invoking the installer or Secret Manager. No real credential values were used in tests or written by the agent as part of this helper change.
