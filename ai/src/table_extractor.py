"""Reconstruct rows from page geometry, not OCR reading order."""
from dataclasses import dataclass
from statistics import median
import re
from .text_normalizer import clean, money_minor, integer

@dataclass(frozen=True)
class Token:
    text: str
    box: tuple[float,float,float,float]

@dataclass(frozen=True)
class Row:
    tokens: list[Token]
    @property
    def text(self):
        return clean(' '.join(t.text for t in self.tokens))


def rows_for_page(page):
    if page.source == 'ocr' and page.ocr:
        words = [Token(w.text,w.bbox_pt) for w in page.ocr.words if w.bbox_pt]
    else:
        words = [Token(w.text,w.bbox) for w in page.native.words]
    if not words:
        return []
    h = median(w.box[3]-w.box[1] for w in words)
    tol = max(2.0, min(5.0, h*0.38))
    center = lambda w: (w.box[1]+w.box[3])/2
    groups=[]
    for w in sorted(words,key=lambda w:(center(w),w.box[0])):
        if groups and abs(center(w)-median(center(t) for t in groups[-1])) <= tol:
            groups[-1].append(w)
        else:
            groups.append([w])
    return [Row(sorted(g,key=lambda w:w.box[0])) for g in groups]


def header(row):
    ts=row.tokens
    names=[t.text.lower().strip(':') for t in ts]
    def idx(*options):
        return next((i for i,n in enumerate(names) if n in options),None)
    d,q,p,a = idx('description'),idx('qty','quantity'),idx('price'),idx('amount','total')
    if None in (d,q,p,a) or not d<q<p<a or p==0 or names[p-1]!='unit':
        return None
    return {'description':ts[d].box[0], 'qty':ts[q].box[2], 'unit':ts[p].box[2], 'amount':ts[a].box[2],
            'discount':ts[idx('disc.','disc','discount')].box[2] if idx('disc.','disc','discount') is not None else None,
            'sku': d>0 and names[d-1] in ('item','sku','code')}


def extract_table(pages):
    items=[]
    for rows in pages:
        layout=None
        for row in rows:
            h=header(row)
            if h:
                layout=h; continue
            if not layout:
                continue
            if re.search(r'\b(subtotal|technical specifications|product details|terms and conditions|total price|freight|accepted by|notes|warranty|brand|model)\b',row.text,re.I):
                layout=None; continue
            # Assign numeric fields by right-edge proximity to their header.
            # Missing cells do not shift following fields to the left.
            desc=[]; values={}; used=set()
            anchors={k:layout[k] for k in ('qty','unit','amount','discount') if layout[k] is not None}
            for i,t in enumerate(row.tokens):
                if t.box[0] < layout['qty']-35:
                    desc.append(t)
                number=money_minor(t.text)
                if number is None:
                    continue
                k=min(anchors,key=lambda k:abs(t.box[2]-anchors[k]))
                if abs(t.box[2]-anchors[k])>25 or t.box[0]<layout['qty']-35:
                    continue
                # Prevent accepting an isolated price prefix or ambiguous duplicate.
                if k in values:
                    used.add(k)
                values[k]=integer(t.text) if k=='qty' else number
            for k in used:
                values[k]=None
            # Include description tokens only left of quantity, excluding SKU.
            if layout['sku']:
                desc=[t for t in desc if t.box[0]>=layout['description']-4]
            description=clean(' '.join(t.text for t in desc))
            # A line item needs a description and some observed numeric evidence.
            if description and any(values.get(k) is not None for k in ('qty','unit','amount')):
                items.append(dict(description=description,quantity=values.get('qty'),unit_price_minor=values.get('unit'),line_total_minor=values.get('amount')))
    return items
