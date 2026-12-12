"""Phase 5 deterministic, layout-aware quotation extraction.
No price repair, eligibility decision, or calibrated confidence claims.
"""
from __future__ import annotations
import argparse
import json
import re
from uuid import UUID
from .ocr_engine import extract_document, OCRConfig
from .schemas import QuotationExtractionResponse
from .text_normalizer import clean, money_minor, integer, parse_date, MONEY
from .table_extractor import rows_for_page, extract_table


def _complete_wrapped_suffix(supplier, row, following):
    """Accept a nearby, aligned legal suffix after Co.; never join metadata."""
    if not following or not re.search(r'\bCo\.$', supplier, re.I):
        return supplier
    # Locate the extracted name as a contiguous sequence of observed tokens.
    name_tokens = supplier.split()
    tokens = row.tokens
    start = next((i for i in range(len(tokens))
                  if [clean(t.text) for t in tokens[i:i+len(name_tokens)]] == name_tokens), None)
    if start is None:
        return supplier
    name = tokens[start:start+len(name_tokens)]
    x0 = name[0].box[0]
    bottom = max(t.box[3] for t in name)
    height = max(t.box[3]-t.box[1] for t in name)
    if height <= 0 or not following.tokens:
        return supplier
    suffix = following.tokens[0]
    if not re.fullmatch(r'(?:Ltd\.?|Limited)', clean(suffix.text), re.I):
        return supplier
    gap = suffix.box[1]-bottom
    suffix_height = suffix.box[3]-suffix.box[1]
    if (abs(suffix.box[0]-x0) > min(5.0, height*0.5)
            or not -1.0 <= gap <= max(5.0, height*0.8)
            or not 0.7*height <= suffix_height <= 1.3*height):
        return supplier
    # If anything follows on the same reconstructed row, it must be separated
    # from the issuer column (e.g. a date field in the right-hand column).
    if len(following.tokens) > 1:
        next_x = following.tokens[1].box[0]
        if next_x < max(t.box[2] for t in name)+12:
            return supplier
    return supplier + ' ' + clean(suffix.text)


def extract_fields(document):
    """Internal evidence draft; foreign currencies permitted for offline evaluation."""
    pages=[rows_for_page(p) for p in document.pages]
    rows=[r for page in pages for r in page]
    lines=[r.text for r in rows]
    warnings=[]
    def field(pattern):
        candidates=[]
        for line in lines:
            m=re.search(r'(?:^|\s)(?:'+pattern+r')\s*:?\s+(.+)$',line,re.I)
            if m:
                val=clean(m[1])
                if val and val not in candidates:
                    candidates.append(val)
        return candidates[0] if len(candidates)==1 else None
    def amounts(pattern):
        candidates=[]
        for line in lines:
            m=re.search(r'(?:^|\s)(?:'+pattern+r')\s*:?\s+(.*)$',line,re.I)
            if m:
                tail=m[1]
                matches=list(MONEY.finditer(tail))
                # Only accept a sole amount, excluding percentage rate.
                if len(matches)==1:
                    value=money_minor(matches[0][0]); candidates.append(value)
        return candidates[0] if candidates and len(set(candidates))==1 else None
    alltext='\n'.join(lines)
    currencies=set(re.findall(r'\b(?:LKR|USD|GBP)\b',alltext.upper()))
    if '£' in alltext: currencies.add('GBP')
    if '$' in alltext and 'USD' not in currencies: currencies.add('$')
    if re.search(r'\bRs\.?\s*\d',alltext,re.I) and 'LKR' not in currencies: currencies.add('Rs')
    currency=next(iter(currencies)) if len(currencies)==1 else None
    # Supplier name: explicit label or top company name (MVP heuristic).
    supplier=field(r'^(?:supplier name|supplier|seller)\s*:')
    if not supplier:
        top=[]
        for r in (pages[0][:12] if pages else []):
            # Never search buyer/address sections for an issuer candidate.
            if re.search(r'\b(?:BILL TO|SHIP TO|SOLD TO|CUSTOMER NAME)\b', r.text, re.I):
                break
            top.append(r)
        for i, row in enumerate(top):
            line = row.text
            # Remove adjacent title / logo initials for external layouts.
            m=re.search(r'([A-Za-z][A-Za-z &.\-]+?\b(?:Co\. Ltd|Co\.|Corp\.|LLC|PLC|Ltd\.?|Limited|Inc\.?|Solutions|Systems))(?=\s|$)',line,re.I)
            if m:
                supplier=re.sub(r'^(?:[A-Z]{2}\s+|QUOTATION\s+)+','',m[1]).strip()
                supplier=_complete_wrapped_suffix(supplier, row, top[i+1] if i+1<len(top) else None)
                break
        if not supplier:
            supplier=next((r.text for r in top if re.match(r'^Demo Supplier \d+$',r.text)),None)
    reference=field(r'(?:quotation reference|quotation no\.?|quote number|number)')
    if reference and not re.fullmatch(r'[\w./-]+',reference): reference=None
    if not reference:
        refs=set(re.findall(r'\bQuotation\s+([A-Z0-9][A-Z0-9./-]*\d[A-Z0-9./-]*)\s+Page\s+\d',alltext,re.I))
        if len(refs)==1: reference=next(iter(refs))
    # Date labels may be in a header row with values in the next row.
    qdate=field(r'(?:quotation date|date of issue|date)')
    valid=field(r'valid until')
    for page in pages:
        for i,r in enumerate(page[:-1]):
            if re.search(r'\bNUMBER\s+DATE\s+VALID UNTIL\b',r.text,re.I):
                ts=r.tokens; labels={}
                for t in ts:
                    if t.text.upper() in ('NUMBER','DATE','VALID','CUSTOMER') and t.text.upper() not in labels:
                        labels[t.text.upper()]=t.box[0]
                if all(k in labels for k in ('NUMBER','DATE','VALID')):
                    nxt=page[i+1].tokens
                    def section(a,b): return clean(' '.join(t.text for t in nxt if a-12<=t.box[0]<b-12))
                    reference=reference or section(labels['NUMBER'],labels['DATE'])
                    qdate=section(labels['DATE'],labels['VALID'])
                    valid=section(labels['VALID'],labels.get('CUSTOMER',1000))
    # Parse a date at start of a mixed line, not arbitrary embedded dates.
    def normalized_date(v):
        if not v:return None
        m=re.match(r'(\d{4}-\d{2}-\d{2}|\d{1,2}/\d{1,2}/\d{4}|\d{1,2} [A-Za-z]+ \d{4}|[A-Za-z]+ \d{1,2}, \d{4})\b',v)
        return parse_date(m[1]) if m else None
    items=extract_table(pages)
    if not items:
        desc=field(r'description\s*:')
        if desc:
            items=[dict(description=desc,quantity=integer(field(r'quantity\s*:') or ''),unit_price_minor=amounts(r'unit price\s*:'),line_total_minor=amounts(r'line total\s*:'))]
    # Document-level specifications can only be assigned safely to one item.
    if len(items)==1:
        item=items[0]; specs={}
        processor=field(r'(?:processor|cpu)\s*:')
        ram=field(r'(?:ram|memory)\s*:')
        storage=field(r'storage\s*:')
        if processor: specs['processor']=processor
        if ram and (m:=re.fullmatch(r'(\d+)\s*GB',ram,re.I)): specs['ram_gb']=int(m[1])
        if storage and (m:=re.fullmatch(r'(\d+)\s*GB\s+(SSD|HDD)',storage,re.I)):
            specs.update(storage_gb=int(m[1]),storage_type=m[2].upper())
        item.update(specifications=specs or None,brand=field(r'brand\s*:'),model=field(r'model\s*:'))
        warranty=field(r'warranty\s*:') or ''
        m=re.fullmatch(r'(\d+)\s*months?',warranty,re.I)
        item['warranty_months']=int(m[1]) if m else None
    delivery=field(r'delivery\s*:') or ''
    m=re.fullmatch(r'(\d+)\s*days?',delivery,re.I)
    payment=field(r'(?:payment terms|payment)\s*:')
    data=dict(supplier_name=supplier,quotation_reference=reference,quotation_date=normalized_date(qdate),currency=currency,items=items or None,
              subtotal_minor=amounts(r'subtotal(?:\s*\(before discount\))?'),tax_minor=amounts(r'(?:tax|vat)(?:\s+\d+(?:\.\d+)?%)?'),discount_minor=amounts(r'discount'),total_price_minor=amounts(r'(?<!line )(?<!sub)total(?: price)?'),delivery_days=int(m[1]) if m else None,valid_until=normalized_date(valid),payment_terms=payment)
    freight=amounts(r'freight|shipping')
    if freight is not None and freight !=0:
        warnings.append(dict(field='total_price_minor',code='UNMODELED_FREIGHT',message='Printed freight is present but schema 1.0 has no freight field.'))
    if any(p.warnings for p in document.pages):
        warnings.append(dict(field='document',code='OCR_WARNING',message='One or more pages reported OCR warnings.'))
    return data,warnings


def extract_quotation(path_or_bytes, quotation_id: UUID, tender_id: UUID, config: OCRConfig=OCRConfig()):
    data,warnings=extract_fields(extract_document(path_or_bytes,config=config))
    if data['currency']!='LKR':
        warnings.append(dict(field='currency',code='UNSUPPORTED_OR_UNKNOWN_CURRENCY',message='Only explicitly recognized LKR is supported by schema 1.0.'))
        data['currency']=None
        for key in ('subtotal_minor','tax_minor','discount_minor','total_price_minor'): data[key]=None
        for item in data['items'] or []:
            item['unit_price_minor']=item['line_total_minor']=None
    # Provisional extraction state: Phase 6 validates completeness/arithmetic.
    return QuotationExtractionResponse(quotation_id=quotation_id,tender_id=tender_id,**data,validation_errors=warnings,extraction_status='needs_review',extraction_confidence=None)


def main():
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument('pdf');p.add_argument('--quotation-id',type=UUID);p.add_argument('--tender-id',type=UUID);p.add_argument('--draft',action='store_true')
    a=p.parse_args()
    if a.draft:
        data,warnings=extract_fields(extract_document(a.pdf)); print(json.dumps({'draft':data,'warnings':warnings},indent=2,ensure_ascii=False))
    else:
        if not a.quotation_id or not a.tender_id:p.error('Both UUIDs required unless --draft')
        print(extract_quotation(a.pdf,a.quotation_id,a.tender_id).model_dump_json(indent=2))

if __name__=='__main__':main()
