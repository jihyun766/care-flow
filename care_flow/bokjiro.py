"""복지로(bokjiro.go.kr) 공개 복지자원 로컬 매칭 및 공공데이터포털 OpenAPI 동기화 모듈.

원칙: 상담 내용(개인정보)은 절대 외부 API로 보내지 않는다.
오직 공개된 복지제도 카탈로그만 로컬 JSON(bokjiro_resources.json)에 보관하고 로컬에서 매칭한다.
"""
import argparse
import json
import urllib.parse
import urllib.request
import xml.etree.ElementTree as ET
from pathlib import Path

CATALOG_PATH = Path(__file__).resolve().parent / 'bokjiro_resources.json'


def load_resources(path=None):
    target = Path(path) if path else CATALOG_PATH
    if not target.is_file():
        return []
    return json.loads(target.read_text(encoding='utf-8'))


def match_resources(text, areas=None, limit=4, path=None):
    """상담 문장·11개 욕구 영역과 키워드로 로컬 복지로 자원 DB에서 관련 복지제도를 추천한다."""
    resources = load_resources(path)
    haystack = str(text or '')
    area_set = {a.strip() for a in (areas or []) if a and a.strip()}
    scored = []
    for item in resources:
        score = 0
        matched_areas = [a for a in item.get('areas', []) if a in area_set]
        score += len(matched_areas) * 3
        for kw in item.get('keywords', []):
            if kw and kw in haystack:
                score += 2
        if score > 0:
            scored.append((score, item))
    scored.sort(key=lambda pair: (-pair[0], pair[1]['id']))
    return [item for _, item in scored[:limit]]


def sync_from_data_go_kr(service_key, num_rows=50, output_path=None):
    """공공데이터포털(한국사회보장정보원 중앙부처 복지서비스 목록)에서 공개 제도를 내려받아 로컬 카탈로그를 갱신한다."""
    params = urllib.parse.urlencode({
        'serviceKey': service_key,
        'callTp': 'L',
        'pageNo': 1,
        'numOfRows': num_rows,
        'srchKeyCode': '003',
        'lifeArray': '006',  # 노년
    })
    url = 'https://apis.data.go.kr/B554287/NationalWelfareInformationsV001/NationalWelfarelistV001?' + params
    with urllib.request.urlopen(url, timeout=30) as resp:
        xml_text = resp.read().decode('utf-8', errors='replace')
    root = ET.fromstring(xml_text)
    existing = {r['name']: r for r in load_resources(output_path)}
    added = 0
    for idx, node in enumerate(root.findall('.//servList'), 1):
        name = (node.findtext('servNm') or '').strip()
        summary = (node.findtext('servDgst') or '').strip()
        detail_url = (node.findtext('servDtlLink') or '').strip() or 'https://www.bokjiro.go.kr/ssis-tbu/twataa/wlfareInfo/moveTWAT52005M.do'
        if not name or name in existing:
            continue
        existing[name] = {
            'id': f'API{idx:02d}',
            'name': name,
            'areas': ['일상생활유지'],
            'keywords': [w for w in name.split() if len(w) >= 2],
            'summary': summary[:120],
            'target': '복지로 상세 안내 참고',
            'how': '읍·면·동 행정복지센터 또는 복지로 온라인 신청',
            'timeline': '2주 이내',
            'url': detail_url,
        }
        added += 1
    out = Path(output_path) if output_path else CATALOG_PATH
    out.write_text(json.dumps(list(existing.values()), ensure_ascii=False, indent=2), encoding='utf-8')
    return added


def main():
    parser = argparse.ArgumentParser(description='복지로 로컬 자원 매칭/동기화 도구')
    parser.add_argument('--sync', action='store_true', help='공공데이터포털 복지로 OpenAPI에서 노년층 복지서비스 동기화')
    parser.add_argument('--key', help='공공데이터포털 일반 인증키(Decoding)')
    args = parser.parse_args()
    if args.sync:
        if not args.key:
            parser.error('--key 인증키가 필요합니다.')
        count = sync_from_data_go_kr(args.key)
        print(f'복지로 자원 {count}건 추가 완료: {CATALOG_PATH}')
    else:
        print(f'로컬 복지로 자원 {len(load_resources())}건 로드됨: {CATALOG_PATH}')


if __name__ == '__main__':
    main()
