"""Regression tests for wrapped legal names in side-by-side PDF columns."""
import pytest
from types import SimpleNamespace
from src import ai_extractor as a
from src.table_extractor import Row, Token


def row(*tokens):
    return Row([Token(text, box) for text, box in tokens])


def name_row():
    return row(('Example',(17,85.2,56.2,95.8)),
               ('Components',(58.8,85.2,117,95.8)),
               ('&',(119.6,85.2,126.5,95.8)),
               ('Co.',(129.2,85.2,144.5,95.8)),
               ('Number',(192.8,86.3,224.8,96.4)),
               ('Q123',(266.6,86.3,309.1,96.4)))


def extract(monkeypatch, rows):
    monkeypatch.setattr(a,'rows_for_page',lambda p:rows)
    return a.extract_fields(SimpleNamespace(pages=[SimpleNamespace(warnings=[])]))[0]


def test_wrapped_legal_suffix_with_metadata(monkeypatch):
    rows=[name_row(), row(('Ltd',(17,98.5,31.8,109.2)),
            ('Date',(192.8,101.9,211.8,111.9)),('2024-11-09',(262,101.9,309,111.9)))]
    data=extract(monkeypatch,rows)
    assert data['supplier_name']=='Example Components & Co. Ltd'
    assert data['quotation_reference']=='Q123'
    assert data['quotation_date']=='2024-11-09'


@pytest.mark.parametrize('continuation',[
    row(('Ltd',(193,98.5,208,109.2))), # other column
    row(('Ltd',(17,135,32,145.6))), # distant row
    row(('Ltd',(17,98.5,32,109.2)),('Customer',(35,98.5,78,109.2))), # not a standalone suffix
    row(('BILL',(17,98.5,37,109.2)),('TO',(39,98.5,50,109.2)),('Ltd',(55,98.5,70,109.2))), # buyer
])
def test_do_not_join_unrelated_suffix(monkeypatch, continuation):
    assert extract(monkeypatch,[name_row(),continuation])['supplier_name']=='Example Components & Co.'


def test_single_line_combined_suffix(monkeypatch):
    r=row(('Example',(17,85,56,96)),('Co.',(60,85,77,96)),('Ltd',(80,85,95,96)))
    assert extract(monkeypatch,[r])['supplier_name']=='Example Co. Ltd'
