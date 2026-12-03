from datetime import date
from pathlib import Path
from threading import Event, Thread
from uuid import uuid4

import pytest
from fastapi.testclient import TestClient
from src import api

ROOT = Path(__file__).resolve().parents[1] / 'datasets'
TOKEN = 'test-only-' + 'x' * 40
AUTH = {'Authorization': f'Bearer {TOKEN}'}
URL = api.EXTRACT_PATH
FIXED = date(2026, 12, 2)


@pytest.fixture
def client():
    with TestClient(api.create_app(token=TOKEN, date_provider=lambda: FIXED)) as c:
        yield c


def post(c, data=None, payload=b'%PDF-1.7\ncorrupt', mime='application/pdf', headers=AUTH):
    return c.post(URL, headers=headers, data=data if data is not None else {
        'quotation_id': str(uuid4()), 'tender_id': str(uuid4())},
        files={'file': ('quotation.pdf', payload, mime)})


def code(r):
    return r.json()['detail']['code']


def test_health(client):
    r = client.get('/health')
    assert r.status_code == 200 and r.json()['status'] == 'ok'


def test_not_configured():
    with TestClient(api.create_app(token='')) as c:
        assert c.get('/health').status_code == 503
        assert code(post(c)) == 'SERVICE_NOT_CONFIGURED'


@pytest.mark.parametrize('headers', [{}, {'Authorization':'Bearer invalid'}, {'Authorization':'Basic ' + TOKEN}])
def test_unauthorized(client, headers):
    r = post(client, headers=headers)
    assert r.status_code == 401 and code(r) == 'UNAUTHORIZED'
    assert r.headers['www-authenticate'] == 'Bearer'


@pytest.mark.parametrize('fixture,status,expected', [
    ('demo/supplier_a.pdf', 'extracted', None),
    ('demo/supplier_b.pdf', 'extracted', None),
    ('synthetic/qt_012_scanned.pdf', 'extracted', None),
    ('synthetic/qt_017_incorrect_total.pdf', 'needs_review', 'TOTAL_MISMATCH'),
    ('synthetic/qt_024_missing_field.pdf', 'needs_review', 'REQUIRED_FIELD'),
])
def test_pipeline_http(client, fixture, status, expected):
    q,t = str(uuid4()),str(uuid4())
    r=post(client, {'quotation_id':q,'tender_id':t}, (ROOT/fixture).read_bytes())
    assert r.status_code == 200
    body=r.json()
    assert body['schema_version']=='1.0' and body['quotation_id']==q and body['tender_id']==t
    assert body['extraction_status']==status
    if expected: assert expected in [e['code'] for e in body['validation_errors']]
    else: assert not body['validation_errors']
    if '017' in fixture: assert body['total_price_minor']==767600000
    if '024' in fixture: assert body['items'][0]['quantity'] is None


def test_corrupt_pdf_is_domain_failure(client):
    r=post(client)
    assert r.status_code==200 and r.json()['extraction_status']=='failed'
    assert r.json()['validation_errors'][0]['code']=='PDF_EXTRACTION_FAILED'


def test_invalid_signature(client):
    r=post(client,payload=b'not a PDF')
    assert r.status_code==400 and code(r)=='INVALID_PDF_SIGNATURE'


def test_invalid_file_type(client):
    r=post(client,mime='text/plain')
    assert r.status_code==415 and code(r)=='UNSUPPORTED_FILE_TYPE'


def test_wrong_request_type(client):
    r=client.post(URL,json={},headers=AUTH)
    assert r.status_code==415 and code(r)=='UNSUPPORTED_MEDIA_TYPE'


def test_invalid_uuid(client):
    r=post(client,{'quotation_id':'bad','tender_id':str(uuid4())})
    assert r.status_code==422 and code(r)=='INVALID_UUID'


def test_missing_uuid(client):
    r=post(client,{'quotation_id':str(uuid4())})
    assert r.status_code==422 and code(r)=='INVALID_FIELDS'


def test_duplicate_field(client):
    r=client.post(URL,headers=AUTH,files=[('file',('x.pdf',b'%PDF-','application/pdf')),
        ('quotation_id',(None,str(uuid4()))),('quotation_id',(None,str(uuid4())))])
    assert r.status_code==422 and code(r)=='INVALID_FIELDS'


def test_extra_field(client):
    r=post(client,{'quotation_id':str(uuid4()),'tender_id':str(uuid4()),'as_of':'2026-12-02'})
    assert r.status_code==400 and code(r)=='INVALID_MULTIPART'


def test_malformed_multipart(client):
    r=client.post(URL,headers={**AUTH,'Content-Type':'multipart/form-data'},content=b'bad')
    assert r.status_code==400 and code(r)=='INVALID_MULTIPART'


def test_file_limit():
    with TestClient(api.create_app(token=TOKEN,max_pdf_bytes=64)) as c:
        r=post(c,payload=b'%PDF-'+b'x'*60)
        assert r.status_code==413 and code(r)=='PDF_TOO_LARGE'


def test_body_limit_content_length():
    with TestClient(api.create_app(token=TOKEN,max_pdf_bytes=64)) as c:
        r=post(c,payload=b'%PDF-'+b'x'*70000)
        assert r.status_code==413 and code(r)=='REQUEST_TOO_LARGE'


def test_body_limit_without_content_length():
    with TestClient(api.create_app(token=TOKEN,max_pdf_bytes=64)) as c:
        r=c.post(URL,headers={**AUTH,'Content-Type':'multipart/form-data; boundary=test'},
            content=iter([b'x'*40000,b'x'*40000]))
        assert r.status_code==413 and code(r)=='REQUEST_TOO_LARGE'


def test_server_error_redacted(client,monkeypatch):
    def fail(*args,**kwargs): raise RuntimeError('private quotation contents')
    monkeypatch.setattr(api,'process_quotation',fail)
    r=post(client)
    assert r.status_code==500 and code(r)=='INTERNAL_ERROR' and 'private' not in r.text


def test_openapi_contract(client):
    spec=client.get('/openapi.json').json()
    endpoint=spec['paths'][URL]['post']
    assert endpoint['security']==[{'HTTPBearer':[]}]
    schema=endpoint['requestBody']['content']['multipart/form-data']['schema']
    assert set(schema['required'])=={'file','quotation_id','tender_id'}
    assert endpoint['responses']['200']['content']['application/json']['schema']['$ref'].endswith('QuotationExtractionResponse')


def test_busy_and_slot_released(client,monkeypatch):
    started,release=Event(),Event()
    real=api.process_quotation
    def slow(*args,**kwargs):
        started.set()
        assert release.wait(5)
        return real(*args,**kwargs)
    monkeypatch.setattr(api,'process_quotation',slow)
    results=[]
    thread=Thread(target=lambda:results.append(post(client)))
    thread.start()
    try:
        assert started.wait(5)
        assert client.get('/health').status_code==200
        r=post(client)
        assert r.status_code==503 and code(r)=='SERVICE_BUSY'
        assert r.headers['retry-after']=='2'
    finally:
        release.set();thread.join(5)
    assert results and results[0].status_code==200
    assert post(client).status_code==200
