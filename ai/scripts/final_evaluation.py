"""Record frozen evaluation inputs, then summarize the unchanged evaluator reports."""
from __future__ import annotations

import argparse
import hashlib
import json
import platform
import subprocess
from importlib.metadata import version, PackageNotFoundError
from pathlib import Path
from datetime import datetime, timezone

ROOT = Path(__file__).resolve().parents[1]


def load(path):
    return json.loads(path.read_text(encoding='utf-8-sig'))


def write_new(path, obj):
    path.parent.mkdir(parents=True, exist_ok=True)
    with path.open('x', encoding='utf-8') as f:
        json.dump(obj, f, indent=2)


def git(*args):
    return subprocess.check_output(['git', *args], cwd=ROOT, text=True).strip()


def snapshot():
    from scripts.evaluate_ocr import select_split
    data = ROOT/'datasets'
    invoice = data/'external/invoice_ocr'
    images = sorted(p for p in (invoice/'images').iterdir() if p.is_file() and p.suffix.lower() in {'.jpg','.jpeg','.png','.tif','.tiff'})
    if len(images) != 100 or len({p.stem for p in images}) != 100:
        raise ValueError('Expected 100 unique invoice image IDs.')
    ocr_ids = {s:[p.stem for p in select_split(images,s)] for s in ('dev','validation','test')}
    quote_ids = {}
    paths = list(images)
    for img in images:
        paths += [invoice/'annotations'/f'{img.stem}.json', invoice/'text'/f'{img.stem}.txt']
    for split,n in [('train',60),('validation',20),('test',20)]:
        base = data/'external/company_documents'/split
        pdfs = sorted((base/'pdfs').glob('*.pdf'))
        if len(pdfs) != n:
            raise ValueError(f'Expected {n} quotation PDFs in {split}.')
        quote_ids[split] = [p.name for p in pdfs]
        for pdf in pdfs:
            paths += [pdf, base/'annotations'/f'{pdf.stem}.json',base/'text'/f'{pdf.stem}.txt']
    if len(set(sum(quote_ids.values(),[]))) != 100:
        raise ValueError('Quotation IDs overlap across splits.')
    for folder,n in [('demo',3),('synthetic',27)]:
        pdfs = sorted((data/folder).glob('*.pdf'))
        if len(pdfs) != n: raise ValueError(f'Expected {n} custom PDFs in {folder}.')
        for pdf in pdfs: paths += [pdf,data/'annotations'/folder/f'{pdf.stem}.json']
    paths += [data/'synthetic_manifest.json', ROOT/'requirements.txt']
    paths += list((ROOT/'src').glob('*.py'))
    paths += [ROOT/'scripts'/name for name in ('evaluate_ocr.py','evaluate_extraction.py','evaluate_validation.py','benchmark_api.py','final_evaluation.py')]
    hashes = {p.relative_to(ROOT).as_posix():hashlib.sha256(p.read_bytes()).hexdigest() for p in sorted(set(paths))}
    versions = {}
    for package in ('pymupdf','pytesseract','opencv-python','pillow','pydantic','fastapi','starlette','uvicorn','python-multipart','httpx','anyio','psutil','pytest'):
        try: versions[package] = version(package)
        except PackageNotFoundError: versions[package] = None
    from src.ocr_engine import OCRConfig
    config = OCRConfig()
    if (config.psm,config.preprocessing,config.language,config.dpi) != (6,'gray','eng',300):
        raise ValueError('Frozen OCR defaults do not match verified PSM6/gray/eng/300 DPI settings.')
    import pytesseract
    if git('diff','HEAD','--name-only'):
        raise ValueError('Tracked files differ from HEAD; freeze the verified implementation before evaluation.')
    return {'commit':git('rev-parse','HEAD'),'python':platform.python_version(), 'platform':platform.platform(),
            'processor':platform.processor(), 'logical_cpus':__import__('os').cpu_count(),
            'packages':versions,'tesseract':str(pytesseract.get_tesseract_version()),
            'ocr_config':{'psm':6,'preprocessing':'gray','language':'eng','dpi':300,'split_seed':42},
            'ocr_ids':ocr_ids,'quotation_ids':quote_ids,'sha256':hashes}


def check_prior_membership(manifest):
    """Compare any locally retained full development reports against frozen IDs."""
    checked = []
    external = ROOT/'datasets/external'
    for path in sorted(external.glob('*.json')):
        try:
            r = load(path)
        except (ValueError, OSError):
            continue
        if not isinstance(r, dict):
            continue
        split = r.get('split')
        if split in ('dev','validation') and isinstance(r.get('selected_ids'), list):
            expected = manifest['ocr_ids'][split]
            if r.get('attempted') == len(expected):
                require(r['selected_ids'] == expected, f'Prior full OCR split membership differs: {path.name}')
                checked.append(path.name)
        if split in ('train','validation') and isinstance(r.get('details'), list) and 'field_exact_match' in r:
            expected = manifest['quotation_ids'][split]
            if r.get('documents') == len(expected):
                require(sorted(d['document'] for d in r['details']) == sorted(expected), f'Prior full quotation split membership differs: {path.name}')
                checked.append(path.name)
    return checked


def require(condition,message):
    if not condition:raise ValueError(message)


def metric_summary(manifest,ocr,quote,q30,api):
    require(ocr['split']=='test' and ocr['attempted']==20 and ocr['dataset_count']==100,'OCR report is not the full held-out split.')
    require(ocr['selected_ids']==manifest['ocr_ids']['test'],'OCR test IDs differ from snapshot.')
    require(ocr['config']=={'psm':6,'preprocessing':'gray','language':'eng'},'OCR configuration mismatch.')
    require(ocr['succeeded']+ocr['failed']==20,'OCR outcome counts inconsistent.')
    require(quote['split']=='test' and quote['documents']==20,'Quotation report is not the full test split.')
    require(sorted(d['document'] for d in quote['details'])==sorted(manifest['quotation_ids']['test']),'Quotation IDs differ from snapshot.')
    require(q30['documents']==30 and len(q30['details'])==30,'Validation report is not full Q30.')
    require(q30['tp']+q30['fn']+q30['tn']+q30['fp']+q30['failures']==30,'Validation counts inconsistent.')
    require(api['repetitions_per_fixture']==20 and set(api['groups'])=={'digital','scanned'},'Expected 20 measured API requests per fixture.')
    for category,group in api['groups'].items():
        require(group['attempted']==20 and group['succeeded']+group['failed']==20,'API group counts inconsistent.')
        require(api['fixtures'][category]['sha256']==manifest['sha256']['datasets/'+api['fixtures'][category]['path']],'API fixture hash mismatch.')
    require(api['overall']['attempted']==40 and api['overall']['succeeded']+api['overall']['failed']==40,'API outcome counts inconsistent.')
    counts=quote['counts']; correct=counts.get('correct',0); denom=sum(counts.values())
    require(0 <= quote['exact_documents'] <= 20-quote['failures'], 'Invalid exact-document count.')
    require((denom == 0 and quote['field_exact_match'] is None) or (denom > 0 and abs(quote['field_exact_match']-correct/denom) < 1e-9), 'Field score does not match counts.')
    require(sum(g['succeeded'] for g in api['groups'].values()) == api['overall']['succeeded'], 'API group success count differs from overall.')
    p,r=q30['precision'],q30['recall']
    f1=2*p*r/(p+r) if p is not None and r is not None and p+r else (0.0 if p is not None and r is not None else None)
    return {'frozen_commit':manifest['commit'], 'ocr':{'attempted':20,'succeeded':ocr['succeeded'],'failed':ocr['failed'],'micro_cer':ocr['micro_cer'],'micro_wer':ocr['micro_wer'],'char_errors':ocr['char_errors'],'ref_chars':ocr['ref_chars'],'word_errors':ocr['word_errors'],'ref_words':ocr['ref_words'],'seconds':ocr['total_seconds']},
            'quotation':{'attempted':20,'failed':quote['failures'],'exact_documents':quote['exact_documents'],'document_exact_match_all_attempts':quote['exact_documents']/20,'correct_fields':correct,'evaluated_fields':denom,'field_exact_match':quote['field_exact_match'],'outcomes':counts,'per_field':quote['per_field'],'seconds':quote['seconds']},
            'validation_q30':{**{k:q30[k] for k in ('documents','exact_cases','failures','tp','tn','fp','fn','precision','recall','seconds')},'exact_case_accuracy':q30['exact_cases']/30,'f1_among_classified':f1},
            'api':{k:api[k] for k in ('groups','overall','measured_wall_seconds','successful_requests_per_second','resources')},
            'limitations':['OCR upstream reference is not manually verified. OCR and field metrics exclude failed documents; report failures separately.', 'External scoring uses non-null annotations and internal draft, not LKR-only API; discount may be implicit; document exact match uses all attempts.', 'Q30 and repeated API fixtures are development data, not independent real-world tests.', 'API local sequential warm-service benchmark; no concurrent load claim. Resource samples are approximate.', 'Backend integration and Docker verification not established by these experiments.']}


def main():
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument('mode',choices=['prepare','summarize'])
    p.add_argument('--report-dir',type=Path,required=True)
    a=p.parse_args(); directory=a.report_dir
    current=snapshot()
    manifest_path=directory/'manifest.json'
    if a.mode=='prepare':
        checked=check_prior_membership(current)
        write_new(manifest_path,{'recorded_utc':datetime.now(timezone.utc).isoformat(),'prior_full_reports_checked':checked,**current})
        print('Prior full reports checked:', checked or 'None found; historical split membership not independently checked.')
        print('Frozen commit:',current['commit'])
        print('OCR split counts:',{k:len(v) for k,v in current['ocr_ids'].items()})
        print('Quotation split counts:',{k:len(v) for k,v in current['quotation_ids'].items()})
        print('Input hashes:',len(current['sha256']))
        print('Snapshot:',manifest_path)
    else:
        m=load(manifest_path)
        require(all(m.get(k)==v for k,v in current.items()),'Frozen inputs or environment changed; preserve reports and investigate before summarizing.')
        result=metric_summary(m,load(directory/'ocr_test.json'),load(directory/'quotation_test.json'),load(directory/'validation_q30.json'),load(directory/'api_benchmark.json'))
        write_new(directory/'summary.json',result)
        print(json.dumps(result,indent=2))
        print('Summary:',directory/'summary.json')


if __name__=='__main__':main()
