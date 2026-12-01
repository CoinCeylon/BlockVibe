"""Verify FairTender dataset pairing, custom schemas and test-case integrity.
Place in ai/scripts/ and run: python scripts/verify_datasets.py
"""
import json
import sys
from collections import Counter
from decimal import Decimal
from pathlib import Path
from uuid import UUID

import pymupdf
from PIL import Image

ROOT = Path(__file__).resolve().parents[1]
DATA = ROOT / 'datasets'
sys.path.insert(0, str(ROOT))
from src.schemas import QuotationExtractionResponse


def require(condition, message):
    if not condition:
        raise ValueError(message)


def read_json(path):
    return json.loads(path.read_text(encoding='utf-8'))


def index(directory, extensions):
    result = {}
    for path in directory.iterdir():
        if path.is_file() and path.suffix.lower() in extensions:
            require(path.stem not in result, f'Duplicate sample ID: {path}')
            result[path.stem] = path
    return result


def paired(images, annotations, expected, text=None):
    require(len(images) == expected, f'Expected {expected} documents, got {len(images)}')
    require(images.keys() == annotations.keys(), 'Document/annotation IDs differ')
    if text is not None:
        require(images.keys() == text.keys(), 'Document/reference text IDs differ')
    for key, path in annotations.items():
        read_json(path)
        require(images[key].stat().st_size > 0, f'Empty document: {key}')
    return images.keys()


def money(value):
    return f'LKR {Decimal(value) / 100:,.2f}'


def custom():
    manifest = read_json(DATA / 'synthetic_manifest.json')
    entries = {m['id']: m for m in manifest}
    require(len(manifest) == len(entries) == 27, 'Invalid manifest count or duplicate ID')
    demo_categories = {'supplier_a': 'valid', 'supplier_b': 'ineligible', 'supplier_c': 'valid'}
    counts = Counter()
    for folder, expected in [('demo', 3), ('synthetic', 27)]:
        pdfs = index(DATA / folder, {'.pdf'})
        labels = index(DATA / 'annotations' / folder, {'.json'})
        paired(pdfs, labels, expected)
        require(pdfs.keys() == (demo_categories.keys() if folder == 'demo' else entries.keys()), f'{folder}: unexpected IDs')
        for key, path in sorted(pdfs.items()):
            meta = entries[key] if folder == 'synthetic' else {'category': demo_categories[key], 'expected_issue_field': None, 'expected_ocr': False}
            category = meta['category']
            data = read_json(labels[key])
            # Runtime IDs are test placeholders only; annotations remain unchanged.
            QuotationExtractionResponse.model_validate({**data,
                'quotation_id': UUID(int=1), 'tender_id': UUID(int=2)})
            item = data['items'][0]
            with pymupdf.open(path) as doc:
                require(len(doc) == 1, f'{key}: expected a single page')
                text = doc[0].get_text().strip()
                require(bool(text) != meta['expected_ocr'], f'{key}: unexpected text-layer state')
                if meta['expected_ocr']:
                    require(bool(doc[0].get_images()), f'{key}: no embedded scan image')
            if text:
                require(data['supplier_name'] in text, f'{key}: supplier text mismatch')
                for field in ('quotation_reference', 'quotation_date', 'valid_until'):
                    if data[field] is not None:
                        require(data[field] in text, f'{key}: {field} text mismatch')
                for source, fields in [(data, ('subtotal_minor','tax_minor','discount_minor','total_price_minor')), (item, ('unit_price_minor','line_total_minor'))]:
                    for field in fields:
                        if source[field] is not None:
                            require(money(source[field]) in text, f'{key}: {field} amount not found')
                require(f"{item['specifications']['ram_gb']} GB" in text, f'{key}: RAM text mismatch')
            issue = meta['expected_issue_field']
            if category == 'missing_field':
                value = data
                for part in issue.split('.'):
                    value = value[int(part)] if isinstance(value, list) else value[part]
                require(value is None, f'{key}: intended missing field is present')
            if item['quantity'] is not None and item['unit_price_minor'] is not None:
                require(item['quantity'] * item['unit_price_minor'] == item['line_total_minor'], f'{key}: incorrect line total')
            require(data['subtotal_minor'] == item['line_total_minor'], f'{key}: subtotal mismatch')
            total = data['subtotal_minor'] + data['tax_minor'] - data['discount_minor']
            if data['total_price_minor'] is not None:
                require((data['total_price_minor'] != total) == (category == 'incorrect_total'), f'{key}: unexpected total consistency')
            if category in ('valid', 'scanned', 'ineligible'):
                specs = item['specifications']
                eligible = (item['quantity'] == 50 and specs['ram_gb'] >= 16 and specs['storage_gb'] >= 512 and specs['storage_type'] == 'SSD' and item['warranty_months'] >= 36)
                require(eligible == (category != 'ineligible'), f'{key}: unexpected fixture eligibility')
            counts[category] += 1
    require(counts == Counter(valid=10, scanned=5, incorrect_total=5, missing_field=5, ineligible=5), f'Unexpected category counts: {counts}')
    print('PASS: 30 custom PDF/JSON pairs; schema and fixture checks')
    print('PASS: all 5 scanned PDFs have image data and no extractable text')
    print('PASS: 5 incorrect totals and 5 missing-field cases')
    print('PASS: fixture eligibility checks (not production eligibility logic)')


def external():
    seen = set()
    for split, count in [('train', 60), ('validation', 20), ('test', 20)]:
        root = DATA / 'external' / 'company_documents' / split
        pdfs = index(root / 'pdfs', {'.pdf'})
        ids = paired(pdfs, index(root / 'annotations', {'.json'}), count, index(root / 'text', {'.txt'}))
        require(not seen.intersection(ids), f'{split}: document ID reused across splits')
        seen.update(ids)
        for path in pdfs.values():
            with pymupdf.open(path) as doc:
                require(len(doc) > 0, f'PDF has no pages: {path}')
        print(f'PASS: company_documents/{split}: {count} matching triples')
    root = DATA / 'external' / 'invoice_ocr'
    images = index(root / 'images', {'.jpg', '.jpeg', '.png'})
    paired(images, index(root / 'annotations', {'.json'}), 100, index(root / 'text', {'.txt'}))
    for path in images.values():
        with Image.open(path) as image:
            image.verify()
    print('PASS: invoice_ocr: 100 matching triples and readable image headers')


if __name__ == '__main__':
    custom()
    external()
    print('\nPASS: 230 dataset documents checked successfully.')
