"""Sequential loopback HTTP benchmark on known Q30 PDFs; no secrets or response bodies recorded."""
from __future__ import annotations

import argparse
import hashlib
import json
import math
import os
import statistics
import threading
from collections import Counter
from datetime import date, datetime, timedelta, timezone
from pathlib import Path
from time import perf_counter
from uuid import uuid4

import httpx

ROOT = Path(__file__).resolve().parents[1]
BASE = 'http://127.0.0.1:8001'
CASES = {
    'digital': ('demo/supplier_a.pdf', 750000000),
    'scanned': ('synthetic/qt_012_scanned.pdf', 890400000),
}


def latency_stats(values):
    """Milliseconds, nearest-rank P95. Empty groups have no estimates."""
    if not values:
        return None
    ordered = sorted(values)
    return {k: round(v, 3) for k, v in {
        'mean_ms': statistics.mean(ordered), 'median_ms': statistics.median(ordered),
        'p95_ms': ordered[math.ceil(.95 * len(ordered)) - 1],
        'min_ms': ordered[0], 'max_ms': ordered[-1],
    }.items()}


class ResourceSampler:
    """Optional sampled RSS and CPU of local server PID and descendants.

    RSS can double-count shared pages. CPU is in logical-core percent units;
    brief/vanished processes may be missed. No client resource use included.
    """
    def __init__(self, pid, interval=.1):
        import psutil
        self.psutil = psutil
        self.root = psutil.Process(pid)
        self.interval = interval
        self.stop_event = threading.Event()
        self.samples = []
        self.processes = {}
        self.thread = threading.Thread(target=self._run, daemon=True)
        # Check supplied PID really owns the service's listening socket, if visible.
        ports = self.root.net_connections(kind='tcp')
        if not any(c.status == psutil.CONN_LISTEN and c.laddr.port == 8001 for c in ports):
            raise ValueError('PID must own the local port 8001 listener (one Uvicorn worker).')

    def _sample(self):
        p = self.psutil
        try:
            tree = [self.root, *self.root.children(recursive=True)]
        except (p.NoSuchProcess, p.AccessDenied):
            return
        rss = 0
        cpu = 0.0
        valid_cpu = False
        current = {}
        for proc in tree:
            try:
                key = (proc.pid, proc.create_time())
                previous = self.processes.get(key)
                obj = previous or proc
                rss += obj.memory_info().rss
                measured = obj.cpu_percent(interval=None)
                if previous is not None:
                    cpu += measured
                    valid_cpu = True
                current[key] = obj
            except (p.NoSuchProcess, p.AccessDenied):
                continue
        self.processes = current
        if current:
            self.samples.append((rss / 2**20, cpu if valid_cpu else None))

    def _run(self):
        while not self.stop_event.is_set():
            self._sample()
            self.stop_event.wait(self.interval)

    def __enter__(self):
        self.thread.start()
        return self

    def __exit__(self, *exc):
        self.stop_event.set()
        self.thread.join()

    def report(self):
        cpus = [c for _, c in self.samples if c is not None]
        return {'pid': self.root.pid, 'interval_seconds': self.interval,
                'samples': len(self.samples), 'cpu_samples': len(cpus),
                'peak_sampled_tree_rss_mib': round(max((r for r, _ in self.samples), default=0), 3) if self.samples else None,
                'mean_sampled_tree_cpu_percent': round(statistics.mean(cpus), 3) if cpus else None,
                'peak_sampled_tree_cpu_percent': round(max(cpus), 3) if cpus else None,
                'note': 'Sampled process-tree RSS sum (not unique memory); CPU percent may exceed 100 across cores. Short-lived children may be missed.'}


def check_response(result, q, t, total):
    return (result.get('schema_version') == '1.0' and result.get('quotation_id') == q
            and result.get('tender_id') == t and result.get('extraction_status') == 'extracted'
            and result.get('currency') == 'LKR' and result.get('total_price_minor') == total
            and result.get('validation_errors') == [])


def request_one(client, token, payload, total):
    q, t = str(uuid4()), str(uuid4())
    start = perf_counter()
    code = None
    try:
        r = client.post('/api/v1/extract', headers={'Authorization': 'Bearer ' + token},
                        data={'quotation_id': q, 'tender_id': t},
                        files={'file': ('quotation.pdf', payload, 'application/pdf')})
        code = r.status_code
        ok = code == 200 and check_response(r.json(), q, t, total)
        outcome = 'ok' if ok else 'unexpected_response'
    except httpx.RequestError as exc:
        outcome = type(exc).__name__
    except (ValueError, TypeError, AttributeError):
        outcome = 'invalid_response'
    return {'http_status': code, 'outcome': outcome, 'latency_ms': round((perf_counter()-start)*1000, 3)}


def summarize(rows):
    successful = [r['latency_ms'] for r in rows if r['outcome'] == 'ok']
    return {'attempted': len(rows), 'succeeded': len(successful), 'failed': len(rows)-len(successful),
            'latency_successful': latency_stats(successful), 'outcomes': dict(Counter(r['outcome'] for r in rows))}


def main():
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument('--repetitions', type=int, default=20, help='Measured requests per fixture after warm-up')
    p.add_argument('--server-pid', type=int, help='Optional local Uvicorn PID; requires psutil')
    p.add_argument('--output', type=Path, required=True)
    args = p.parse_args()
    if not 1 <= args.repetitions <= 100:
        p.error('repetitions must be 1..100')
    token = os.environ.get('FAIRTENDER_AI_TOKEN')
    if not token:
        p.error('Set FAIRTENDER_AI_TOKEN in this terminal (never print it).')
    today = datetime.now(timezone(timedelta(hours=5, minutes=30))).date()
    if not date(2026,12,1) <= today <= date(2026,12,31):
        p.error('Fixtures valid only in December 2026; use a separately documented fixed-date experiment outside that window.')
    if args.output.exists():
        p.error('Output exists; use a new filename to preserve earlier results.')
    payloads = {k: ((ROOT/'datasets'/name).read_bytes(), total) for k,(name,total) in CASES.items()}
    sampler = None
    if args.server_pid is not None:
        try:
            sampler = ResourceSampler(args.server_pid)
        except Exception as exc:
            p.error(f'Resource sampling unavailable ({type(exc).__name__}); verify server PID and psutil or omit --server-pid.')
    from contextlib import nullcontext
    rows = []
    warmup = []
    with httpx.Client(base_url=BASE, timeout=120, trust_env=False) as client:
        health = client.get('/health')
        if health.status_code != 200 or health.json().get('status') != 'ok':
            p.error('Health check failed')
        for category, (payload,total) in payloads.items():
            row = {'category':category, **request_one(client,token,payload,total)}
            warmup.append(row)
            print('Warm-up', category, row['outcome'], flush=True)
        if any(r['outcome'] != 'ok' for r in warmup):
            p.error('Warm-up failed; do not benchmark an unhealthy or misconfigured service.')
        with sampler if sampler else nullcontext():
            start = perf_counter()
            for i in range(args.repetitions):
                for category,(payload,total) in payloads.items():
                    row = {'category':category, 'iteration':i+1, **request_one(client,token,payload,total)}
                    rows.append(row)
                    print(f'{i+1}/{args.repetitions} {category}: {row["outcome"]} | {row["latency_ms"]:.3f} ms', flush=True)
            elapsed = perf_counter()-start
    groups = {k: summarize([r for r in rows if r['category']==k]) for k in CASES}
    overall = summarize(rows)
    report = {'schema_version':'1.0', 'base_url':BASE, 'reference_date':str(today),
              'repetitions_per_fixture':args.repetitions, 'warmup':warmup,
              'fixtures':{k:{'path':CASES[k][0], 'bytes':len(v[0]), 'sha256':hashlib.sha256(v[0]).hexdigest()} for k,v in payloads.items()},
              'groups':groups, 'overall':overall, 'measured_wall_seconds':round(elapsed,3),
              'successful_requests_per_second':round(overall['succeeded']/elapsed,3),
              'resources':sampler.report() if sampler else None, 'requests':rows,
              'method':'Sequential, alternating two fixed PDFs; warm-up excluded. HTTP latency includes request/response and processing; P95 nearest rank; success-only latency, all attempts in throughput wall time.'}
    args.output.parent.mkdir(parents=True,exist_ok=True)
    with args.output.open('x',encoding='utf-8') as f:json.dump(report,f,indent=2)
    print(json.dumps({k:report[k] for k in ('groups','overall','measured_wall_seconds','successful_requests_per_second','resources')},indent=2))
    print('Report:',args.output)
    return int(overall['failed']>0)


if __name__ == '__main__':
    raise SystemExit(main())
