# CARE FLOW (케어플로)

> **모바일 환경의 사회복지 통합사례관리 AI 에이전트 서비스**  
> 스마트폰 녹음 앱(PWA)에서 상담 음성을 녹음하면, **로컬 AI 에이전트**가 한국어 음성인식(STT)·문맥 교정·보고서 음슴체 초안 작성·욕구 11개 영역 분류·복지로 자원 추천·표준 엑셀 자동 입력까지 수행하고, 웹 관리 화면에서 사례관리자와 관리자가 검토·승인하는 종단간(End-to-End) 서비스입니다.

---

## 바로가기 (Live Demo)

| 구분 | 주소 | 설명 |
|---|---|---|
| **모바일 상담 녹음 앱 (PWA)** | https://careflow-f8c4f.web.app/ | 스마트폰 홈 화면에 앱으로 설치해 바로 녹음·전송 |
| **사례관리자·관리자 관리 웹** | https://careflow-f8c4f.firebaseapp.com/admin/ | Google 로그인 후 AI 초안 검토·수정·복지로 연계·승인 *(짧은 주소: https://careflow-f8c4f.web.app/admin )* |

> **개인정보 보호 안내**: 본 저장소와 데모 환경에는 실제 대상자 개인정보가 없으며, 역할극(가상 상담) 음성만 사용합니다. 과제 평가 편의를 위해 관리 웹은 **로그인 없이 전체 가상 사례 조회·수정·저장·승인·새 초안 불러오기 및 사례관리자·관리자 화면 전환을 모두 체험**할 수 있으며, 사용자 관리(계정 목록)와 원본 시트 접근은 관리자 Google 로그인 후에만 가능합니다.

---

## 1. 기획 배경 및 해결 과제

사회복지 통합돌봄·사례관리 현장에서는 방문·유선 상담 이후 **상담일지 작성, 욕구 영역 분류, 개입계획(목표기한·자원 연계) 수립, 표준 양식(엑셀) 입력**에 많은 행정 시간이 소요됩니다. 반면 상담 음성에는 민감한 개인정보가 포함되어 있어 일반 클라우드 LLM에 그대로 전송하기 어렵습니다.

**CARE FLOW**는 다음 3가지 원칙으로 이 문제를 해결합니다.

1. **모바일 우선(Mobile-First) 현장 입력**: 비개발자 사회복지사가 스마트폰 앱에서 대상자 번호만 고르고 버튼 한 번으로 녹음·전송
2. **로컬 AI 에이전트 처리(Privacy-by-Design)**: 음성인식(`faster-whisper`)과 한국어 LLM(`Ollama exaone3.5:7.8b`)을 `127.0.0.1` 로컬 PC에서만 실행하여 상담 내용을 외부 AI 서버로 보내지 않음
3. **근거 기반·사람 최종 승인(Human-in-the-Loop)**: 모든 초안 문장에 원문 구간 ID(`S1`~`Sn`)를 연결해 환각(지어낸 내용)을 자동 차단하고, 사례관리자 검토와 관리자 승인을 거쳐 확정

---

## 2. 전체 시스템 구조

```mermaid
flowchart LR
    A["📱 모바일 녹음 앱 (PWA)<br/>careflow-f8c4f.web.app"] -->|음성 업로드| B["☁️ Google Drive<br/>CARE_FLOW/Incoming"]
    B -->|자동 동기화| C["💻 로컬 AI 에이전트 (PC)<br/>faster-whisper + Ollama exaone3.5:7.8b"]
    C -->|근거 검증 · 음슴체 · 복지로 매칭| D["📊 표준 엑셀 v5 사본<br/>6개 시트 자동 누적"]
    C -->|draft.json · hints.json| E["🗄️ Apps Script API + Sheets DB<br/>CARE_FLOW_DB (역할·버전 검증)"]
    E <-->|Firebase Auth 토큰 인증| F["🖥️ 사례관리·관리자 웹<br/>검토 · 욕구 11영역 · 복지로 추천 · 승인"]
```

---

## 3. 핵심 기능

### ① 설치형 모바일 녹음 앱 (PWA)
- `manifest.webmanifest`, 서비스 워커(`sw.js`), 앱 아이콘 3종을 적용해 안드로이드·아이폰 홈 화면에 일반 앱처럼 설치 가능
- 대상자 ID 자동 채번(`CASE_001`, `CASE_002`…), 마지막 대상자 기억, **준비 → 녹음 중 → 전송 확인(대상자 번호 재확인) → 완료** 4단계 UX
- 카카오톡 인앱 브라우저 접속 시 크롬 자동 전환 안내 및 업로드 실패 시 휴대폰 로컬 저장 백업 지원

### ② 로컬 AI 상담 기록·제안 에이전트
- **음성인식(STT)**: `faster-whisper-small` 로컬 CPU(`int8`) 실행, 타임스탬프·구간 ID(`S1`, `S2`…) 부여
- **초안 생성 + 근거 검증**: 로컬 Ollama(`exaone3.5:7.8b`, `OLLAMA_NO_CLOUD=1`, `127.0.0.1:11434`)로 12개 필수 항목 분류 후, 원문 구간과 글자 겹침을 검증(`grounded`)하여 근거 없는 문장은 자동 차단
- **AI 제안 (`Tab` 넣기)**: `관찰사항`, `위험징후`, `제공서비스`, `후속조치`, `개입계획`을 회색 가이드로 제시하고, 사례관리자가 `Tab` 키(모바일은 버튼)로 선택 반영할 때만 저장

### ③ 기록 작성 원칙 · 문맥 STT 교정 · 보고서 음슴체 통일
- [docs/기록_작성원칙.md](docs/기록_작성원칙.md)에 정의된 8개 항목별 작성 원칙과 목표기한 기준을 관리 화면 상단에서 바로 열람 가능
- **원문 보존과 초안 교정 분리**: 원문 시트(`10_원문근거_기록`)는 받아쓰기 원형을 100% 보존하고, 상담기록 초안에는 노인 상담 도메인 오인식 보정(`repair_stt_context`) 적용
- **개조식 음슴체 통일**: `care_flow/style.py`와 `admin/Code.gs`에서 구어체(`~습니다`, `~잖아요`, `~거든요`)와 명사 끝맺음을 보고서체(`-임.`, `-함.`, `-됨.`, `-있음.`, `-필요함.`)로 자동 변환

### ④ 욕구 11개 영역 자동 분류 · 목표기한 타임라인
- 통합사례관리 공공위기도 공식 10개 영역(`안전`, `건강`, `일상생활유지`, `가족관계`, `사회적 관계`, `경제`, `교육`, `고용`, `생활환경`, `법률 및 권익보장`) + `보호자` 총 **11개 영역**을 키워드 기반 자동 체크 및 엑셀형 복수 선택 드롭다운으로 제공
- 욕구별 우선순위(`상`/`중`/`하`), 목표기한(`즉시(3일 이내)`, `1주 이내`, `2주 이내`, `1개월 이내`, `3개월 이내`, `지속 관리`), 구체적 욕구·개입계획을 카드 형태로 편집

### ⑤ 복지로(`bokjiro.go.kr`) 연계 자원 추천
- 노인·통합돌봄 공식 복지서비스 **22종 로컬 DB**(`care_flow/bokjiro_resources.json`)를 내장하여 상담 내용을 외부로 전송하지 않고도 현재 사례에 맞는 복지 자원을 자동 추천
- 관리 화면에서 **`+ 제공 서비스 넣기`**, **`+ 개입계획 추가`**, **`복지로 ↗`** 원클릭 연계 지원
- 공공데이터포털 복지로 OpenAPI 키가 있을 때 최신 목록을 갱신할 수 있는 CLI 동기화 모듈(`care_flow/bokjiro.py --sync --key <KEY>`) 포함

### ⑥ 표준 엑셀 v5 자동 입력
- [care_flow/excel_writer.py](care_flow/excel_writer.py)가 원본 템플릿의 시트·수식 보존을 자동 검증한 뒤, 사본(`CARE_FLOW_v5_자동입력.xlsx`)의 6개 시트(`대상자관리`, `상담기록`, `욕구사정`, `09_개입후속관리`, `10_원문근거_기록`, `18_공통상담근거_대장`)에 중복 없이 누적 입력
- 엑셀 파일이 열려 있어 잠겨 있는 경우 초안을 먼저 저장하고 30초 간격으로 자동 재시도

### ⑦ 다중 사례관리자 · 관리자 권한 분리 (RBAC)
- **Firebase Auth Google 로그인** 후 매 요청마다 Apps Script 백엔드(`admin/Code.gs`)가 Identity Toolkit으로 ID 토큰과 `CARE_FLOW_DB` `사용자` 탭 권한을 검증
- **`사례관리자`**: 본인 배정 사례 조회·수정·임시저장(`검토중`), 승인 완료 기록 재수정 차단
- **`관리자`**: 전체 사례 조회·담당자 필터/배정·`사용자 관리` 모달·최종 `승인`·DB 시트 열기. 로그인 시 사례관리자 화면으로 시작하며 상단 **`관리자 전환` / `사례관리자 전환`** 버튼으로 1클릭 전환 가능
- 저장 시 `수정일시(expectedMod)` 비교로 동시 수정 충돌 방지

---

## 4. 폴더 및 코드 구조

```text
01_케어플로/
├── care_flow/                         # 로컬 AI 에이전트 파이프라인 (Python)
│   ├── main.py                        # 폴더 감시, faster-whisper STT, Ollama 초안·제안 생성, 근거 검증
│   ├── style.py                       # 문맥 STT 오인식 보정 & 보고서 음슴체(-임./-함./-됨./-있음.) 통일
│   ├── excel_writer.py                # 통합사례관리 엑셀 v5 사본 자동 입력 & 수식 보존 검증
│   ├── bokjiro.py                     # 복지로 로컬 자원 매칭 & 공공데이터포털 OpenAPI 동기화 CLI
│   └── bokjiro_resources.json         # 노인·통합돌봄 복지로 공식 서비스 22종 로컬 DB
├── phone_recorder/                    # Firebase Hosting 배포 프론트엔드 (모바일 PWA + 관리 웹)
│   ├── index.html                     # 모바일 상담 녹음 PWA 화면
│   ├── manifest.webmanifest           # PWA 앱 설치 매니페스트 (display: standalone)
│   ├── sw.js                          # PWA 서비스 워커
│   ├── icons/                         # 앱 설치 아이콘 (192px, 512px, maskable)
│   ├── Code.gs                        # 모바일 녹음 파일 Google Drive 업로드 엔드포인트
│   ├── firebase.json                  # Firebase Hosting 설정 및 캐시 헤더
│   └── admin/
│       ├── index.html                 # 사례관리자·관리자 관리 웹앱 (Firebase Auth + RBAC + 복지로 추천)
│       └── bokjiro.json               # 관리 웹용 복지로 로컬 자원 DB
├── admin/                             # 관리 웹 백엔드 API (Google Apps Script)
│   ├── Code.gs                        # doPost API, Firebase 토큰/권한 검증, Sheets DB·Drive 동기화
│   └── appsscript.json                # Apps Script 매니페스트 (UrlFetchApp·Drive·Sheets)
├── scripts/
│   ├── check_windows.ps1              # Windows CPU/RAM/GPU/디스크 환경 점검
│   ├── start.ps1                      # Ollama 자동 기동 및 로컬 AI 파이프라인 원클릭 실행
│   └── make_sample_audio.ps1          # 가상 역할극 테스트 음성 생성 스크립트
├── tests/
│   └── test_pipeline.py               # 파이프라인 단위 테스트 8종 (사례 격리·중복 방지·근거 검증·음슴체·복지로)
├── docs/
│   ├── 시스템_명세서.md                 # 최종 시스템 명세서 (아키텍처·기능·데이터·API·보안·테스트)
│   ├── 기록_작성원칙.md                 # 상담기록 항목별 작성 원칙 · 개입계획 기준 · 복지로 연계 원칙
│   └── 진행상황.md                      # 단계별 개발·검증 기록
├── CARE_FLOW_통합사례관리_중복성검토_단일근거입력_v5 (1).xlsx  # 빈 표준 엑셀 템플릿 (개인정보 없음)
├── requirements.txt                   # Python 의존성
└── README.md                          # 서비스 소개 및 실행 가이드
```

---

## 5. 기술 스택

| 영역 | 사용 기술 |
|---|---|
| **모바일 프론트엔드** | HTML5 / CSS3 / Vanilla JS, MediaRecorder API, PWA (`manifest.webmanifest`, Service Worker), Firebase Hosting |
| **로컬 음성인식 (STT)** | Python 3.11, `faster-whisper` (`Systran/faster-whisper-small`, CPU `int8`) |
| **로컬 AI 에이전트 (LLM)** | Ollama (`exaone3.5:7.8b`, `127.0.0.1:11434`, `OLLAMA_NO_CLOUD=1`) |
| **문서 자동화** | `openpyxl` (표준 엑셀 v5 서식·계산식 보존 누적 입력) |
| **관리 웹 · 인증 · DB** | Firebase Hosting, Firebase Auth (Google 로그인), Google Apps Script (`doPost` API), Google Sheets (`CARE_FLOW_DB`) |
| **복지 자원 연계** | 복지로 로컬 JSON DB (22종) + 공공데이터포털 복지로 OpenAPI 선택 동기화 |

---

## 6. 설치 및 실행 방법 (Windows 로컬 환경)

### 1) 사전 준비
1. **Python 3.11 (64-bit)** 설치
2. **Ollama for Windows** 설치 후 한국어 모델 다운로드:
   ```powershell
   ollama pull exaone3.5:7.8b
   ```
3. Python 가상환경 생성 및 패키지 설치:
   ```powershell
   py -3.11 -m venv "$env:APPDATA\CARE_FLOW_ENV\.venv"
   & "$env:APPDATA\CARE_FLOW_ENV\.venv\Scripts\python.exe" -m pip install -r requirements.txt
   ```
4. 로컬 Whisper 모델 다운로드 (실행 중 외부 다운로드 없음):
   ```powershell
   $env:HF_HUB_DISABLE_TELEMETRY = '1'
   & "$env:APPDATA\CARE_FLOW_ENV\.venv\Scripts\python.exe" -c "from huggingface_hub import snapshot_download; snapshot_download('Systran/faster-whisper-small', local_dir=r'D:\CARE_FLOW_MODELS\whisper-small')"
   ```

### 2) 로컬 AI 파이프라인 실행
```powershell
powershell -ExecutionPolicy Bypass -File .\scripts\start.ps1
```
- `start.ps1`이 자동으로 Windows 사양 점검 → Ollama 로컬 서버(`127.0.0.1:11434`, `OLLAMA_NO_CLOUD=1`) 시작 → 미입력 초안 엑셀 반영 → `G:\내 드라이브\CARE_FLOW\Incoming` 폴더 감시를 시작합니다.
- 다른 경로를 쓰려면 `-Root`, `-SttModel`, `-LlmModel` 옵션을 지정할 수 있습니다.

### 3) 단위 테스트 실행
```powershell
& "$env:APPDATA\CARE_FLOW_ENV\.venv\Scripts\python.exe" -m unittest tests.test_pipeline -v
```

### 4) 웹·백엔드 배포 (개발자용)
```powershell
# 프론트엔드 (모바일 PWA + 관리 웹)
cd phone_recorder
firebase deploy --only hosting

# 관리 웹 백엔드 API (Google Apps Script)
cd ..\admin
clasp push --force
```

---

## 7. 테스트 및 검증 결과

- **자동화 단위 테스트 8/8 통과** (`tests/test_pipeline.py`):
  - 사례 격리·중복 방지·초안 생성 (`test_case_isolation_dedup_and_draft`)
  - 근거 없는 문장 자동 차단 (`test_unsupported_fact_dropped_others_kept`)
  - 원격/클라우드 모델 차단 (`test_remote_model_rejected_before_transcript_request`)
  - 실패 시 원문 보존·민감정보 비노출 (`test_failure_keeps_transcript_without_sensitive_error`)
  - 엑셀 잠금 시 초안 보존 및 자동 재시도 (`test_excel_failure_keeps_draft_and_retries`)
  - AI 제안 실패 시 초안 보존 (`test_hint_failure_keeps_draft`)
  - 보고서 음슴체 통일·대괄호 기한 보존·짧은 문장 근거검사 (`test_eumseum_unification_and_suggest_cleanup`)
  - 문맥 STT 교정 및 복지로 자원 매칭 (`test_stt_context_repair_and_bokjiro_matching`)
- **종단간(End-to-End) 실전 검증 완료**:
  - 스마트폰에 설치한 케어플로 앱에서 신규 가상 사례(`CASE_006`) 녹음 → Google Drive 동기화 → PC STT(14문장) + `exaone3.5:7.8b` 초안/제안 생성 → 엑셀 v5 사본 6개 시트 자동 입력 → 관리 웹(`CASE_006_C001`) `AI 초안` 반영·11개 영역 자동 분류·목표기한 자동 설정·복지로 6건 추천까지 오류 0건 확인

---

## 8. 개인정보 보호 및 향후 확장 계획

- **로컬 AI 고정**: `care_flow/main.py`는 `127.0.0.1` 외 원격 LLM 요청과 HTTP 프록시를 차단합니다.
- **Git 유출 방지**: `.gitignore`에서 모든 음성 파일(`*.wav`, `*.m4a`, `*.webm` 등), 전사문·초안(`transcript.json`, `draft.json`, `hints.json`), 자동입력 엑셀 사본(`*자동입력*.xlsx`), 데이터 폴더(`Data/`, `Incoming/`, `Excel/`)를 차단합니다.
- **향후 실운영 확장**: 현재 데모 단계의 Google Drive 전송을 사내 LAN 전용 **Syncthing**(외부 중계 서버 비활성화)으로 전환하고, 디스크 암호화(BitLocker)·보존 기한·동의 절차를 적용할 수 있도록 구조를 분리해 두었습니다.
