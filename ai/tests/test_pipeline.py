from pathlib import Path
from datetime import date
from uuid import uuid4
import pytest
from src.pipeline import process_quotation
from scripts.evaluate_validation import evaluate

ROOT=Path(__file__).resolve().parents[1]

@pytest.mark.parametrize('file,status,field,code',[
 ('demo/supplier_a.pdf','extracted',None,None),
 ('demo/supplier_b.pdf','extracted',None,None),
 ('synthetic/qt_012_scanned.pdf','extracted',None,None),
 ('synthetic/qt_017_incorrect_total.pdf','needs_review','total_price_minor','TOTAL_MISMATCH'),
 ('synthetic/qt_024_missing_field.pdf','needs_review','items.0.quantity','REQUIRED_FIELD'),
])
def test_pipeline(file,status,field,code):
    q,t=uuid4(),uuid4();r=process_quotation(ROOT/'datasets'/file,q,t,as_of=date(2026,12,2))
    assert r.quotation_id==q and r.tender_id==t and r.extraction_status==status
    if field: assert (field,code) in {(e.field,e.code) for e in r.validation_errors}
    else: assert not r.validation_errors
    if '017' in file: assert r.total_price_minor==767600000


def test_bad_pdf():
    r=process_quotation(b'not a PDF',uuid4(),uuid4());assert r.extraction_status=='failed' and r.validation_errors[0].code=='PDF_EXTRACTION_FAILED'


def test_q30_validation():
    r=evaluate();assert r['exact_cases']==30 and r['failures']==0 and (r['tp'],r['tn'],r['fp'],r['fn'])==(10,20,0,0)
