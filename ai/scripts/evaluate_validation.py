"""Evaluate validation against independent Q30 fixture categories/manifest."""
import argparse
from collections import Counter
from datetime import date
import json
from pathlib import Path
from time import perf_counter
from uuid import uuid5, NAMESPACE_URL
from src.pipeline import process_quotation

ROOT=Path(__file__).resolve().parents[1]


def expected_cases(root=ROOT):
    base=root/'datasets'
    cases=[(base/'demo'/f'supplier_{letter}.pdf', 'ineligible' if letter=='b' else 'valid', None) for letter in 'abc']
    manifest=json.loads((base/'synthetic_manifest.json').read_text(encoding='utf-8-sig'))
    for entry in manifest:
        category=entry['category']
        issue=entry['expected_issue_field']
        expected=(issue,'TOTAL_MISMATCH' if category=='incorrect_total' else 'REQUIRED_FIELD') if issue else None
        cases.append((base/'synthetic'/(entry['id']+'.pdf'),category,expected))
    if len(cases)!=30 or len({p for p,_,_ in cases})!=30:
        raise ValueError('Expected 30 distinct Q30 fixtures.')
    return cases


def evaluate(root=ROOT):
    details=[]; start=perf_counter();counts=Counter()
    tender=uuid5(NAMESPACE_URL,'fairtender-validation-demo')
    for path,category,expected in expected_cases(root):
        r=process_quotation(path,uuid5(NAMESPACE_URL,path.name),tender,as_of=date(2026,12,2))
        actual={(e.field,e.code) for e in r.validation_errors}
        target='needs_review' if expected else 'extracted'
        if r.extraction_status=='failed': counts['failures']+=1
        elif expected: counts['tp' if r.extraction_status=='needs_review' else 'fn']+=1
        else: counts['fp' if r.extraction_status=='needs_review' else 'tn']+=1
        exact=r.extraction_status==target and actual==({expected} if expected else set())
        details.append(dict(document=path.name,category=category,expected_status=target,actual_status=r.extraction_status,expected_issue=expected,actual_issues=sorted(actual),exact=exact))
        print(f'{path.name}: {r.extraction_status} | {"PASS" if exact else "FAIL"}')
    tp,tn,fp,fn=(counts[k] for k in ('tp','tn','fp','fn'))
    precision=tp/(tp+fp) if tp+fp else None; recall=tp/(tp+fn) if tp+fn else None
    report=dict(documents=len(details),exact_cases=sum(d['exact'] for d in details),failures=counts['failures'],tp=tp,tn=tn,fp=fp,fn=fn,precision=precision,recall=recall,seconds=round(perf_counter()-start,2),details=details)
    print(f'Documents: {report["documents"]} | exact cases: {report["exact_cases"]} | failures: {report["failures"]}')
    print(f'TP={tp} TN={tn} FP={fp} FN={fn} | precision={precision} recall={recall} | seconds={report["seconds"]}')
    return report


def main():
    p=argparse.ArgumentParser(description=__doc__);p.add_argument('--output',type=Path);a=p.parse_args()
    r=evaluate()
    if a.output:
        a.output.parent.mkdir(parents=True,exist_ok=True);a.output.write_text(json.dumps(r,indent=2),encoding='utf-8')
    return int(r['exact_cases']!=r['documents'])

if __name__=='__main__': raise SystemExit(main())
