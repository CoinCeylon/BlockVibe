"""Regression cases for issuer and SKU column recognition."""
import pymupdf
from src.ai_extractor import extract_fields
from src.ocr_engine import extract_document
from src.table_extractor import Row, Token, extract_table, header


def issuer_pdf(name):
    with pymupdf.open() as doc:
        p = doc.new_page(width=595, height=842)
        for y, text in [(40, name), (65, 'Built for every ride'),
                        (90, 'Quotation Reference: Q-001'),
                        (115, 'Quotation Date: 2026-12-01'),
                        (140, 'BILL TO'), (165, 'Customer Solutions Ltd'),
                        (190, 'Currency: LKR'), (215, 'Total Price: LKR 100.00')]:
            p.insert_text((42,y), text, fontsize=11)
        return doc.tobytes()


def test_plc_issuer():
    fields, _ = extract_fields(extract_document(issuer_pdf('Example Bikes PLC')))
    assert fields['supplier_name'] == 'Example Bikes PLC'


def test_do_not_use_buyer_as_issuer():
    fields, _ = extract_fields(extract_document(issuer_pdf('Unknown branding')))
    assert fields['supplier_name'] is None


def test_sku_header_with_sidebar():
    def t(text, x0, x1):
        return Token(text, (x0, 0, x1, 10))
    h = Row([t('Routing',17,43),t('no.:',45,58),t('123456',60,98),
             t('Item',198,215),t('Description',246,290),t('Qty',431,444),
             t('Unit',458,474),t('price',476,496),t('Amount',519,550)])
    r = Row([t('BK-',198,213),t('Road-150',246,285),t('Red,',288,307),
             t('48',309,319),t('1',439,444),t('$3,578.27',456,496),
             t('$3,578.27',510,550)])
    assert header(h)['sku']
    assert extract_table([[h,r]]) == [dict(description='Road-150 Red, 48',quantity=1,unit_price_minor=357827,line_total_minor=357827)]


def test_sku_does_not_leak_near_description_boundary():
    def t(text, x0, x1):
        return Token(text, (x0, 0, x1, 10))
    h = Row([t('Item',60,80),t('Description',112,155),t('Qty',300,320),
             t('Unit',350,367),t('Price',370,400),t('Amount',500,550)])
    r = Row([t('SKU-7',103,111),t('Monitor',112,145),t('2',315,320),
             t('100.00',365,400),t('200.00',515,550)])
    assert extract_table([[h,r]])[0]['description'] == 'Monitor'
