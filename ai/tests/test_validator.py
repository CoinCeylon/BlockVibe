from datetime import date
from uuid import uuid4
import pytest
from src.schemas import QuotationExtractionResponse, QuotationItem, ValidationErrorDetail
from src.validator import validate_quotation


def valid():
    return QuotationExtractionResponse(quotation_id=uuid4(),tender_id=uuid4(),supplier_name='Example PLC',quotation_reference='Q1',quotation_date=date(2026,12,1),valid_until=date(2026,12,31),currency='LKR',items=[QuotationItem(description='Desktop',quantity=2,unit_price_minor=10000,line_total_minor=20000,specifications={'ram_gb':8,'storage_gb':256,'storage_type':'HDD'},warranty_months=12)],subtotal_minor=20000,discount_minor=1000,tax_minor=2000,total_price_minor=21000,delivery_days=0,payment_terms='On delivery')


def codes(r):
    return {(e.field,e.code) for e in r.validation_errors}


def test_valid_not_eligibility():
    r=valid(); before=r.model_dump()
    v=validate_quotation(r,as_of=date(2026,12,2))
    assert v.extraction_status=='extracted' and not v.validation_errors
    assert r.model_dump()==before and v.items[0] is not r.items[0]
    assert v.extraction_confidence is None

@pytest.mark.parametrize('field',['supplier_name','quotation_reference','quotation_date','valid_until','payment_terms','delivery_days','subtotal_minor','tax_minor','discount_minor','total_price_minor','items'])
def test_required(field):
    r=valid(); setattr(r,field,None)
    v=validate_quotation(r)
    assert (field,'REQUIRED_FIELD') in codes(v) and v.extraction_status=='needs_review'

@pytest.mark.parametrize('field',['description','quantity','unit_price_minor','line_total_minor'])
def test_required_item(field):
    r=valid(); setattr(r.items[0],field,None)
    assert ('items.0.'+field,'REQUIRED_FIELD') in codes(validate_quotation(r))

@pytest.mark.parametrize('field,value,code',[('quantity',0,'INVALID_RANGE'),('unit_price_minor',-1,'INVALID_RANGE'),('line_total_minor',20001,'LINE_TOTAL_MISMATCH'),('warranty_months',-1,'INVALID_RANGE')])
def test_item_validation(field,value,code):
    r=valid(); setattr(r.items[0],field,value)
    assert ('items.0.'+field,code) in codes(validate_quotation(r))

@pytest.mark.parametrize('field,value,code',[('subtotal_minor',20001,'SUBTOTAL_MISMATCH'),('total_price_minor',21001,'TOTAL_MISMATCH'),('discount_minor',21000,'DISCOUNT_EXCEEDS_SUBTOTAL'),('tax_minor',-1,'INVALID_RANGE'),('delivery_days',-1,'INVALID_RANGE')])
def test_document_validation(field,value,code):
    r=valid(); setattr(r,field,value)
    v=validate_quotation(r)
    assert (field,code) in codes(v) and getattr(v,field)==value

@pytest.mark.parametrize('key,value',[('ram_gb',False),('storage_gb',0),('ram_gb','16'),('processor',' ')])
def test_specifications(key,value):
    r=valid(); r.items[0].specifications[key]=value
    assert any(e.field=='items.0.specifications.'+key for e in validate_quotation(r).validation_errors)


def test_multiple_items():
    r=valid(); r.items.append(QuotationItem(description='Monitor',quantity=1,unit_price_minor=500,line_total_minor=500));r.subtotal_minor+=500;r.total_price_minor+=500
    assert validate_quotation(r).extraction_status=='extracted'


def test_missing_not_inferred():
    r=valid();r.discount_minor=None;r.items[0].quantity=None
    v=validate_quotation(r)
    assert v.discount_minor is None and v.items[0].quantity is None
    assert not any(e.code in ('TOTAL_MISMATCH','LINE_TOTAL_MISMATCH') for e in v.validation_errors)


def test_foreign_currency():
    r=valid();r.currency=None;r.total_price_minor=None
    v=validate_quotation(r)
    assert ('currency','UNSUPPORTED_OR_UNKNOWN_CURRENCY') in codes(v)
    assert ('total_price_minor','REQUIRED_FIELD') not in codes(v)


def test_freight_warning_retained():
    r=valid();r.total_price_minor+=500;r.validation_errors=[ValidationErrorDetail(field='total_price_minor',code='UNMODELED_FREIGHT',message='Freight')]
    v=validate_quotation(r)
    assert v.extraction_status=='needs_review' and codes(v)=={('total_price_minor','UNMODELED_FREIGHT')}


def test_date_order():
    r=valid();r.valid_until=date(2026,11,30)
    assert ('valid_until','DATE_ORDER') in codes(validate_quotation(r))


def test_reference_date():
    r=valid()
    assert ('quotation_date','FUTURE_QUOTATION') in codes(validate_quotation(r,as_of=date(2026,11,30)))
    assert ('valid_until','EXPIRED_QUOTATION') in codes(validate_quotation(r,as_of=date(2027,1,1)))
    assert validate_quotation(r,as_of=r.valid_until).extraction_status=='extracted'


def test_failed_preserved():
    r=valid();r.extraction_status='failed';assert validate_quotation(r).extraction_status=='failed'


def test_existing_warning_and_idempotence():
    r=valid();r.validation_errors=[ValidationErrorDetail(field='document',code='OCR_WARNING',message='Warning')];r.total_price_minor+=1
    v=validate_quotation(r);assert v.extraction_status=='needs_review' and len(v.validation_errors)==2
    assert validate_quotation(v).model_dump()==v.model_dump()
