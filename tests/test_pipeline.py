import json
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch
import io
from care_flow.bokjiro import match_resources
from care_flow.main import Processor, FIELDS, validate_draft, generate, suggest, to_eumseum
from care_flow.style import repair_stt_context

class PipelineTest(unittest.TestCase):
    def test_case_isolation_dedup_and_draft(self):
        with tempfile.TemporaryDirectory() as folder:
            root = Path(folder)
            segments = [{'id': 'S1', 'text': '가상 대상자는 식사 준비가 어렵다고 말했다.'}]
            facts = {key: [] for key in FIELDS}
            facts['대상자 진술'] = [{'text': '식사 준비가 어렵다고', 'segment_id': 'S1'}]
            hints = {'관찰사항': ['식사 준비 어려움 호소함'], '개입계획': []}
            processor = Processor(root, '', 'fake-local', lambda _: segments, lambda *_: facts, lambda *_: hints)
            for case in ('CASE_001', 'CASE_002'):
                audio = root / 'Incoming' / case / 'synthetic.wav'
                audio.parent.mkdir(parents=True)
                audio.write_bytes(b'synthetic-test-fixture')
                processor.process(audio)
                processor.process(audio)
                records = list((root / 'Data' / case).glob('*/draft.json'))
                self.assertEqual(len(records), 1)
                record = json.loads(records[0].read_text(encoding='utf-8'))
                self.assertEqual(record['사례 ID'], case)
                self.assertEqual(record['사회복지사 검토 및 승인 상태'], 'DRAFT')
                self.assertEqual(record['사회복지사 관찰'][0]['text'], '확인 필요')
                self.assertEqual(record['AI 제안'], hints)

    def test_hint_failure_keeps_draft(self):
        with tempfile.TemporaryDirectory() as folder:
            root = Path(folder)
            def broken(*_):
                raise RuntimeError('model down')
            facts = {key: [] for key in FIELDS}
            processor = Processor(root, '', 'fake', lambda _: [{'id': 'S1', 'text': '가상 상담'}], lambda *_: facts, broken)
            audio = root / 'Incoming' / 'CASE_001' / 'synthetic.wav'
            audio.parent.mkdir(parents=True)
            audio.write_bytes(b'synthetic-test-fixture')
            processor.process(audio)
            record = json.loads(next((root / 'Data' / 'CASE_001').glob('*/draft.json')).read_text(encoding='utf-8'))
            self.assertEqual(record['AI 제안'], {})

    def test_remote_model_rejected_before_transcript_request(self):
        class Opener:
            def __init__(self):
                self.calls = []
            def open(self, request, timeout):
                self.calls.append(request.full_url)
                return io.BytesIO(b'{"remote_host":"example.invalid"}')
        opener = Opener()
        with patch('urllib.request.build_opener', return_value=opener):
            with self.assertRaises(ValueError):
                generate([{'id': 'S1', 'text': '가상 상담'}], 'remote-alias')
        self.assertEqual(opener.calls, ['http://127.0.0.1:11434/api/show'])

    def test_unsupported_fact_dropped_others_kept(self):
        segments = [{'id': 'S1', 'text': '대상사는 화장실에 가는 게 매우 어렵고 낙상의 위혼도가 높음'},
                    {'id': 'S2', 'text': '나머지 두 끼는 두유로 떼우고 있음'}]
        facts = {'주요 욕구 및 문제': [{'text': '확정 진단: 중증 치매', 'segment_id': 'S1'},     # 지어냄 → 버림
                                    {'text': '화장실 가기 매우 어렵고 낙상 위험도 높음', 'segment_id': 'S1'}],
                 '대상자 진술': [{'text': '두 끼는 두유로 떼움', 'segment_id': 'S1'}]}       # 번호만 틀림 → S2로
        clean = validate_draft(facts, segments)  # 항목이 빠져 있어도 실패하지 않는다
        self.assertEqual(clean['주요 욕구 및 문제'], [{'text': '화장실 가기 매우 어렵고 낙상 위험도 높음.', 'segment_id': 'S1'}])
        self.assertEqual(clean['대상자 진술'][0]['segment_id'], 'S2')
        self.assertEqual(clean['대상자 진술'][0]['text'], '두 끼는 두유로 떼움.')
        self.assertEqual(clean['향후 계획'], [{'text': '확인 필요', 'segment_id': None}])

    def test_failure_keeps_transcript_without_sensitive_error(self):
        with tempfile.TemporaryDirectory() as folder:
            root = Path(folder)
            audio = root / 'Incoming' / 'CASE_003' / 'synthetic.wav'
            audio.parent.mkdir(parents=True)
            audio.write_bytes(b'fixture')
            def fail(*_):
                raise RuntimeError('sensitive text must not appear')
            Processor(root, '', 'fake', lambda _: [{'id': 'S1', 'text': '가상 상담'}], fail).process(audio)
            output = next((root / 'Data' / 'CASE_003').iterdir())
            self.assertTrue((output / 'transcript.json').exists())
            self.assertNotIn('sensitive', (output / 'error.json').read_text())
            self.assertFalse((output / 'draft.json').exists())

    def test_excel_failure_keeps_draft_and_retries(self):
        with tempfile.TemporaryDirectory() as folder:
            root = Path(folder)
            audio = root / 'Incoming' / 'CASE_004' / 'synthetic.wav'
            audio.parent.mkdir(parents=True)
            audio.write_bytes(b'fixture')
            facts = {key: [] for key in FIELDS}
            processor = Processor(root, '', 'fake', lambda _: [{'id': 'S1', 'text': '가상 상담'}], lambda *_: facts)
            with patch('care_flow.main.export_draft', side_effect=PermissionError) as export:
                processor.process(audio)
                output = next((root / 'Data' / 'CASE_004').iterdir())
                self.assertTrue((output / 'draft.json').exists())
                self.assertFalse((output / 'error.json').exists())
                self.assertEqual(processor.excel_todo, {output})
                export.side_effect = None
                processor.scan()
                self.assertEqual(processor.excel_todo, set())
                self.assertEqual(export.call_count, 2)

    def test_eumseum_unification_and_suggest_cleanup(self):
        cases = [
            ('우울한 감정을 갖고 있습니다.', '', '우울한 감정을 갖고 있음.'),
            ('편안히 갈 수 있는 상황이 아니다.', '', '편안히 갈 수 있는 상황이 아님.'),
            ('약관리가 되고 있지 않아.', '', '약관리가 되고 있지 않음.'),
            ('대상자는 매우 불편하고 아프.', '', '대상자는 매우 불편하고 아픔.'),
            ('서비스를 권유했습니다.', '제공서비스', '서비스를 권유했음.'),
            ('건강 상태를 지속적으로 모니터링하겠습니다.', '후속조치', '건강 상태를 지속적으로 모니터링할 예정임.'),
            ('낙상 고위험 상태', '위험징후', '낙상 고위험 상태임.'),
            ('낙상 고위험', '위험징후', '낙상 고위험임.'),
            ('우울 정서', '위험징후', '우울 정서임.'),
            ('식사 서비스 권유', '제공서비스', '식사 서비스 권유함.'),
            ('화장실 관리 서비스 연계', '후속조치', '화장실 관리 서비스 연계 필요함.'),
            ('대상자 상태 모니터링 강화', '개입계획', '대상자 상태 모니터링 강화 필요함.'),
            ('화장실 이용이 매우 어려움', '관찰사항', '화장실 이용이 매우 어려움.'),
            ('일주일 전보다 더욱 우울해 보임', '관찰사항', '일주일 전보다 더욱 우울해 보임.'),
            ('대상자는 매우 아프함', '관찰사항', '대상자는 매우 아픔.'),
            ('대상자는 아들이 보고 싶어 울음함', '관찰사항', '대상자는 아들이 보고 싶어 울고 있음.'),
            ('장기적인 보호를 권유하고 있습니다。', '관찰사항', '장기적인 보호를 권유하고 있음.'),
            ('식사를 위한 도시락 배달을 지원합니다。', '제공서비스', '식사를 위한 도시락 배달을 지원함.'),
            ('위생관리에 대한 조언을 드립니다。', '제공서비스', '위생관리에 대한 조언을 드림.'),
            ('정서 조절 지도', '개입계획', '정서 조절 지도 필요함.'),
            ('혼자 있기는 매우 위험하잖아요.', '', '혼자 있기는 매우 위험함.'),
            ('혼자 있기는 매우 위험하잖아요임.', '', '혼자 있기는 매우 위험함.'),
            ('집에 사람이 없거든요.', '', '집에 사람이 없음.'),
            ('가족 재연결 프로그램 안내 제안임.', '제공서비스', '가족 재연결 프로그램 안내 제안함.'),
            ('심각한 우울감과 불안감 지속임.', '위험징후', '심각한 우울감과 불안감 지속됨.'),
            ('영양 섭취 부족으로 인한 건강 악화 가능성임.', '위험징후', '영양 섭취 부족으로 인한 건강 악화 가능성 있음.'),
            ('심화된 우울증 징후 및 고립감 경험.', '위험징후', '심화된 우울증 징후 및 고립감 경험함.'),
            ('활동이 제한적임 관찰됨.', '관찰사항', '활동이 제한적인 것으로 관찰됨.'),
            ('IADL 능력 향상**: 전문 돌봄 서비스 연계', '개입계획', 'IADL 능력 향상: 전문 돌봄 서비스 연계 필요함.'),
            ('<br>가족 연락 재개 추진 예정입니다.<br>', '개입계획', '가족 연락 재개 추진 예정임.'),
            ('[1]. 통증 관리를 위한 상담 권유합니다.].', '개입계획', '통증 관리를 위한 상담 권유함.'),
            ('불편함을 느낍니다.]}, {“위험징후”: [“낙상”]', '관찰사항', '불편함을 느낌.'),
            ('[즉시(3일 이내)] 화장실 안전바 설치 연계 필요함.', '개입계획', '[즉시(3일 이내)] 화장실 안전바 설치 연계 필요함.'),
            ("'사회적 활동 영역도 넓었다고 진술함.'.", '대상자 진술', '사회적 활동 영역도 넓었다고 진술함.'),
            ('어르신에게 주 1회 유선 상담할 것과 한 달에 두 번 방문하여', '개입내용', '어르신에게 주 1회 유선 상담할 것과 한 달에 두 번 방문하여.'),
            ('어르신은 동의한임.', '향후 계획', '어르신은 동의한.'),
            ('확인 필요', '', '확인 필요'),
        ]
        for raw, kind, expected in cases:
            self.assertEqual(to_eumseum(raw, kind), expected)

        fake_answer = {
            '관찰사항': ['불안감이 높습니다.', '대상자는 기분이不好함'],
            '위험징후': ['낙상 고위험'],
            '제공서비스': ['식사 서비스 권유'],
            '후속조치': ['화장실 관리 서비스 연계'],
            '개입계획': ['건강 상태를 지속적으로 모니터링하겠습니다.'],
        }
        with patch('care_flow.main.ask', return_value=fake_answer):
            out = suggest([{'id': 'S1', 'text': '가상 상담'}], ['욕구1'], 'fake-local')
        self.assertEqual(out['관찰사항'], ['불안감이 높음.'])
        self.assertEqual(out['위험징후'], ['낙상 고위험임.'])
        self.assertEqual(out['제공서비스'], ['식사 서비스 권유함.'])
        self.assertEqual(out['후속조치'], ['화장실 관리 서비스 연계 필요함.'])
        self.assertEqual(out['개입계획'], ['건강 상태를 지속적으로 모니터링할 예정임.'])

        # 짧은 음성 문장도 음슴체 변환 후 근거검사에 통과해 누락되지 않아야 한다
        short_seg = [{'id': 'S1', 'text': '아픕니다.'}]
        with patch('care_flow.main.ask', return_value={'S1': {'field': '대상자 진술', 'text': '아픕니다.'}}):
            generated = generate(short_seg, 'fake-local')
        self.assertEqual(generated['대상자 진술'], [{'text': '아픔.', 'segment_id': 'S1'}])

    def test_stt_context_repair_and_bokjiro_matching(self):
        self.assertEqual(
            repair_stt_context('누급실에서 태어나신 집에 놀고 있는 사람이 없어요.'),
            '응급실에서 퇴원하신 집에 돌볼 사람이 없어요.'
        )
        self.assertEqual(
            repair_stt_context('집사도 하지 못하고 2유로 식사 대체'),
            '식사도 하지 못하고 두유로 식사 대체'
        )
        matched = match_resources('응급실 퇴원 후 혼자 14시간 있어 낙상 위험 있고 식사 해결이 어려움', ['안전', '일상생활유지'])
        names = [r['name'] for r in matched]
        self.assertTrue(any('응급안전안심서비스' in n for n in names))
        self.assertTrue(any('노인맞춤돌봄서비스' in n or '식사배달' in n for n in names))


if __name__ == '__main__':
    unittest.main()
