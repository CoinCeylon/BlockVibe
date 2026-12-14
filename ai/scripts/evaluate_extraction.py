"""Offline field-level exact match. Never uses reference values as input to extraction."""
import argparse
from collections import Counter, defaultdict
import json
from pathlib import Path
from time import perf_counter
from src.ai_extractor import extract_fields
from src.ocr_engine import extract_document
from src.text_normalizer import clean, money_minor

ROOT=Path(__file__).resolve().parents[1]/'datasets'
FIELDS=('supplier_name','quotation_reference','quotation_date','currency','subtotal_minor','tax_minor','discount_minor','total_price_minor','delivery_days','valid_until','payment_terms')
ITEM_FIELDS=('description','quantity','unit_price_minor','line_total_minor','brand','model','warranty_months')
SPEC_FIELDS=('processor','ram_gb','storage_gb','storage_type')


def external_reference(raw):
    r=raw.get('extracted_data',raw)
    if isinstance(r,str):r=json.loads(r)
    if not isinstance(r,dict) or 'items' not in r or 'totals' not in r:
        raise ValueError('Unexpected external annotation structure')
    t=r.get('totals') or {}; parties=r.get('parties') or {}; issuer=parties.get('issuer') or {}; dates=r.get('dates') or {}
    def amount(v):return money_minor(str(v)) if v is not None else None
    def qty(v):
        try:
            from decimal import Decimal
            n=Decimal(str(v)); return int(n) if n==n.to_integral_value() else None
        except Exception:return None
    return dict(supplier_name=issuer.get('name'),quotation_reference=r.get('number'),quotation_date=r.get('issue_date'),currency=r.get('currency') or t.get('currency'),valid_until=dates.get('valid_until'),subtotal_minor=amount(t.get('subtotal')),tax_minor=amount(t.get('tax_total')),discount_minor=amount(t.get('discount_total')),total_price_minor=amount(t.get('total')),items=[dict(description=i.get('description'),quantity=qty(i.get('quantity')),unit_price_minor=amount(i.get('unit_price')),line_total_minor=amount(i.get('line_total'))) for i in r['items']])


def comparable(v):return clean(v) if isinstance(v,str) else v


def compare(ref,pred,external=False):
    """Return field outcomes, including missing/spurious fields. Ordered item alignment."""
    results=[]
    def add(key,expected,actual):
        if external and expected is None:return
        if external and key=='currency' and actual=='$':
            # Dataset convention only: dollar symbol means USD in this corpus.
            actual='USD'
        match=comparable(expected)==comparable(actual)
        outcome=('correct' if match else 'missing' if actual is None else 'spurious' if expected is None else 'wrong')
        results.append((key,outcome,expected,actual))
    for f in FIELDS:
        if f in ref:add(f,ref[f],pred.get(f))
    a,b=ref.get('items') or [],pred.get('items') or []
    add('item_count',len(a),len(b))
    for i in range(max(len(a),len(b))):
        x=a[i] if i<len(a) else {}; y=b[i] if i<len(b) else {}
        for f in (ITEM_FIELDS[:4] if external else ITEM_FIELDS):
            if external and i>=len(a):
                if y.get(f) is not None:results.append(('items.'+f,'spurious',None,y[f]))
            else:add('items.'+f,x.get(f),y.get(f))
        if not external:
            for f in SPEC_FIELDS:add('items.specifications.'+f,(x.get('specifications') or {}).get(f),(y.get('specifications') or {}).get(f))
    return results


def main():
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument('--split',choices=['custom','train','validation','test'],required=True)
    p.add_argument('--limit',type=int);p.add_argument('--output',type=Path)
    a=p.parse_args(); external=a.split!='custom'
    if a.limit is not None and a.limit<1:p.error('--limit must be positive')
    if external:
        base=ROOT/'external'/'company_documents'/a.split; groups=[(base/'pdfs',base/'annotations')]
    else:groups=[(ROOT/x,ROOT/'annotations'/x) for x in ('demo','synthetic')]
    pairs=[]
    for pdfs,labels in groups:
        docs=sorted(pdfs.glob('*.pdf'))
        if not docs:raise SystemExit(f'No PDFs found: {pdfs}')
        pairs.extend((f,labels/(f.stem+'.json')) for f in docs)
    if a.limit:pairs=pairs[:a.limit]
    counts=defaultdict(Counter); details=[]; failures=0; exact=0; start=perf_counter()
    for i,(pdf,annotation) in enumerate(pairs,1):
        try:
            raw=json.loads(annotation.read_text(encoding='utf-8-sig'))
            ref=external_reference(raw) if external else raw
            pred,warnings=extract_fields(extract_document(pdf))
            outcomes=compare(ref,pred,external)
            for f,outcome,_,_ in outcomes:counts[f][outcome]+=1
            wrong=[dict(field=f,outcome=o,expected=e,actual=v) for f,o,e,v in outcomes if o!='correct']
            exact+=not wrong
            details.append(dict(document=pdf.name, mismatches=wrong,warnings=warnings))
            print(f'[{i}/{len(pairs)}] {pdf.name} {len(outcomes)-len(wrong)}/{len(outcomes)} exact fields')
        except Exception as exc:
            failures+=1;details.append(dict(document=pdf.name,error=str(exc))); print(f'[{i}/{len(pairs)}] {pdf.name} FAILED: {exc}')
    total=Counter()
    for c in counts.values():total.update(c)
    denom=sum(total.values()); report=dict(split=a.split,documents=len(pairs),failures=failures,exact_documents=exact,field_exact_match=total['correct']/denom if denom else None,counts=dict(total),per_field={f:dict(c) for f,c in counts.items()},seconds=perf_counter()-start,details=details)
    print(f"\nDocuments: {len(pairs)} | failures: {failures} | exact documents: {exact}")
    print(f"Exact field match: {total['correct']}/{denom} ({100*total['correct']/denom:.2f}%)" if denom else 'No fields evaluated')
    print(f'Outcomes: {dict(total)} | seconds: {report["seconds"]:.2f}')
    for f,c in sorted(counts.items()):print(f'{f}: {c["correct"]}/{sum(c.values())} {dict(c)}')
    if a.output:
        a.output.parent.mkdir(parents=True,exist_ok=True);a.output.write_text(json.dumps(report,indent=2,ensure_ascii=False),encoding='utf-8');print('Report:',a.output)
    if failures:raise SystemExit(1)

if __name__=='__main__':main()
