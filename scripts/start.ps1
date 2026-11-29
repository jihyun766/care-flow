param(
    [string]$SttModel = 'D:\CARE_FLOW_MODELS\whisper-small',
    [string]$LlmModel = 'exaone3.5:7.8b',
    [string]$DataRoot = 'G:\내 드라이브\CARE_FLOW'  # 휴대폰 녹음이 들어오는 드라이브 폴더. 테스트는 -DataRoot 'D:\CARE_FLOW_TEST'
)
$ErrorActionPreference = 'Stop'
& "$PSScriptRoot\check_windows.ps1"
if ($LASTEXITCODE -and $LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
Set-Location "$PSScriptRoot\.."
$env:OLLAMA_NO_CLOUD = '1'
$env:HF_HUB_OFFLINE = '1'
$env:HF_HUB_DISABLE_TELEMETRY = '1'
$env:OLLAMA_MODELS = 'D:\OllamaModels'
if (-not (Get-Process ollama -ErrorAction SilentlyContinue)) {
    Write-Host 'AI(Ollama) 켜는 중...'
    Start-Process 'D:\Ollama\ollama.exe' -ArgumentList 'serve' -WindowStyle Hidden
}
# AI가 준비되기 전에 녹음을 처리하면 실패로 기록되고 다시 처리하지 않으므로 기다린다.
foreach ($i in 1..30) {
    try { Invoke-RestMethod 'http://127.0.0.1:11434/api/version' -TimeoutSec 2 | Out-Null; break } catch { Start-Sleep 1 }
    if ($i -eq 30) { Write-Host 'AI(Ollama)가 켜지지 않았습니다. D:\Ollama 를 확인하세요.'; exit 1 }
}
# PCFILTER가 D 드라이브의 라이브러리를 암호화해서 AppData에 환경을 둔다.
$python = "$env:APPDATA\CARE_FLOW_ENV\.venv\Scripts\python.exe"
# 지난번에 엑셀이 열려 있어 못 넣은 초안을 먼저 넣는다 (이미 넣은 것은 건너뜀).
& $python -m care_flow.excel_writer --root $DataRoot
& $python -m care_flow.main --root $DataRoot --stt-model $SttModel --llm-model $LlmModel

