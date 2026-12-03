# FairTender AI — Archived Phase 8 evaluation protocol

## Scope and frozen implementation

Implementation baseline: `1a6276e` on `feature/ai` (Phase 7 standalone HTTP service).
No changes to schema, OCR configuration, extraction or validation rules during this evaluation.
Record the exact commit and input hashes using `scripts.final_evaluation prepare` before inspecting held-out scores.
This is the protocol used before observing test results. The completed Windows measurements are in [final_evaluation.md](final_evaluation.md). Do not rerun summarize against the original manifest after changing commits: the manifest intentionally checks the original snapshot. Preserve the original private report directory.

## Experimental design

| Experiment | Data | Status at protocol creation (historical) |
|---|---|---|
| OCR | Seed-42 final 20 images of 100 invoice OCR samples | Pending |
| Quotation extraction | External test subset of 20 PDFs | Pending |
| Validation | 30 known FairTender-Q30 development fixtures | Previously 30/30; repeat |
| API performance | 20 digital + 20 scanned requests; 1 warm-up per fixture | Pending |
| Regression | 127 existing tests + 11 reporting/benchmark tests | Pending Windows run |

The OCR evaluator uses PSM 6, grayscale preprocessing, English and the established defaults. Its reference text is upstream OCR text, not manually verified transcription. The PDF OCR path uses 300 DPI, while invoice images are evaluated directly.
The extraction evaluator scores the internal structured draft, not the currency-restricted API response. It keeps the original external scoring rules (non-null reference fields, ordered items, corpus-specific dollar-sign normalization). The denominator can include missing/wrong/spurious evaluated fields, and excludes documents where extraction itself fails. Discount annotations may encode unprinted information. Report failures separately; document exact match uses all 20 attempts.

## Procedure

From `ai/`, use a single new ignored output directory per evaluation:

```powershell
$run = "datasets/external/phase8_$(Get-Date -Format yyyyMMdd_HHmmss)"
python -m scripts.verify_datasets
python -m pytest tests/ -q
python -m scripts.final_evaluation prepare --report-dir $run
python -m scripts.evaluate_ocr --split test --psm 6 --preprocessing gray --output "$run/ocr_test.json"
python -m scripts.evaluate_extraction --split test --output "$run/quotation_test.json"
python -m scripts.evaluate_validation --output "$run/validation_q30.json"
```

Before running the API benchmark, use the existing local Uvicorn server with the same frozen source and one worker; verify health and token, and avoid other simultaneous requests. No token or request content is logged in the benchmark output. The live test fixtures are valid 2026-12-01 through 2026-12-31. The date used by the server must fall within this interval.

```powershell
$apiPid = (Get-NetTCPConnection -LocalPort 8001 -State Listen | Select-Object -First 1).OwningProcess
python -m scripts.benchmark_api --repetitions 20 --server-pid $apiPid --output "$run/api_benchmark.json"
python -m scripts.final_evaluation summarize --report-dir $run
```

Optional resource collection requires `psutil` and a PID that owns the local TCP 8001 listener. If unavailable, omit `--server-pid`, record resource metrics as not measured and do not invent values. Use a fresh filename or output directory if repeating an experiment. Preserve partial/failed reports rather than silently replacing them. If an evaluator returns nonzero, inspect its output and report the failure before claiming acceptance.

The manifest checks input counts, disjoint quotation IDs, OCR split IDs and SHA-256 digests of local datasets and relevant source files. Prior full development reports are checked when found in `datasets/external/`. This checks local membership, not whether documents were ever viewed or whether upstream datasets are globally independent. The summary rechecks the snapshot; do not commit the new scripts or edit tracked files between preparation and summarization. The server itself must be restarted from the frozen code if its source may differ. Generated JSON reports remain local/ignored.

## Metrics

- CER = sum of character edit distances / sum of reference characters on successful OCR samples; WER analogous at word level. Errors can exceed 100% when insertions dominate.
- Field exact match = correct evaluated fields / total evaluated fields; document exact match = exact documents / 20 attempted PDFs.
- Validation precision = TP/(TP+FP); recall = TP/(TP+FN); F1 = harmonic mean. A processing failure is separately counted. Exact case accuracy uses all 30 attempts.
- API latency is elapsed client wall-clock time per HTTP request, with response parsing and selected response checks, excluding file disk reads and warm-up. P95 uses the nearest-rank definition, and success-only latency is reported alongside failed attempts. Throughput = successful requests / measured wall time (includes failed attempts and loop overhead).
- Resource use: 100 ms sampled process-tree RSS sum (shared pages may be counted more than once), CPU percent across logical cores (may exceed 100%), excluding the client; short-lived processes may be missed. Approximate sampled maximum, not exact process peak. Sampling adds overhead. Use a separate unsampled run if comparing pure latency.

## Previously verified Windows results (development, not held-out)

| Metric | Result |
|---|---:|
| OCR dev micro CER / WER | 2.07% / 5.93% |
| OCR validation micro CER / WER | 2.02% / 5.93% |
| Custom Q30 field exact match | 690/690 (100%) |
| External train field exact match | 1310/1380 (94.93%) |
| External iterative validation field exact match | 402/424 (94.81%) |
| External iterative validation document exact match | 1/20 (5%) |
| Q30 exact validation cases | 30/30 |
| Q30 defect precision / recall | 1.00 / 1.00 |
| Phase 7 regression | 127/127 |
| Phase 7 HTTP smoke tests | 8/8 |

## Final Windows results

See [final_evaluation.md](final_evaluation.md) for the measured values and hardware configuration. The original snapshot and reports were generated in `datasets/external/phase8_20261203_120635/`. Keep them private and unchanged.

## Interpretation and limitations

The held-out subsets were reserved during development; no tuning should follow their evaluation if retaining independent-test claims. If changes are essential, retain the original results and designate a fresh independent set for evaluating changed rules. Dataset layouts and issuer diversity are limited, and references may contain values absent from the printed documents. Do not equate extraction exact match with financial validity, or either with supplier authentication, tender eligibility, or winner selection.

The API test repeats two known documents sequentially on loopback after warm-up. This measures warm local service behavior, not real-world file diversity, WAN latency, concurrent-load capacity, or full backend integration. The resource sampler is approximate, and Windows and Linux results are not interchangeable. Docker build/run and Member 2 actual integration remain separate tasks. No production SLA or comprehensive security guarantee follows from these tests.
