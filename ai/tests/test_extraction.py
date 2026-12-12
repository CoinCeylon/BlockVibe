from pathlib import Path
from uuid import UUID
import json
import pytest
import pymupdf
from src.text_normalizer import money_minor, parse_date
from src.ai_extractor import extract_quotation, extract_fields
from src.ocr_engine import extract_document
from scripts.evaluate_extraction import compare, external_reference

ROOT=Path(__file__).resolve().parents[1]
IDS=(UUID('00000000-0000-4000-8000-000000000001'),UUID('00000000-0000-4000-8000-000000000002'))

@pytest.mark.parametrize('raw,expected',[('LKR 150,000.00',15000000),('£1,883.42',188342),('0.00',0),('12.345',None),('1,20.00',None),('15O,000.00',None)])
def test_money(raw,expected):
    assert money_minor(raw)==expected

@pytest.mark.parametrize('raw,expected',[('2026-12-01','2026-12-01'),('27 Apr 2025','2025-04-27'),('07/18/2022','2022-07-18'),('06/02/2023',None),('2026-02-30',None)])
def test_date(raw,expected):
    assert parse_date(raw)==expected


def fixture_pdf(currency='LKR',missing=False,multi=False):
    with pymupdf.open() as doc:
        p=doc.new_page(width=595,height=842)
        def text(x,y,s):p.insert_text((x,y),s,fontsize=11)
        text(42,40,'Example Systems');text(42,70,'QUOTATION');text(42,100,'Quotation Reference: Q-100');text(42,120,'Quotation Date: 2026-12-01');text(42,140,'Currency: '+currency)
        for x,s in [(42,'Description'),(230,'Qty'),(350,'Unit Price'),(500,'Amount')]:text(x,180,s)
        text(42,205,'Desktop computer')
        if not missing:text(230,205,'2')
        text(350,205,'100.00');text(500,205,'200.00')
        if multi:
            text(42,230,'Monitor');text(230,230,'1');text(350,230,'50.00');text(500,230,'50.00')
            p=doc.new_page(width=595,height=842)
            for x,s in [(42,'Description'),(230,'Qty'),(350,'Unit Price'),(500,'Amount')]:text(x,80,s)
            text(42,100,'Keyboard');text(230,100,'3');text(350,100,'10.00');text(500,100,'30.00')
        text(42,300,'Subtotal: '+currency+' 200.00');text(42,320,'Tax: '+currency+' 0.00');text(42,340,'Total Price: '+currency+' 201.00')
        text(42,360,'Delivery: 14 days');text(42,380,'Payment Terms: On delivery')
        return doc.tobytes()


def test_multipage_table():
    d,_=extract_fields(extract_document(fixture_pdf(multi=True)))
    assert [i['description'] for i in d['items']]==['Desktop computer','Monitor','Keyboard']
    assert [i['quantity'] for i in d['items']]==[2,1,3]
    assert [i['unit_price_minor'] for i in d['items']]==[10000,5000,1000]
    assert [i['line_total_minor'] for i in d['items']]==[20000,5000,3000]


def test_missing_not_inferred_and_printed_total_preserved():
    r=extract_quotation(fixture_pdf(missing=True),*IDS)
    assert r.items[0].quantity is None
    assert r.total_price_minor==20100
    assert r.discount_minor is None
    assert r.tax_minor==0
    assert r.extraction_status=='needs_review' and r.extraction_confidence is None


@pytest.mark.parametrize('currency',['GBP','USD','EUR'])
def test_currency_boundary(currency):
    r=extract_quotation(fixture_pdf(currency),*IDS)
    assert r.currency is None and r.total_price_minor is None
    assert r.items[0].unit_price_minor is None
    assert any(e.code=='UNSUPPORTED_OR_UNKNOWN_CURRENCY' for e in r.validation_errors)


def test_demo_schema():
    r=extract_quotation(ROOT/'datasets/demo/supplier_a.pdf',*IDS)
    assert r.quotation_id==IDS[0] and r.tender_id==IDS[1]
    assert r.schema_version=='1.0' and r.currency=='LKR'
    assert r.total_price_minor==750000000
    assert r.items[0].specifications['ram_gb']==16


def test_q30():
    files=[(folder,p) for folder in ('demo','synthetic') for p in sorted((ROOT/'datasets'/folder).glob('*.pdf'))]
    assert len(files)==30
    for folder,p in files:
        expected=json.loads((ROOT/'datasets/annotations'/folder/(p.stem+'.json')).read_text(encoding='utf-8-sig'))
        predicted,_=extract_fields(extract_document(p))
        wrong=[x for x in compare(expected,predicted) if x[1]!='correct']
        assert not wrong,(p.name,wrong)


def test_evaluation_counts():
    result=compare({'supplier_name':'A','currency':'LKR','discount_minor':None,'items':[]},{'supplier_name':None,'currency':'USD','discount_minor':0,'items':[]})
    assert [(k,o) for k,o,_,_ in result]==[('supplier_name','missing'),('currency','wrong'),('discount_minor','spurious'),('item_count','correct')]


def test_external_annotation_adapter():
    r=external_reference({'extracted_data':{'number':'Q1','issue_date':'2026-01-01','currency':'GBP','parties':{'issuer':{'name':'A'}},'dates':{'valid_until':'2026-02-01'},'items':[{'description':'Monitor','quantity':2,'unit_price':'1.20','line_total':'2.40'}],'totals':{'subtotal':'2.40','total':'2.40'}}})
    assert r['items'][0]['unit_price_minor']==120 and r['total_price_minor']==240
