import json
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch
import io
from care_flow.main import Processor, FIELDS, validate_draft, generate

class PipelineTest(unittest.TestCase):
    def test_case_isolation_dedup_and_draft(self):
        with tempfile.TemporaryDirectory() as folder:
            root = Path(folder)
            segments = [{'id': 'S1', 'text': '가상 대상자는 식사 준비가 어렵다고 말했다.'}]
            facts = {key: [] for key in FIELDS}
            facts['대상자 진술'] = [{'text': '식사 준비가 어렵다고', 'segment_id': 'S1'}]
            processor = Processor(root, '', 'fake-local', lambda _: segments, lambda *_: facts)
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

    def test_unsupported_fact_rejected(self):
        facts = {key: [] for key in FIELDS}
        facts['주요 욕구 및 문제'] = [{'text': '확정 진단', 'segment_id': 'S1'}]
        with self.assertRaises(ValueError):
            validate_draft(facts, [{'id': 'S1', 'text': '가상 상담'}])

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

if __name__ == '__main__':
    unittest.main()
