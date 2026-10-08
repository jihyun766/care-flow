# CARE FLOW — Windows 로컬 AI 최소 시제품

현재 구현 범위는 **지정 폴더 → CPU 한국어 음성인식 → 로컬 Ollama → 근거가 연결된 JSON 초안**입니다. 모바일 앱, SQLite 누적 기록, 승인, DOCX/PDF는 아직 구현하지 않았습니다. 실제 개인정보 대신 가상 상담만 사용하세요.

## 구조

```text
care-flow/
  care_flow/main.py         # 폴더 감시, STT, 로컬 LLM, 초안 검증
  scripts/check_windows.ps1 # Windows/CPU/GPU/RAM/디스크 점검
  scripts/start.ps1         # 점검 후 실행
  tests/test_pipeline.py    # 가상 데이터 처리 테스트
  requirements.txt
C:\CARE_FLOW/
  Incoming/CASE_001/        # 사례별 입력 음성
  Models/whisper-small/     # 미리 내려받은 STT 모델
  Data/CASE_001/<SHA256>/    # 원문·초안·상태·오류 (입력 파일별)
```

## 1. Windows 사양 확인

Windows 시작 메뉴에서 **PowerShell**을 열고 저장소 폴더로 이동합니다. 명령의 경로는 실제 다운로드 위치에 맞추세요.

```powershell
cd C:\경로\care-flow
powershell -ExecutionPolicy Bypass -File .\scripts\check_windows.ps1
```

이 명령의 Bypass는 해당 실행에만 적용됩니다. Windows 버전, CPU, RAM, GPU, 여유 공간을 표시합니다. GPU가 없어도 기본 CPU/int8 방식으로 실행합니다. 실행 스크립트도 프로그램 시작 전에 이 점검을 수행합니다.

## 2. 설치 순서

1. Python 공식 사이트에서 **Python 3.11 64비트** 설치 파일을 내려받습니다. 설치 화면에서 **Add python.exe to PATH**를 선택합니다.
2. Ollama 공식 Windows 설치 파일을 설치합니다. 설치 후 시스템 트레이에서 Ollama를 종료합니다.
3. PowerShell에서 아래 명령으로 클라우드 기능을 끈 로컬 서비스를 실행합니다. 기존 Ollama가 실행 중이면 먼저 종료해야 환경변수가 적용됩니다. 이 창은 열어 둡니다.

```powershell
$env:OLLAMA_NO_CLOUD = '1'
$env:OLLAMA_HOST = '127.0.0.1:11434'
ollama serve
```

4. 새 PowerShell 창을 열고 Python 환경과 의존성을 설치합니다.

```powershell
cd C:\경로\care-flow
py -3.11 -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
```

5. 로컬 모델을 준비합니다. 아래 모델은 **평가 후보**이며 한국어 성능이 검증된 최종 추천은 아닙니다. 모델 파일 다운로드는 인터넷이 필요하지만 상담 파일은 보내지 않습니다.

```powershell
ollama pull qwen2.5:3b
ollama list
New-Item -ItemType Directory -Force C:\CARE_FLOW\Models
$env:HF_HUB_DISABLE_TELEMETRY = '1'
.\.venv\Scripts\python.exe -c "from huggingface_hub import snapshot_download; snapshot_download('Systran/faster-whisper-small', local_dir=r'C:\CARE_FLOW\Models\whisper-small')"
```

인터넷 연결 전 모델 라이선스와 공식 배포처를 확인하세요. STT는 로컬 폴더만 읽으며 실행 중 모델을 자동 다운로드하지 않습니다. Ollama의 클라우드 모델은 사용하지 마세요. 전체 의존성 버전 고정과 설치물 공급망 검증은 운영 전 별도 작업입니다.

## 3. 최초 실행

가상 인물에 대한 30~60초 한국어 상담 음성을 WAV 또는 M4A로 준비합니다. 실제 이름·연락처·주소는 녹음하지 마세요.

```powershell
New-Item -ItemType Directory -Force C:\CARE_FLOW\Incoming\CASE_001
powershell -ExecutionPolicy Bypass -File .\scripts\start.ps1 -SttModel C:\CARE_FLOW\Models\whisper-small -LlmModel qwen2.5:3b
```

다른 창에서 완전히 녹음된 파일을 먼저 `.part` 이름으로 복사한 후 최종 확장자로 이름을 바꾸세요. **10초간 크기가 같다는 사실만으로 전송 완료를 보장할 수 없으므로 이 규칙이 필수입니다.**

```powershell
Copy-Item C:\경로\가상상담.wav C:\CARE_FLOW\Incoming\CASE_001\sample.wav.part
Rename-Item C:\CARE_FLOW\Incoming\CASE_001\sample.wav.part sample.wav
```

약 10초 안정화 후 순차 처리합니다. CPU 처리에는 수 분 이상 걸릴 수 있습니다. 종료는 `Ctrl+C`입니다. `Data\CASE_001\<해시>`에서 아래 파일을 확인하세요.

- `transcript.json`: 타임스탬프와 구간 ID가 있는 전사문
- `draft.json`: 12개 필수 항목, 근거 ID, `DRAFT` 상태
- `status.json`: 현재 단계와 상태
- `error.json`: 민감 내용을 포함하지 않는 오류 코드 (실패한 경우)

같은 사례의 같은 파일은 재처리하지 않습니다. 실패한 파일은 원문을 보존합니다. 원인을 해결한 뒤 해당 출력 폴더의 `error.json`만 삭제하면 재시도합니다. 성공한 초안은 자동 덮어쓰지 않습니다. 파일 감시는 2초 간격 폴링입니다. watchdog 기반 이벤트 감시는 다음 단계에서 검토합니다.

## 4. 정상 동작 판단과 오류 해결

- `STT` 실패: 모델 폴더에 `model.bin`, `config.json`, 토크나이저 파일이 있는지 확인하고, 음성이 로컬 플레이어에서 재생되는지 확인합니다. faster-whisper의 PyAV는 일반적으로 별도 FFmpeg 설치 없이 디코딩합니다.
- `LLM` 실패: `ollama list`에서 모델 확인, `ollama serve` 창 확인, `Invoke-RestMethod http://127.0.0.1:11434/api/tags`로 로컬 응답 확인. 모델 JSON 형식 또는 인용 검사 실패도 같은 단계로 기록됩니다. 민감한 전사문을 온라인 오류 분석 도구에 붙여 넣지 마세요.
- 감지되지 않음: `Incoming\CASE_001\파일.wav` 구조, 최종 확장자, `.part` 제거 여부를 확인합니다.
- 메모리 부족: 다른 프로그램을 종료하고 짧은 파일로 다시 평가합니다. GPU 자동 사용이나 클라우드 대체는 없습니다.

```powershell
.\.venv\Scripts\python.exe -m unittest discover -s tests -v
```

가상 테스트는 사례 분리·중복 방지·실패 보존·근거 검사를 검증합니다. 실제 STT/LLM을 대체한 테스트이므로 AI 정확도와 속도 검증을 의미하지 않습니다. 최초 구현은 이전 기록을 불러오지 않으므로 '이전 상담 대비 변화'는 확인 필요입니다. 날짜와 상담 유형 역시 임의 추정하지 않습니다.

## 모델 평가 기준

같은 가상 한국어 음성 3~5개로 STT small과 필요시 더 큰 모델, Ollama 3B~4B 양자화 후보를 비교하세요. Windows 작업 관리자에서 최대 RAM, 1분 음성의 전사 시간, LLM 생성 시간, 한국어 오인식, 잘못된 항목 분류, JSON/인용 검사 통과율을 기록합니다. `qwen2.5:3b`는 첫 평가 후보일 뿐입니다. 16GB에서 동시 작업 여유를 확인한 뒤 모델을 선정하세요.

## 개인정보와 이후 단계

- AI 호출 주소는 `127.0.0.1`에 고정하고 HTTP 프록시를 사용하지 않습니다. STT는 로컬 파일만 사용합니다. Ollama 서비스도 클라우드 기능을 끄고, 실제 운영 전에 방화벽/패킷 관찰로 외부 AI 통신 부재를 검증해야 합니다.
- 원음·전사문·초안은 현재 암호화하지 않은 로컬 파일입니다. 실제 개인정보 운영용이 아닙니다. BitLocker, Windows ACL, 사용자 권한, 백업 암호화, 보존/삭제 및 동의 절차 검증이 필요합니다.
- 인용 검사는 문장이 원문에 존재하는지만 확인합니다. 의미, 진술자, 관찰 여부, 진단 표현은 사람이 확인해야 합니다. 승인 기능이 없어 공식 기록 또는 누적 요약은 만들지 않습니다.
- Phase 2 Syncthing은 LAN의 명시적 장치 페어링과 TLS 연결을 사용하고, 글로벌 발견·릴레이·사용량 보고를 끄는 구성을 우선 평가합니다. 발견/중계 서버를 사용하면 연결 메타데이터가 외부에 노출될 수 있습니다. 파일 동기화는 AI 전송 기능이 아닙니다. 임시 파일이 최종 파일로 전환되는 동작을 검증한 뒤 연결하세요.
- 외부 모바일 접속은 Tailscale 등 인증된 사설망 안의 HTTPS API로 설계합니다. API를 공용 인터넷에 직접 공개하지 않습니다. 사설망만으로 브라우저 녹음과 HTTPS 인증이 해결되는 것은 아니므로 인증서·사용자 인증·권한을 따로 구성합니다.
- 다음 단계는 Windows 가상 음성 실제 실행 확인 후 Syncthing, SQLite 사례 기록, 모바일 검토/승인, 문서 출력 순서입니다.
