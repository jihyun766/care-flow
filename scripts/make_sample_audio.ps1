param(
    [string]$DataRoot = 'D:\CARE_FLOW_TEST',
    [string]$CaseId = 'CASE_001',
    [ValidateSet(1, 2)][int]$Visit = 1
)
# 가상 상담 음성(WAV)을 윈도우 기본 한국어 음성(Heami)으로 만듭니다.
# 실제 인물·상담 내용이 아닌 시연용 가상 대본입니다.
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Speech

$scripts = @{
    1 = @(
        '오늘은 김복순 어르신 댁에 가정방문을 했습니다.',
        '어르신께서는 요즘 화장실 갈 때마다 넘어질까 봐 무섭다고 말씀하셨습니다.',
        '화장실에 안전손잡이가 설치되어 있지 않은 것을 확인했습니다.',
        '바닥에 물기가 있어 미끄러운 상태였습니다.',
        '어르신께서는 무릎이 아파서 오래 서 있기 힘들다고 하셨습니다.',
        '혼자 식사를 챙기기 어렵고 하루에 한 끼 정도만 드신다고 하셨습니다.',
        '자녀는 지방에 살고 있어 한 달에 한 번 정도 연락한다고 하셨습니다.',
        '낙상 예방을 위해 안전손잡이 설치 지원을 안내했습니다.',
        '다음 방문 때 안전손잡이 설치 여부와 식사 상황을 다시 확인하기로 했습니다.'
    )
    2 = @(
        '김복순 어르신 댁에 두 번째 가정방문을 했습니다.',
        '지난주에 화장실 안전손잡이 설치가 완료된 것을 확인했습니다.',
        '어르신께서는 손잡이가 생겨서 조금 낫지만 여전히 화장실 가는 것이 불안하다고 말씀하셨습니다.',
        '걸을 때 벽을 짚고 천천히 이동하시는 모습을 관찰했습니다.',
        '도시락 배달 서비스를 신청하고 싶다고 하셨습니다.',
        '이동능력에 대한 추가 평가가 필요하다고 판단해 보건소 방문간호 연계를 안내했습니다.',
        '다음 방문 때 도시락 배달 신청 결과를 확인하기로 했습니다.'
    )
}

$folder = Join-Path $DataRoot "Incoming\$CaseId"
New-Item -ItemType Directory -Force $folder | Out-Null
$name = "visit$Visit.wav"
$part = Join-Path $folder "$name.part"

$speaker = New-Object System.Speech.Synthesis.SpeechSynthesizer
$speaker.SelectVoice('Microsoft Heami Desktop')
$speaker.Rate = -1
$speaker.SetOutputToWaveFile($part)
foreach ($line in $scripts[$Visit]) {
    $speaker.Speak($line)
    $speaker.Speak(' ')
}
$speaker.Dispose()

# 녹음이 끝난 뒤에 최종 이름으로 바꿔야 프로그램이 처리합니다.
Rename-Item $part $name -Force
Write-Host "가상 상담 음성 생성 완료: $(Join-Path $folder $name)"
