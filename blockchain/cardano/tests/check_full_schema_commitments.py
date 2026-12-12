"""Compare synthetic full-schema fixtures against the selected backend's actual hashing module."""
import argparse
import json
import sys
from pathlib import Path

parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument('--backend-dir', type=Path, required=True)
args = parser.parse_args()
backend = args.backend_dir.resolve()
if not (backend / 'app/core/commitments.py').is_file():
    raise SystemExit('Backend commitment module missing')
sys.path.insert(0, str(backend))
from app.core.commitments import canonical, commitment, frozen_bid_set

def require(condition, message):
    if not condition:
        raise RuntimeError(message)

vectors = json.loads((Path(__file__).parent / 'fixtures/full_schema_commitment_vectors.json').read_text(encoding='utf-8'))['vectors']
for v in vectors:
    require(canonical(['FairTender/v1', v['kind'], v['salt'], v['payload']]) == v['canonical'], v['name']+' bytes mismatch')
    require(commitment(v['kind'], v['payload'], v['salt']) == v['sha256'], v['name']+' digest mismatch')
    print('PASS:', v['name'])
r, a, b, c, f = vectors
for v in (a, b, c):
    require(v['payload']['rule_commitment'] == r['sha256'], 'Rule binding fixture mismatch')
require(f['payload']['bids'] == [{'bid_id':v['payload']['bid_id'],'bid_commitment':v['sha256']} for v in (a,b,c)], 'Frozen fixture membership mismatch')
require(frozen_bid_set(f['payload']['tender_id'], list(reversed(f['payload']['bids'])), f['salt']) == f['sha256'], 'Frozen ordering mismatch')
print('PASS: frozen ordering and accepted membership')
require(frozen_bid_set(f['payload']['tender_id'], f['payload']['bids'][:2], f['salt']) != f['sha256'], 'Omission not detected')
print('PASS: omitted bid changes digest')
p=json.loads(json.dumps(a['payload']));p['total_price_minor']+=2;p['subtotal_minor']+=2;p['items'][0]['unit_price_minor']+=1;p['items'][0]['line_total_minor']+=2
require(commitment('bid',p,a['salt']) != a['sha256'], 'Price change not detected')
print('PASS: modified price changes digest')
print('SUCCESS: 8/8 full-schema fixture checks')
