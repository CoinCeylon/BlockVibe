## Final Experimental Results — December 3, 2026

### Experimental Configuration

- Frozen implementation: 1a6276e418bce90eeb1d47b0ef0b22adc5bd5129
- Operating system: Windows
- Python: 3.12.2
- Schema version: 1.0
- OCR engine: Tesseract
- OCR preprocessing: Grayscale
- OCR page segmentation mode: 6
- API server: Uvicorn, one worker
- API connection: Local loopback
- Recorded input hashes: 677
- Experiment identifier: phase8_20261203_120635
### Benchmark Hardware

- Processor: 13th Gen Intel Core i5-1335U
- Physical CPU cores: 10
- Logical processors: 12
- System-reported physical memory: 7.72 GiB
- Operating system: Windows
- Execution environment: Python 3.12.2 virtual environment
- API server: Uvicorn with a single worker
- Network environment: Local loopback (127.0.0.1)
### 1. Held-Out OCR Evaluation

| Metric | Result |
|---|---:|
| Attempted images | 20 |
| Successfully processed | 20 |
| Failed images | 0 |
| Character edit operations | 373 |
| Reference characters | 16,586 |
| Word edit operations | 163 |
| Reference words | 2,820 |
| Micro CER | 2.25% |
| Micro WER | 5.78% |
| Total evaluation time | 14.152 s |

### 2. Held-Out Quotation Extraction

| Metric | Result |
|---|---:|
| Attempted quotations | 20 |
| Processing failures | 0 |
| Correct evaluated fields | 1,026 |
| Total evaluated fields | 1,060 |
| Field exact match | 96.79% |
| Document exact match | 0/20 |
| Missing evaluated values | 34 |
| Wrong evaluated values | 0 |
| Total evaluation time | 0.476 s |

All 215 line-item descriptions, quantities, unit prices and line totals matched their reference annotations.

Missing values consisted of 20 discounts, 10 tax amounts, two quotation dates and two validity dates.

The extraction benchmark evaluates the internal structured draft against non-null external annotations. It does not establish production support for foreign currencies.

### 3. Financial Validation

The FairTender-Q30 development-fixture benchmark produced:

- Exact validation cases: 30/30
- True positives: 10
- True negatives: 20
- False positives: 0
- False negatives: 0
- Accuracy: 100%
- Precision: 100%
- Recall: 100%
- F1-score: 1.00
- Execution time: 6.37 seconds

These results measure predefined financial and completeness defects, not real-world procurement fraud or tender eligibility.

### 4. API Performance

The benchmark used 20 sequential measured requests per fixture, following one warm-up request for each fixture.

| Metric | Digital PDF | Scanned PDF |
|---|---:|---:|
| Successful requests | 20/20 | 20/20 |
| Mean latency (ms) | 35.270 | 1119.605 |
| Median latency (ms) | 29.883 | 1129.521 |
| P95 latency (ms) | 53.333 | 1255.806 |
| Minimum latency (ms) | 19.405 | 950.836 |
| Maximum observed latency (ms) | 105.657 | 1384.267 |

Overall successful requests: 40/40.

Measured wall-clock duration: 23.107 seconds.

Sequential throughput: 1.731 successful requests per second.

The scanned fixture exhibited approximately 31.74 times the mean response latency of the digital fixture, supporting selective OCR routing as an architectural optimization.

### 5. Resource Utilization

| Metric | Result |
|---|---:|
| Target sampling interval | 100 ms |
| Resource samples | 200 |
| CPU samples | 199 |
| Peak sampled process-tree RSS | 368.938 MiB |
| Mean sampled process-tree CPU | 89.522% |
| Peak sampled process-tree CPU | 172.0% |

Process-tree RSS may count shared memory more than once. Short-lived child processes and brief resource peaks may be missed. Process-level CPU usage can exceed 100% on multicore systems.

### 6. Regression Testing

- New evaluation utility tests: 11/11 passed
- Complete regression suite: 138/138 passed
- Complete test execution time: 18.47 seconds
- Known dependency warnings: One Starlette TestClient deprecation warning

### 7. Limitations

- Upstream OCR reference text has not been independently verified.
- External extraction scoring is annotation-dependent, and some discount annotations may represent implicit amounts.
- No external test document achieved complete exact match.
- The external field score is micro-averaged and weighted toward documents containing more line items.
- Q30 and repeated API fixtures are development data.
- API latency measurements describe a warm, local, sequential workload using two synthetic fixtures.
- Maximum observed latency is not a guaranteed worst-case processing time.
- Resource measurements are sampled estimates.
- Actual backend integration and Docker deployment remain unverified.

### Conclusion

The frozen FairTender AI implementation successfully completed the planned Phase 8 experiments without modifying the extraction rules after held-out evaluation.

The results support its intended use as a quotation extraction and validation assistant with mandatory supplier review and authoritative backend validation. They do not establish autonomous procurement decision-making, comprehensive security assurance or production-scale performance.