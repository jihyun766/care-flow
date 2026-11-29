"""CARE FLOW 상담기록 초안(draft.json)을 엑셀 v5 양식 '사본'에 행으로 추가한다.

원칙
- 원본 양식은 읽기만 하고, 처음 한 번 사본을 만든 뒤 사본에만 쓴다.
- 기존 행은 고치지 않고 새 행만 추가한다(대상자관리의 총상담횟수·최종수정일만 갱신).
- 점수·판정 시트(02, 03, 05, 06, 07)와 계산식은 건드리지 않는다. 점수는 사람이 입력한다.
- 20문항/34문항 연결은 '15_20대34_중복매핑' 시트의 표를 그대로 따르며, 'AI 제안'으로만 표시한다.
"""
import argparse
import json
import os
import shutil
from datetime import date
from pathlib import Path

from openpyxl import load_workbook
from openpyxl.styles import Alignment

from .style import to_eumseum

UNKNOWN = '확인 필요'
WRITTEN_SHEETS = ['대상자관리', '상담기록', '욕구사정', '09_개입후속관리',
                  '10_원문근거_기록', '18_공통상담근거_대장']

# 원문 단어 → 문제·위험 20문항 번호. 34문항 ID는 15번 시트에서 찾는다.
# 단순 단어 일치에 의한 '후보 제안'이며, 판단은 사회복지사가 한다.
TOPIC_KEYWORDS = {
    '16': ['화장실', '손잡이', '미끄', '물기', '계단', '문턱', '난방', '곰팡이', '주거', '낙상', '넘어'],
    '17': ['이동', '걷', '외출', '거동', '벽을 짚'],
    '19': ['아프', '아파', '통증', '무릎', '허리', '병원', '복약', '혈압', '당뇨', '질병', '방문간호'],
    '05': ['식사', '끼', '반찬', '밥', '도시락', '청소', '빨래', '목욕'],
    '01': ['자녀', '아들', '딸', '배우자', '가족'],
    '07': ['이웃', '친척', '친구', '외롭', '외로'],
    '09': ['생활비', '월세', '공과금', '끼니를 거'],
    '10': ['빚', '대출', '부채'],
    '20': ['우울', '잠을 못', '죽고 싶', '정신건강'],
}


class ExcelLockedError(RuntimeError):
    pass


def default_template():
    found = sorted(Path(__file__).resolve().parent.parent.glob('CARE_FLOW_*v5*.xlsx'))
    return found[0] if found else None


def first_empty_row(ws):
    row = 2
    while ws.cell(row, 1).value not in (None, ''):
        row += 1
    return row


def append(ws, values):
    """values: {열 문자: 값}. 첫 번째 빈 행에 쓴다(서식이 미리 있는 빈 행 포함)."""
    row = first_empty_row(ws)
    for col, value in values.items():
        cell = ws[f'{col}{row}']
        cell.value = value
        if isinstance(value, str) and '\n' in value:
            cell.alignment = Alignment(wrap_text=True, vertical='top')
    return row


def column_values(ws, col):
    return [ws[f'{col}{r}'].value for r in range(2, ws.max_row + 1)]


def load_mapping(wb):
    """15번 시트: 20문항 번호 → (항목명, 34문항 ID 목록)."""
    mapping = {}
    ws = wb['15_20대34_중복매핑']
    for r in range(2, ws.max_row + 1):
        number = ws[f'A{r}'].value
        if not number:
            continue
        ids = [ws[f'C{r}'].value or '']
        ids += [x.strip() for x in str(ws[f'D{r}'].value or '').split(',')]
        mapping[str(number).zfill(2)] = (ws[f'B{r}'].value, [x for x in ids if x])
    return mapping


def topics_for(text, mapping):
    numbers = [n for n, words in TOPIC_KEYWORDS.items()
               if n in mapping and any(w in text for w in words)]
    return sorted(numbers)


def bullet(items, evidence_ids, kind=''):
    lines = [f"• {to_eumseum(i['text'], kind)} [{evidence_ids[i['segment_id']]}]"
             for i in items if i.get('segment_id')]
    return '\n'.join(lines) if lines else UNKNOWN


def export_draft(record_dir, workbook_path, template=None):
    """한 상담 결과 폴더(draft.json, transcript.json)를 엑셀 사본에 추가한다.

    반환: 새로 만든 상담ID, 이미 입력된 녹음이면 None.
    """
    record_dir, workbook_path = Path(record_dir), Path(workbook_path)
    draft = json.loads((record_dir / 'draft.json').read_text(encoding='utf-8'))
    segments = json.loads((record_dir / 'transcript.json').read_text(encoding='utf-8'))['segments']
    case_id, digest = draft['사례 ID'], draft['source_sha256']
    audio_id = 'A-' + digest[:12]

    if not workbook_path.exists():
        template = Path(template or default_template() or '')
        if not template.is_file():
            raise FileNotFoundError('엑셀 v5 원본 양식을 찾을 수 없습니다.')
        workbook_path.parent.mkdir(parents=True, exist_ok=True)
        shutil.copyfile(template, workbook_path)

    wb = load_workbook(workbook_path)
    consult = wb['상담기록']
    if audio_id in column_values(consult, 'O'):
        return None  # 같은 녹음은 다시 입력하지 않는다.

    mapping = load_mapping(wb)
    today = date.today().isoformat()
    previous_count = sum(1 for v in column_values(consult, 'B') if v == case_id)
    consult_id = f'{case_id}_C{previous_count + 1:03d}'
    evidence_ids = {s['id']: f"{consult_id}_{s['id']}" for s in segments}
    transcript_ref = f"Data/{case_id}/{digest}/transcript.json"

    cited_as = {}
    for field, items in draft.items():
        if isinstance(items, list):
            for item in items:
                if isinstance(item, dict) and item.get('segment_id'):
                    cited_as.setdefault(item['segment_id'], []).append(field)

    def source_type(segment_id):
        fields = cited_as.get(segment_id, [])
        if '대상자 진술' in fields and '사회복지사 관찰' not in fields:
            return '대상자 진술(간접)'
        if '사회복지사 관찰' in fields and '대상자 진술' not in fields:
            return '사회복지사 관찰'
        return '출처 미확인'

    # 1) 대상자관리: 없으면 새 행, 있으면 총상담횟수·최종수정일만 갱신
    people = wb['대상자관리']
    ids = column_values(people, 'A')
    if case_id in ids:
        r = ids.index(case_id) + 2
        people[f'N{r}'] = previous_count + 1
        people[f'Q{r}'] = today
    else:
        append(people, {'A': case_id, 'B': today, 'C': '(가명 입력 필요)', 'K': '초기',
                        'N': 1, 'P': '미확인', 'Q': today,
                        'J': 'CARE FLOW 자동 등록 — 담당자 확인 필요'})

    # 2) 상담기록: 상담 1건 = 1행
    changes = draft.get('이전 상담 대비 변화', [])
    append(consult, {
        'A': consult_id, 'B': case_id, 'C': draft.get('상담일시', UNKNOWN),
        'E': bullet(draft['주요 상담내용'], evidence_ids),
        'F': bullet(draft['대상자 진술'], evidence_ids),
        'G': bullet(draft['사회복지사 관찰'], evidence_ids),
        'H': UNKNOWN,
        'I': bullet(draft['개입내용'], evidence_ids),
        'J': bullet(draft['향후 계획'], evidence_ids),
        'L': '미확인',
        'O': audio_id, 'P': transcript_ref,
        'Q': ', '.join(evidence_ids[s] for s in sorted(cited_as, key=lambda x: int(x[1:]))),
        'R': bullet(changes, evidence_ids),
        'S': bullet(draft['추가 확인 필요사항'], evidence_ids),
        'U': 'AI 초안',
        'Y': 'AI 자동작성 초안. 받아쓰기 오류·분류를 담당자가 확인 후 승인. '
             + ('이전 대비 변화는 같은 사례의 직전 (미승인) 초안과 비교한 제안임.'
                if draft.get('이전 기록 참조') else '이전 기록 없음.'),
    })

    # 3) 10_원문근거_기록: 전사 문장 전부를 변형 없이 보존
    evidence_sheet = wb['10_원문근거_기록']
    for s in segments:
        fields = cited_as.get(s['id'], [])
        append(evidence_sheet, {
            'A': evidence_ids[s['id']], 'B': case_id, 'C': consult_id, 'D': transcript_ref,
            'E': audio_id, 'F': today, 'G': source_type(s['id']), 'H': s['text'],
            'I': f"{s['start']:.1f}~{s['end']:.1f}초" if 'start' in s else '',
            'J': ', '.join(fields) if fields else '(분류 안 됨)',
            'K': '받아쓰기 오류 가능 — 원음과 대조', 'L': '미확인', 'N': transcript_ref})

    # 4) 18_공통상담근거_대장: 20/34문항 후보가 있는 근거만
    common = wb['18_공통상담근거_대장']
    for s in segments:
        numbers = topics_for(s['text'], mapping)
        if not numbers:
            continue
        append(common, {
            'A': evidence_ids[s['id']], 'B': case_id, 'C': consult_id,
            'D': draft.get('상담일시', UNKNOWN), 'E': s['text'], 'F': source_type(s['id']),
            'G': ' / '.join(mapping[n][0] for n in numbers) + ' (AI 단어일치 제안)',
            'H': ', '.join(numbers),
            'I': ', '.join(dict.fromkeys(m for n in numbers for m in mapping[n][1])),
            'J': '관련 문항 적합성·점수는 담당자 확인', 'K': 'AI 초안', 'L': '미확인'})

    # 5) 욕구사정: 확인된 욕구 1건 = 1행
    needs = wb['욕구사정']
    change_ids = {i['segment_id'] for i in changes if i.get('segment_id')}
    for k, item in enumerate([i for i in draft['주요 욕구 및 문제'] if i.get('segment_id')], 1):
        sid = item['segment_id']
        numbers = topics_for(item['text'], mapping)
        append(needs, {
            'A': f'{consult_id}_N{k}', 'B': consult_id, 'C': case_id, 'D': UNKNOWN,
            'E': ' / '.join(mapping[n][0] for n in numbers) if numbers else UNKNOWN,
            'F': to_eumseum(item['text'], '주요 욕구 및 문제'), 'G': f"[{evidence_ids[sid]}] 원문 인용",
            'H': '이전 대비 변화 문장으로도 분류됨' if sid in change_ids else UNKNOWN,
            'J': UNKNOWN, 'K': '욕구영역·우선순위 담당자 확인', 'L': '미승인',
            'N': evidence_ids[sid], 'O': source_type(sid), 'T': '매핑대기',
            'U': 'AI 초안(욕구영역은 단어일치 제안)'})

    # 6) 09_개입후속관리: 향후 계획은 '제안'으로만, 진행상태 대기
    follow = wb['09_개입후속관리']
    for k, item in enumerate([i for i in draft['향후 계획'] if i.get('segment_id')], 1):
        numbers = topics_for(item['text'], mapping)
        append(follow, {
            'A': f'{consult_id}_I{k}', 'B': case_id, 'C': consult_id, 'D': today,
            'E': ' / '.join(mapping[n][0] for n in numbers) if numbers else UNKNOWN,
            'G': to_eumseum(item['text'], '향후 계획'), 'I': '추가확인', 'J': '대기',
            'N': evidence_ids[item['segment_id']], 'O': '예', 'P': '미승인'})

    temporary = workbook_path.with_name(workbook_path.stem + '.saving.xlsx')
    wb.save(temporary)
    try:
        os.replace(temporary, workbook_path)
    except PermissionError as error:
        temporary.unlink(missing_ok=True)
        raise ExcelLockedError('엑셀 파일이 열려 있습니다. 엑셀을 닫은 뒤 다시 실행하세요.') from error
    return consult_id


def verify_preserved(template, workbook_path):
    """자동입력 대상이 아닌 시트의 값·계산식·입력규칙이 원본과 같은지 확인한다."""
    original, copy = load_workbook(template), load_workbook(workbook_path)
    problems = []
    if original.sheetnames != copy.sheetnames:
        problems.append('시트 구성이 다릅니다.')
    for name in original.sheetnames:
        a, b = original[name], copy[name]
        if len(a.data_validations.dataValidation) != len(b.data_validations.dataValidation):
            problems.append(f'{name}: 입력규칙 개수 변경')
        if name in WRITTEN_SHEETS:
            continue
        for row in a.iter_rows():
            for cell in row:
                if b[cell.coordinate].value != cell.value:
                    problems.append(f'{name}!{cell.coordinate} 변경')
                    break
    return problems


def main():
    parser = argparse.ArgumentParser(description='상담 초안을 엑셀 v5 사본에 입력합니다.')
    parser.add_argument('--root', default=r'D:\CARE_FLOW_TEST')
    parser.add_argument('--excel', help='입력할 엑셀 사본 경로 (기본: <root>\\Excel\\CARE_FLOW_v5_자동입력.xlsx)')
    parser.add_argument('--template', help='엑셀 v5 원본 양식 경로')
    args = parser.parse_args()
    root = Path(args.root)
    excel = Path(args.excel or root / 'Excel' / 'CARE_FLOW_v5_자동입력.xlsx')
    drafts = sorted(root.glob('Data/CASE_*/*/draft.json'), key=lambda p: p.stat().st_mtime)
    for draft in drafts:
        consult_id = export_draft(draft.parent, excel, args.template)
        print(f'엑셀 입력: {consult_id}' if consult_id else '이미 입력됨 - 건너뜀', flush=True)
    template = args.template or default_template()
    problems = verify_preserved(template, excel) if excel.exists() and template else []
    print('원본 시트·계산식 보존 확인: ' + ('정상' if not problems else '; '.join(problems[:10])))
    print(f'엑셀 파일: {excel}')


if __name__ == '__main__':
    main()
