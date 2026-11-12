> **참고용 문서입니다.** ChatGPT 대화에서 정리한 인수인계 내용이라 환경설정이나 다른 대화가 섞여 있고, 100% 정확하지 않습니다.
> 실제 상태는 파일과 환경을 직접 확인하고, 불확실한 부분은 사용자에게 물어본 뒤 진행합니다.
> 이 문서는 2026-11-12에 저장했습니다. 저장 당시 확인된 차이:
> - 개발 폴더는 `D:\CARE_FLOW_DEV`에서 `G:\내 드라이브\연구소GP\care-flow`로 옮겼다 (D 원본과 백업 `D:\CARE_FLOW_DEV_backup_20261112`는 그대로 있음)
> - 실제 상담 데이터 폴더는 `G:\내 드라이브\연구소GP1_개인자료\CARE_FLOW_DATA`로 정했다 (아래 문서의 `D:\CARE_FLOW_DATA`, `C:\CARE_FLOW` 대신)
> - C드라이브 여유 공간은 0GB가 아니라 약 27GB였다
> - huggingface-hub 0.36.2는 설치되어 있다. `D:\CARE_FLOW_MODELS\whisper-small` 폴더는 비어 있다 (모델 미다운로드)

---

# CARE FLOW 프로젝트 통합 인수인계 및 Claude Code 개발 지시서

## 1. 프로젝트 개요

### 1.1 프로젝트명
**CARE FLOW — AI 기반 사회복지 통합사례관리 기록지원 시스템**

슬로건: **Record Less. Care More.**

### 1.2 개발 목적

사회복지사가 상담이나 가정방문을 수행한 이후 상담내용을 음성으로 기록하면, AI가 이를 분석하여 표준화된 사례관리 상담일지와 욕구사정표를 자동 작성하고, 사례별 기록을 누적 관리하는 시스템을 개발한다.

최종적으로 갤럭시 스마트폰에서 간편하게 사용할 수 있는 CARE FLOW 앱을 구현한다.

핵심 목적은 다음과 같다.

1. 사회복지사의 상담기록 작성 부담 감소
2. 상담내용의 구조화 및 기록 표준화
3. 대상자의 욕구와 문제·위험요인 체계적 관리
4. 과거 상담기록과 신규 상담기록의 연속성 확보
5. 사례관리 위기도사정의 근거 기반 지원
6. 개인정보 보호를 위한 로컬 AI 환경 구현
7. 사회복지사의 전문적 판단과 최종 승인 유지

**중요 원칙:** AI는 사회복지사의 판단을 대체하지 않는다. AI는 상담기록과 사정 초안을 작성하고, 사회복지사가 검토·수정·승인한다.

---

## 2. 최종 서비스의 사용 시나리오

### 2.1 실제 이용 절차

1. 사회복지사가 갤럭시 스마트폰에서 CARE FLOW 앱을 실행한다.
2. 대상자의 CASE ID를 선택한다.
3. 상담이나 가정방문 후 주요 내용을 음성으로 기록한다.
4. 음성파일이 인증·암호화된 연결을 통해 지정된 로컬 PC로 전달된다.
5. 로컬 STT가 음성을 한국어 텍스트로 변환한다.
6. 로컬 LLM이 전사문을 분석해 상담내용, 욕구, 문제, 위험요인, 개입내용, 후속조치를 분류한다.
7. 동일한 CASE ID의 이전 상담기록을 조회한다.
8. 기존 상담 대비 변화된 내용과 추가 확인사항을 정리한다.
9. CARE FLOW 통합사례관리 엑셀 양식에 상담기록 및 욕구사정 초안을 입력한다.
10. 관련 문제·위험사정 및 공공위기도 문항에 상담근거를 연결한다.
11. 사회복지사가 AI 초안을 검토·수정·승인한다.
12. 승인된 기록을 해당 사례의 누적 이력에 반영한다.

### 2.2 예시

가상 사례 CASE_001

첫 번째 상담:
- 대상자는 화장실 이동에 불안감을 느낌
- 화장실에 안전손잡이가 설치되어 있지 않음
- 낙상 예방을 위한 환경 개선이 필요함

두 번째 상담:
- 안전손잡이 설치 완료
- 화장실 이동에 대한 불안감은 지속
- 추가적인 이동능력 평가 필요

AI는 두 상담을 비교하여 다음 정보를 구분해야 한다.

- 개선된 사항: 안전손잡이 설치 완료
- 지속되는 문제: 이동 불안감
- 추가 확인사항: 낙상 경험, 이동능력, 일상생활 수행 수준
- 후속조치: 담당 사회복지사 검토 후 개입계획 수립

상담에서 확인되지 않은 사실은 임의로 생성하지 않는다.

---

## 3. 개발 도구 및 기술구조

### 3.1 사용 도구

- GitHub: 소스 코드 저장 및 버전 관리
- Codex: 기존 Phase 1 코드 생성에 활용
- Claude Code: 이후 개발, 코드 검토, 통합 및 오류 해결에 활용
- Python 3.11: 로컬 AI 처리
- Ollama: 로컬 LLM 실행
- qwen2.5:3b: 현재 설치된 경량 LLM 평가 후보
- faster-whisper: 한국어 음성인식
- huggingface-hub: Whisper 모델 파일 다운로드
- SQLite: 향후 사례별 기록 저장
- Excel(XLSX): 사례관리 입력·출력 양식
- Android Studio 및 Kotlin: 향후 갤럭시 앱 개발

### 3.2 권장 아키텍처

Android 스마트폰
→ 음성 녹음
→ 암호화된 파일 전송
→ Windows 로컬 PC
→ faster-whisper 음성인식
→ Ollama 로컬 LLM
→ 사례기록 조회
→ 상담기록 JSON 생성
→ 엑셀 양식 매핑
→ 사회복지사 검토·승인
→ 사례별 기록 누적

초기 개발에서는 스마트폰 앱보다 **Windows에서 음성인식·LLM 분석·엑셀 자동입력이 정상적으로 실행되는 최소 기능**을 먼저 완성한다.

---

## 4. GitHub 저장소 정보

### 4.1 저장소

- GitHub 계정: `jihyun766`
- 저장소명: `care-flow`
- 저장소 주소: https://github.com/jihyun766/care-flow
- 공개 범위: Private
- 기본 브랜치: `main`

### 4.2 기존 Phase 1 코드

이전에 확인된 저장소 구조는 다음과 같다.

```text
care-flow/
├── care_flow/
│   └── main.py
├── scripts/
│   ├── check_windows.ps1
│   └── start.ps1
├── tests/
│   └── test_pipeline.py
├── requirements.txt
├── README.md
└── .gitignore
```

Phase 1의 기본 개발 범위:

- 지정 폴더 내 음성파일 처리
- CPU 기반 한국어 STT
- Ollama 로컬 LLM 호출
- 근거가 연결된 JSON 상담기록 초안 생성
- 사례 ID 구분
- 원문 및 오류 상태 기록
- 가상 데이터 기반 테스트

README에 따르면 SQLite 누적관리, 모바일 앱, 검토·승인, 문서 출력은 아직 구현되지 않은 상태였다.

**Claude Code는 실제 최신 GitHub 코드와 로컬 파일을 읽어 현재 구현 범위를 다시 확인해야 한다.**

### 4.3 현재 로컬 프로젝트

기존에는 다음 경로에서 작업했다.

`C:\CARE_FLOW_DEV`

C드라이브 저장 공간 부족 문제로 프로젝트를 다음 위치로 복사했다.

`D:\CARE_FLOW_DEV`

사용자는 아래 파일의 존재를 확인했다.

`D:\CARE_FLOW_DEV\scripts\start.ps1`

다만 GitHub ZIP을 내려받아 복사한 적이 있으므로, D드라이브 폴더가 Git 저장소로 초기화되어 있는지는 별도로 확인해야 한다.

**중요: GitHub 최신 코드와 로컬 코드가 동일하다고 가정하지 않는다.**

---

## 5. 현재 Windows 개발환경

### 5.1 하드웨어 및 운영체제

- Windows 11 Pro 64비트
- Intel Core i5 13세대 계열
- RAM 약 16GB
- CUDA GPU 미탐지
- CPU 중심 AI 실행
- 사용 스마트폰: Samsung Galaxy S23+
- Python 3.11 사용

### 5.2 저장 공간 문제

개발 과정에서 다음 문제가 확인되었다.

- C드라이브 여유 공간: 0GB로 표시됨
- D드라이브 여유 공간: 약 76GB로 표시됨
- C드라이브에서 Ollama와 Python 패키지 설치 중 공간 부족 오류 발생

따라서 CARE FLOW 개발 관련 파일은 가급적 D드라이브에서 관리한다.

### 5.3 현재 개발 폴더

```text
D:\
├── CARE_FLOW_DEV\
│   ├── care_flow\
│   ├── scripts\
│   ├── tests\
│   ├── README.md
│   └── requirements.txt
│
├── CARE_FLOW_ENV\
│   ├── .venv\
│   └── temp\
│
├── Ollama\
│   └── ollama.exe
│
├── OllamaModels\
│
└── CARE_FLOW_MODELS\
    └── whisper-small\
```

`CARE_FLOW_MODELS\whisper-small`은 다운로드를 시도한 경로이며, 모델 설치가 완료되었다고 아직 확인하지 않았다.

향후 별도 데이터 저장소도 D드라이브에 구성한다.

권장 경로:

`D:\CARE_FLOW_DATA`

### 5.4 Python 가상환경

경로:

`D:\CARE_FLOW_ENV\.venv\Scripts\python.exe`

Python 3.11 가상환경 생성이 확인되었다.

다음 패키지 설치도 사용자 확인을 통해 완료되었다.

- `faster-whisper`
- `watchdog`

실행 명령 예시:

```powershell
& "D:\CARE_FLOW_ENV\.venv\Scripts\python.exe" --version
```

### 5.5 환경변수 설정

C드라이브 공간 부족으로 Python 설치 임시 폴더를 다음과 같이 변경했다.

```powershell
$env:TEMP = "D:\CARE_FLOW_ENV\temp"
$env:TMP = "D:\CARE_FLOW_ENV\temp"
$env:TMPDIR = "D:\CARE_FLOW_ENV\temp"
```

모델 다운로드에 사용할 Hugging Face 캐시 권장 경로:

```powershell
$env:HF_HOME = "D:\CARE_FLOW_ENV\hf-cache"
```

현재 PowerShell 세션에서 설정한 환경변수는 새 PowerShell 창에서 유지되지 않을 수 있으므로, Claude Code는 매 실행 시 환경을 검증해야 한다.

또한 환경변수가 D드라이브를 가리키더라도 Windows와 설치 도구가 일부 시스템 파일을 C드라이브에 사용할 가능성은 있다.

---

## 6. Ollama 설치 및 확인 내용

### 6.1 Ollama 프로그램

설치 경로:

`D:\Ollama\ollama.exe`

PowerShell에서 직접 실행하여 버전이 표시되는 것을 확인했다.

```powershell
& "D:\Ollama\ollama.exe" --version
```

PATH에도 `D:\Ollama`를 등록했으며, 새 PowerShell에서 다음 명령어가 작동하는 것을 확인했다.

```powershell
ollama --version
```

### 6.2 로컬 AI 모델

사용 모델:

`qwen2.5:3b`

모델 다운로드:

```powershell
ollama pull qwen2.5:3b
```

모델 저장 경로로 다음을 설정했다.

`D:\OllamaModels`

확인 명령:

```powershell
ollama list
```

모델 다운로드를 완료한 후 정상 설치 여부를 확인하는 과정을 진행했다. Claude Code는 모델이 실제로 해당 경로에 설치되어 있고 로컬 서버에서 접근 가능한지 재확인해야 한다.

### 6.3 개인정보 보호 설정

권장 환경:

```powershell
$env:OLLAMA_NO_CLOUD = "1"
$env:OLLAMA_HOST = "127.0.0.1:11434"
$env:OLLAMA_MODELS = "D:\OllamaModels"
```

Ollama는 로컬 모델만 사용한다.

- 외부 OpenAI API 호출 금지
- 클라우드 LLM 사용 금지
- 실제 상담내용 외부 전송 금지
- 로컬 API 사용
- 클라우드 모델 자동 전환 금지

개발 중에는 가상 상담자료만 사용한다.

---

## 7. 현재 진행 중인 작업: Whisper 음성인식 모델 설치

### 7.1 설치 목적

한국어 음성파일을 텍스트로 변환하기 위해 `faster-whisper-small` 모델을 다운로드해야 한다.

모델:

`Systran/faster-whisper-small`

설치 목표 경로:

`D:\CARE_FLOW_MODELS\whisper-small`

### 7.2 기존 오류

다음 명령어 실행 시:

```powershell
& "D:\CARE_FLOW_ENV\.venv\Scripts\python.exe" -c "from huggingface_hub import snapshot_download; snapshot_download('Systran/faster-whisper-small', local_dir=r'D:\CARE_FLOW_MODELS\whisper-small')"
```

다음 오류가 발생했다.

```text
ModuleNotFoundError: No module named 'huggingface_hub'
```

원인:

해당 Python 가상환경에서 `huggingface_hub` 패키지를 불러올 수 없었다.

### 7.3 이후 진행 상황

D드라이브 임시 폴더 설정:

```powershell
$env:TEMP = "D:\CARE_FLOW_ENV\temp"
$env:TMP = "D:\CARE_FLOW_ENV\temp"
```

이후 다음 명령어로 패키지 설치를 진행했다.

```powershell
& "D:\CARE_FLOW_ENV\.venv\Scripts\python.exe" -m pip install --no-cache-dir "huggingface-hub>=0.23,<1"
```

마지막으로 확인된 출력은 pip 업데이트 안내였다.

```text
[notice] To update, run:
D:\CARE_FLOW_ENV\.venv\Scripts\python.exe -m pip install --upgrade pip
```

**현재 `huggingface-hub` 설치 성공 여부는 최종 확인되지 않았다.**

### 7.4 Claude Code의 다음 작업

먼저 다음을 확인한다.

```powershell
& "D:\CARE_FLOW_ENV\.venv\Scripts\python.exe" -m pip show huggingface-hub
```

패키지가 없으면 D드라이브 환경에서 설치한다.

이후 Whisper Small 모델을 D드라이브에 다운로드하고 다음 파일을 확인한다.

```text
D:\CARE_FLOW_MODELS\whisper-small\model.bin
D:\CARE_FLOW_MODELS\whisper-small\config.json
```

두 파일의 존재와 모델 로딩 성공 여부까지 검증한다.

---

## 8. CARE FLOW 실행 스크립트 수정 이력

기존 GitHub의 `scripts/start.ps1`은 프로젝트 내부의 Python 환경을 사용하도록 작성되어 있었다.

기존 코드:

```powershell
& '.\.venv\Scripts\python.exe' -m care_flow.main --root $DataRoot --stt-model $SttModel --llm-model $LlmModel
```

그러나 Python 가상환경을 D드라이브의 별도 폴더에 설치했으므로, 사용자가 다음과 같이 수정했다.

```powershell
& "D:\CARE_FLOW_ENV\.venv\Scripts\python.exe" -m care_flow.main --root $DataRoot --stt-model $SttModel --llm-model $LlmModel
```

사용자는 수정 후 `CARE_FLOW_ENV` 경로가 표시되는 것을 확인했다.

백업 파일도 작성하도록 안내받았다.

```text
D:\CARE_FLOW_DEV\scripts\start_backup.ps1
```

Claude Code는 실제 파일을 확인하여 수정사항이 정상 반영되었는지 검증한다.

추가 확인 필요:

- `start.ps1`의 기본 DataRoot가 C드라이브로 설정되어 있는지
- `check_windows.ps1`이 D드라이브 환경에서 정상 작동하는지
- Python 실행 파일 경로가 정확한지
- STT 모델 경로가 D드라이브를 사용하는지
- Ollama가 D드라이브의 모델을 불러오는지
- 로그 및 상담결과 저장 위치가 D드라이브인지

하드코딩보다 환경설정 파일이나 실행 인자로 경로를 제어할 수 있도록 개선하는 것을 권장한다.

---

## 9. 통합사례관리 엑셀 설계

### 9.1 최신 엑셀 양식

최신 기준 파일명:

`CARE_FLOW_통합사례관리_중복성검토_단일근거입력_v5.xlsx`

해당 파일은 사례관리 기록과 위기도 점수화를 통합한 개발용 양식이다.

GitHub에 파일을 업로드했다고 사용자가 보고했지만, 실제 업로드 위치와 파일명은 Claude Code가 저장소에서 확인해야 한다.

저장소에 파일이 없다면 원본을 요청하거나 로컬 파일 위치를 확인한다.

**엑셀 양식, 문항, 점수 산식을 임의로 재구성하지 않는다.**

### 9.2 주요 시트 및 기능

주요 관리 영역:

1. 대상자관리
2. 상담기록
3. 욕구사정
4. 위기도사정
5. 문제·위험사정 점수기준
6. 문제·위험사정 20문항
7. 문제·위험사정 유형판정
8. 공공위기도 34문항 기준
9. 공공위기도 평가기록
10. 공공위기도 영역판정
11. 사례별 누적요약
12. 개입·후속관리
13. 원문근거 기록
14. 사정연계 대장
15. AI 자동입력 매핑
16. 공통상담근거 대장
17. 20문항·34문항 중복 매핑
18. 독립 확인문항 및 운영원칙

이는 기능별 목록이다. 실제 시트명은 엑셀 파일을 읽어 확인해야 한다.

### 9.3 문제·위험사정 20문항

기존 도구의 평가 구조:

- 심각성: 1~6점
- 기간: 1~5점
- 대처능력: 1~6점

문항별 점수는 세 항목이 모두 확인된 경우에만 계산한다.

기존 유형분류:

- 120점 미만: 단순형
- 120점 이상~180점 미만: 일반형
- 180점 이상: 집중형

단, 모든 문항 평가가 완료된 경우에만 최종 유형을 확정해야 한다.

AI는 확인되지 않은 점수를 임의 입력해서는 안 된다.

### 9.4 공공위기도 평가

엑셀에는 10개 영역과 M01~M34의 34문항이 구성되어 있다.

영역:

- 안전
- 건강
- 일상생활유지
- 가족관계
- 사회적 관계
- 경제
- 교육
- 고용
- 생활환경
- 법률 및 권익보장

문항별 허용 점수와 영역별 선정조건이 다르다.

특정 문항의 점수 기준과 여러 문항의 합산 조건을 적용하여 영역별 위기도를 판정한다.

기존 안내에는 36문항이라는 표현이 있었으나 실제 평가표는 34문항으로 구성되어 있었다.

**공식 매뉴얼과 대조하기 전에는 누락 또는 표기 오류 여부를 확정하지 않는다.**

### 9.5 중복 문항 관리

문제·위험사정 20문항과 공공위기도 34문항의 상당 부분은 같은 욕구 또는 문제영역을 평가한다.

중복성이 높은 영역:

- 가족관계
- 돌봄부담
- 일상생활
- 경제
- 고용
- 주거환경
- 신체건강
- 정신건강

하지만 두 도구는 평가 목적과 점수화 방식이 다르다.

따라서 기존 공식 점수 문항을 임의 삭제하지 않고, **상담근거를 한 번만 입력하여 관련 평가문항들이 공통으로 활용하도록 설계**한다.

권장 운영 방식:

- 기본 사정: 공공위기도 34문항
- 필요 시 심층사정: 문제·위험사정 20문항
- 공통상담근거: 단일 입력
- 점수 산정: 개별 평가기준 적용
- 최종 판정: 사회복지사 확인 및 승인

---

## 10. AI 자동입력 데이터 구조

### 10.1 기본 연결 ID

각 사례와 기록을 연결하기 위해 다음 식별자를 사용한다.

- CASE ID: 대상 사례 구분
- 상담ID: 상담 회차 구분
- 사정ID: 욕구·위기도사정 구분
- 근거ID: 전사 원문 내 근거 구분

### 10.2 기본 JSON 구조

다음은 설계 예시이다. 실제 엑셀 열 구조에 맞춰 조정한다.

```json
{
  "case_id": "CASE_001",
  "consultation_id": "CONSULT_001",
  "record_status": "DRAFT",
  "consultation": {
    "main_content": [],
    "client_statements": [],
    "social_worker_observations": [],
    "identified_needs": [],
    "interventions": [],
    "follow_up": [],
    "changes_from_previous": [],
    "items_to_verify": []
  },
  "evidence": [
    {
      "evidence_id": "S1",
      "original_text": "화장실 이동이 아직 불안합니다.",
      "source_type": "client_statement"
    }
  ],
  "risk_assessment": {
    "confirmed_facts": [],
    "related_items": [],
    "unverified_items": [],
    "approved_scores": null
  },
  "approval": {
    "status": "PENDING",
    "approved_by": null,
    "approved_at": null
  }
}
```

### 10.3 AI 분석 규칙

1. 음성 전사 원문을 보존한다.
2. AI 요약과 원문을 구분한다.
3. 대상자 진술과 사회복지사 관찰을 구분한다.
4. 주요 욕구를 영역별로 분류한다.
5. 이전 상담 대비 변화를 파악한다.
6. 근거가 없는 내용은 생성하지 않는다.
7. 확인되지 않은 항목은 '확인 필요'로 표시한다.
8. 위기도 점수를 자동 확정하지 않는다.
9. 기존 상담일지 및 사정결과를 덮어쓰지 않는다.
10. 승인된 기록만 공식 사례이력 및 누적요약에 반영한다.

---

## 11. 개인정보 보호 및 보안 원칙

CARE FLOW는 사회복지 사례관리의 민감한 정보를 다루기 때문에 다음 원칙이 필수이다.

1. 외부 클라우드 LLM을 사용하지 않는다.
2. 상담기록을 OpenAI 또는 다른 외부 AI API로 전송하지 않는다.
3. STT와 LLM은 PC 내부에서 실행한다.
4. 모델 다운로드와 실제 상담 데이터 처리를 구분한다.
5. CASE ID별 접근을 분리한다.
6. 다른 사례의 데이터가 혼합되지 않도록 검증한다.
7. 원문과 AI 생성 결과의 근거를 보존한다.
8. 사회복지사 승인 전에는 공식 기록으로 확정하지 않는다.
9. 저장자료의 암호화, 권한관리, 감사로그, 백업, 보존·삭제 정책을 구현한다.
10. IRB, 개인정보 처리 근거, 기관 내부 규정을 확인하기 전에는 실제 개인정보를 활용한 테스트를 하지 않는다.

현재 시제품에서 로컬 파일 암호화 및 접근통제는 완전히 구현되었다고 확인되지 않았다.

따라서 **가상의 상담사례만 사용한다.**

---

## 12. Claude Code가 수행해야 할 개발 작업

### Phase A. 개발환경 진단 및 복구

가장 먼저 현재 노트북 환경을 확인한다.

- D드라이브 폴더 구조
- Python 실행환경
- 설치된 Python 패키지
- Ollama 서버 상태
- qwen2.5:3b 모델
- huggingface-hub 설치 여부
- Whisper Small 모델 파일
- CARE FLOW 코드
- start.ps1
- GitHub 연결 상태
- 최신 엑셀 v5 파일 존재 여부

기존 설치 프로그램을 불필요하게 다시 설치하지 않는다.

C드라이브 공간이 0GB로 확인되었으므로 가능한 모든 개발 작업에 D드라이브를 사용한다.

### Phase B. Whisper 모델 설치

`huggingface-hub`를 확인한 뒤 필요한 경우 설치한다.

Whisper Small을 D드라이브에 다운로드한다.

모델 파일이 정상적으로 존재하는지 확인한다.

가상 한국어 음성으로 실제 STT가 실행되는지 시험한다.

### Phase C. Ollama 연동

다음 사항을 확인한다.

- 로컬 Ollama 서버 실행
- qwen2.5:3b 모델 조회
- Python에서 Ollama API 호출
- JSON 생성 여부
- 상담내용 근거 추적
- 외부 클라우드 호출 부재

### Phase D. CARE FLOW 기본 실행

기존 Phase 1 프로그램을 실제 실행한다.

가상 상담 음성파일을 다음 흐름으로 처리한다.

음성파일 → STT → 로컬 LLM → 상담기록 JSON 초안

각 단계의 오류를 구분하여 기록한다.

### Phase E. Excel v5 자동입력

실제 v5 파일을 읽어 시트명과 열 구성을 분석한다.

그 후 다음 기능을 구현한다.

- 상담기록 초안 작성
- 욕구사정 자동 분류
- 공통상담근거 자동입력
- CASE ID 연계
- 상담ID 생성
- 근거ID 연결
- 이전 기록 조회
- 변화내용 비교
- 사정표 관련 문항 연결
- AI 초안 상태 관리

기존 위기도 점수 계산식과 평가기준은 보존한다.

엑셀 원본은 직접 덮어쓰지 말고, 테스트용 사본에 저장한다.

원본 서식, 계산식, 데이터 유효성 검사, 시트 구성이 손상되지 않았는지 검증한다.

### Phase F. 사례별 기록 누적

SQLite 기반 사례이력을 구현한다.

사례별로 다음 내용을 저장한다.

- 전사 원문 및 음성파일 참조
- AI 작성 초안
- 승인된 상담일지
- 승인된 사정결과
- 누적 요약
- 수정 및 승인 이력

기존 기록의 삭제·덮어쓰기를 방지한다.

### Phase G. 모바일 앱 연결

기본 기능이 Windows에서 검증된 후 진행한다.

- Android 앱
- CASE ID 선택
- 음성녹음
- 상담 종료
- PC 전송
- AI 처리 상태 확인
- 상담일지 검토·수정
- 승인 및 저장

스마트폰 자체에서 모든 AI 모델을 실행할 필요는 없다.

초기 아키텍처는 스마트폰 입력 + PC 로컬 AI 처리 방식으로 유지한다.

---

## 13. 개발 시 반드시 지켜야 할 규칙

### 코드 수정 원칙

- 기존 GitHub 코드를 먼저 분석한다.
- 기존 기능을 삭제하지 않는다.
- 기존 개발환경을 무작정 재설치하지 않는다.
- 파일 수정 전 백업한다.
- 중요 변경사항은 Git 브랜치로 분리한다.
- 완료된 기능은 테스트한다.
- 변경 파일 목록을 기록한다.
- README를 갱신한다.
- 사용자 동의 없이 기존 실제 데이터를 삭제하지 않는다.

### 개발 순서

처음부터 전체 안드로이드 앱을 만들려고 하지 않는다.

우선 다음 최소 기능을 정상적으로 작동시킨다.

**가상 상담 음성 → 한국어 STT → Ollama 분석 → 상담기록 JSON → 엑셀 자동입력**

이 흐름이 성공한 다음 사례관리 누적기록과 모바일 기능을 추가한다.

### 사용자 안내 방식

사용자는 Python과 PowerShell 개발 경험이 많지 않다.

따라서 다음 지침을 따른다.

- 한 번에 수행할 작업을 작게 나눈다.
- Windows PowerShell용 명령어를 정확하게 제시한다.
- 한 줄씩 복사·실행하도록 안내한다.
- 현재 경로를 먼저 확인한다.
- 정상 실행 시 예상되는 결과를 알려준다.
- 오류가 발생하면 원인을 확인한 뒤 수정한다.
- 같은 설치나 다운로드를 불필요하게 반복하지 않는다.
- C드라이브가 아닌 D드라이브를 기본 개발 경로로 사용한다.
- 가능한 작업은 Claude Code가 직접 수행하되, 파일 삭제나 중요한 변경은 설명하고 확인받는다.

---

## 14. 현재 개발 상태 요약

| 작업 | 상태 |
|---|---|
| CARE FLOW 서비스 기획 | 완료 |
| GitHub 저장소 생성 | 완료 |
| Codex Phase 1 코드 작성 | 완료 |
| 통합사례관리 Excel v5 설계 | 완료 |
| 중복 문항 분석 | 완료 |
| Python 3.11 설치 | 완료 |
| D드라이브 Python 가상환경 구성 | 완료 |
| faster-whisper 설치 | 사용자 확인 완료 |
| watchdog 설치 | 사용자 확인 완료 |
| Ollama 설치 | 완료 |
| qwen2.5:3b 모델 다운로드 | 완료 보고, 실행 재확인 필요 |
| CARE FLOW 코드 D드라이브 복사 | 완료 |
| start.ps1 D드라이브 Python 경로 수정 | 완료 |
| huggingface-hub 설치 | 최종 확인 필요 |
| Whisper Small 모델 다운로드 | 미완료 또는 미확인 |
| CARE FLOW 전체 음성분석 실행 | 미검증 |
| Excel 자동입력 코드 | 구현 여부 확인 필요 |
| SQLite 누적 기록관리 | 미구현 또는 미확인 |
| Android 모바일 앱 | 미구현 |

---

## 15. Claude Code에 대한 최종 요청

당신은 이제 CARE FLOW 프로젝트의 개발을 이어받는 AI 개발 파트너입니다.

**첫 번째 목표는 기존 환경을 복구하거나 재설치하는 것이 아니라, 현재 D드라이브 개발환경을 확인하고 실행 가능한 상태로 만드는 것입니다.**

다음 순서로 시작해 주세요.

1. `D:\CARE_FLOW_DEV`의 프로젝트 구조와 현재 코드를 읽어 주세요.
2. `D:\CARE_FLOW_ENV\.venv` Python 환경의 필수 패키지를 확인해 주세요.
3. `huggingface-hub`가 설치되었는지 확인해 주세요.
4. Whisper Small 모델을 D드라이브에 준비해 주세요.
5. Ollama와 qwen2.5:3b 모델이 정상 작동하는지 확인해 주세요.
6. `start.ps1`에서 D드라이브 Python과 모델 경로를 사용하도록 검증·수정해 주세요.
7. 가상 한국어 상담 음성으로 STT와 LLM 통합 테스트를 수행해 주세요.
8. 최신 Excel v5의 실제 구조를 확인하고 자동입력 개발 상태를 파악해 주세요.
9. 현재 구현된 기능, 오류, 필요한 수정, 다음 개발 작업을 정리해 주세요.

우선 개발환경 진단과 첫 번째 음성분석 테스트에 집중해 주세요.

**실제 개인정보는 사용하지 않고, 기존 코드를 보존하며, 모든 주요 개발파일을 D드라이브에 저장해 주세요.**

각 단계가 완료되면 결과를 한국어로 쉽게 설명하고 다음 작업으로 진행해 주세요.
