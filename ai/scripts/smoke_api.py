"""HTTP smoke test against a running local/private AI service; no secrets in output."""
import argparse
import os
from datetime import date, datetime, timedelta, timezone
from pathlib import Path
from uuid import uuid4

import httpx

ROOT = Path(__file__).resolve().parents[1] / 'datasets'


def main():
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument('--base-url', default='http://127.0.0.1:8001')
    args = p.parse_args()
    token = os.environ.get('FAIRTENDER_AI_TOKEN')
    if not token:
        p.error('FAIRTENDER_AI_TOKEN must be set in this terminal')
    today = datetime.now(timezone(timedelta(hours=5, minutes=30))).date()
    if not date(2026, 12, 1) <= today <= date(2026, 12, 31):
        p.error('Demo fixtures are valid 2026-12-01 through 2026-12-31. Use fixed-date pytest cases outside that window.')
    headers = {'Authorization': f'Bearer {token}'}
    with httpx.Client(base_url=args.base_url, timeout=120, trust_env=False) as c:
        r = c.get('/health')
        assert r.status_code == 200 and r.json()['status'] == 'ok', 'Health check failed'
        print('health: PASS')
        cases = [
            ('demo/supplier_a.pdf', 'extracted', None),
            ('synthetic/qt_012_scanned.pdf', 'extracted', None),
            ('synthetic/qt_017_incorrect_total.pdf', 'needs_review', 'TOTAL_MISMATCH'),
            ('synthetic/qt_024_missing_field.pdf', 'needs_review', 'REQUIRED_FIELD'),
            (None, 'failed', 'PDF_EXTRACTION_FAILED'),
        ]
        for name, expected, expected_error in cases:
            payload = (ROOT / name).read_bytes() if name else b'%PDF-1.7\ncorrupt'
            q, t = str(uuid4()), str(uuid4())
            data = {'quotation_id':q, 'tender_id':t}
            files = {'file':('quotation.pdf',payload,'application/pdf')}
            r = c.post('/api/v1/extract', headers=headers, data=data, files=files)
            assert r.status_code == 200, f'Unexpected HTTP status {r.status_code}'
            result = r.json()
            assert (result['quotation_id'],result['tender_id'],result['schema_version']) == (q,t,'1.0')
            assert result['extraction_status'] == expected, f'Unexpected extraction status for {name}'
            if expected_error:
                assert expected_error in {e['code'] for e in result['validation_errors']}
            else:
                assert not result['validation_errors']
            print(f'{name or "corrupt_pdf"}: HTTP 200 | {expected} | PASS')
        r = c.post('/api/v1/extract', data=data, files=files)
        assert r.status_code == 401 and r.json()['detail']['code']=='UNAUTHORIZED'
        print('missing token: HTTP 401 | PASS')
        r = c.post('/api/v1/extract', headers=headers, data={**data,'quotation_id':'bad'}, files=files)
        assert r.status_code == 422 and r.json()['detail']['code']=='INVALID_UUID'
        print('invalid UUID: HTTP 422 | PASS')
    print('Live HTTP smoke test: 8/8 PASS')


if __name__ == '__main__':
    main()
