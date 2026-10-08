param(
    [Parameter(Mandatory=$true)][string]$SttModel,
    [Parameter(Mandatory=$true)][string]$LlmModel,
    [string]$DataRoot = 'C:\CARE_FLOW'
)
$ErrorActionPreference = 'Stop'
& "$PSScriptRoot\check_windows.ps1"
if ($LASTEXITCODE -and $LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
Set-Location "$PSScriptRoot\.."
$env:OLLAMA_NO_CLOUD = '1'
$env:HF_HUB_OFFLINE = '1'
$env:HF_HUB_DISABLE_TELEMETRY = '1'
& '.\.venv\Scripts\python.exe' -m care_flow.main --root $DataRoot --stt-model $SttModel --llm-model $LlmModel
exit $LASTEXITCODE
