#Requires -Version 5.1
# Owner-run setup: prompts are hidden; values are passed in memory over stdin.
# Do not paste credentials into chat, command arguments or .env files.
param(
    [Parameter(Mandatory = $true)]
    [ValidatePattern('^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$')]
    [string]$Account
)
$ErrorActionPreference = 'Stop'
$accessInput = Read-Host 'Production system-user WhatsApp access token' -AsSecureString
$secretInput = Read-Host 'Meta developer App Secret (not the phone PIN)' -AsSecureString
$accessPointer = [IntPtr]::Zero
$secretPointer = [IntPtr]::Zero
try {
    $accessPointer = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($accessInput)
    $secretPointer = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($secretInput)
    $payload = @{
        accessToken = [Runtime.InteropServices.Marshal]::PtrToStringBSTR($accessPointer)
        appSecret = [Runtime.InteropServices.Marshal]::PtrToStringBSTR($secretPointer)
    } | ConvertTo-Json -Compress
    $start = [Diagnostics.ProcessStartInfo]::new()
    $start.FileName = (Get-Command node -ErrorAction Stop).Source
    # Windows PowerShell 5.1 uses .NET Framework, which has no ArgumentList.
    # Windows filenames cannot contain quotes, and Account is validated above.
    # Only non-secret arguments are placed here; credentials still use stdin.
    $helperPath = Join-Path $PSScriptRoot 'setup-whatsapp-secrets.cjs'
    $start.Arguments = '"' + $helperPath + '" --install --account "' + $Account + '"'
    $start.UseShellExecute = $false
    $start.CreateNoWindow = $true
    $start.WindowStyle = [Diagnostics.ProcessWindowStyle]::Hidden
    $start.RedirectStandardInput = $true
    $start.RedirectStandardOutput = $true
    $start.RedirectStandardError = $true
    $child = [Diagnostics.Process]::Start($start)
    $output = $child.StandardOutput.ReadToEndAsync()
    $errors = $child.StandardError.ReadToEndAsync()
    $child.StandardInput.WriteLine($payload)
    $child.StandardInput.Close()
    $payload = $null
    $child.WaitForExit()
    Write-Output $output.GetAwaiter().GetResult()
    if ($child.ExitCode -ne 0) { throw $errors.GetAwaiter().GetResult() }
} finally {
    if ($accessPointer -ne [IntPtr]::Zero) { [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($accessPointer) }
    if ($secretPointer -ne [IntPtr]::Zero) { [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($secretPointer) }
    $payload = $null
    $accessInput.Dispose()
    $secretInput.Dispose()
}
