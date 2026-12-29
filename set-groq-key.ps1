# Asks for your Groq API key and writes it into backend\.env
$file = Join-Path $PSScriptRoot "backend\.env"
$key = (Read-Host "Paste your Groq key (right-click pastes), then press Enter").Trim().Trim('"', "'")

if ($key -notlike "gsk_*") {
    Write-Host "NOT SAVED: a Groq key starts with gsk_" -ForegroundColor Red
    return
}
$lines = @(Get-Content $file | Where-Object { $_ -notmatch '^\s*GROQ_API_KEY\s*=' }) + "GROQ_API_KEY=$key"
Set-Content $file $lines -Encoding ascii

# Read it back from disk, so success is only reported when it really happened.
if (Select-String -Path $file -SimpleMatch "GROQ_API_KEY=$key" -Quiet) {
    Write-Host "SAVED in $file" -ForegroundColor Green
} else {
    Write-Host "NOT SAVED: could not write $file" -ForegroundColor Red
}
