# FairTender AI — Demonstration and integration acceptance runbook

## 1. Start or reuse the local service

Run from `ai/` in an activated Windows PowerShell virtual environment. Verify `git status`, Tesseract executable and English data. Do not reinstall the proven environment unnecessarily.

```powershell
& $env:TESSERACT_CMD --list-langs
Get-NetTCPConnection -LocalPort 8001 -State Listen -ErrorAction SilentlyContinue
```

If a listener exists, verify the process and use the matching token. Do not start another server or rotate an active shared token. If it is your stale Uvicorn process, identify its actual listening PID and command line before stopping it. Never stop an unidentified service.

Only when the port is free and for standalone use:

```powershell
$env:FAIRTENDER_AI_TOKEN = python -c "import secrets; print(secrets.token_urlsafe(32))"
$server = Start-Process -FilePath (Get-Command python).Source -ArgumentList "-m uvicorn src.api:app --host 127.0.0.1 --port 8001 --workers 1 --no-access-log" -PassThru
Start-Sleep -Seconds 3
Invoke-RestMethod -Uri http://127.0.0.1:8001/health
python -m scripts.smoke_api
```

For joint integration, replace token generation with the approved secure shared-secret provisioning; both processes must receive the same token before startup. The loopback addresses work only on the same host/network namespace. For separate machines use an approved private network and secure authenticated transport; do not expose the AI service publicly.

The smoke test expects the December 2026 fixture validity window. Outside that window, use fixed-date pytest tests, or clearly version separate current-date demo fixtures without changing archived experimental data.

## 2. Demonstrate five scenarios

Use the existing tracked fixtures in `datasets/`. In Swagger (`http://127.0.0.1:8001/docs`) authorize using the current token and use canonical UUIDs. Do not display or record the generated curl Authorization header. Prefer the smoke script during screen sharing.

| Fixture | Expected AI result during fixture validity | What it demonstrates |
|---|---|---|
| `demo/supplier_a.pdf` | 200 extracted, total 750000000 minor units | Native PDF text extraction, structured draft |
| `synthetic/qt_012_scanned.pdf` | 200 extracted | OCR fallback |
| `synthetic/qt_017_incorrect_total.pdf` | 200 needs_review, TOTAL_MISMATCH | Printed financial inconsistency retained |
| `synthetic/qt_024_missing_field.pdf` | 200 needs_review, REQUIRED_FIELD | Missing quantity is null |
| `demo/supplier_b.pdf` | 200 extracted, RAM 8 GB | AI does not determine tender eligibility |

The smoke script additionally verifies a corrupt PDF domain failure and unauthorized/invalid UUID HTTP errors. A valid AI draft is not approval. If demonstrating a winner, use only the team's agreed backend eligibility and ranking logic and actual verified end-to-end results.

## 3. Joint integration tests (pending actual execution)

Record date, backend commit, AI commit, fixture, HTTP status, returned schema/IDs, backend state and pass/fail. Use synthetic records only; do not expose credentials.

| Case | Expected acceptance criterion |
|---|---|
| Authorized digital PDF | Backend retrieves private bytes; AI result persisted as draft; IDs and schema match |
| Authorized scanned PDF | OCR draft returned and visible in supplier review |
| Wrong total | Original amount and validation errors preserved; final acceptance blocked until resolved |
| Missing field | Null preserved; no fabricated values; supplier review required |
| Corrupt PDF | HTTP 200 failed handled separately; no final submission |
| Wrong/missing service secret | HTTP 401 mapped to integration failure, not supplier error |
| Busy AI worker | 503 SERVICE_BUSY respected; bounded retry according to backend policy |
| AI unavailable or client timeout | Infrastructure error shown safely; no automatic approval or duplicate state mutation |
| Unauthorized supplier/tender | Backend rejects before forwarding private PDF |
| 8 GB fixture against agreed 16 GB minimum | AI extracts normally; backend alone enforces eligibility if rule is configured |
| Final submission | Backend validates corrected fields and actual Sri Lanka submission date; user confirmation required |

A separate two-machine run, Docker run or full UI-to-blockchain demonstration may require team coordination. None is marked passed in this runbook.

## 4. Presentation talking points

Problem: manual quotation entry is slow and error-prone. Mechanism: native PDF text when available, selective OCR for scanned pages, deterministic geometry-aware extraction, exact integer financial consistency checks, typed JSON draft, authenticated internal API. Evidence: 96.79% held-out field exact match (0/20 complete documents); 2.25% CER and 5.78% WER; 30/30 Q30 known validation outcomes; 138/138 automated tests; 40/40 measured HTTP requests. Digital mean 35.270 ms vs scanned 1119.605 ms (~31.74x). These are local repeated-fixture measurements, not production guarantees. Supplier review is required because missing values, annotation limitations and unfamiliar layouts remain possible.

## 5. Shutdown and release

When no teammate needs the local service, identify the listener and verify the command line, then stop only that Uvicorn process. Clear the session token with `Remove-Item Env:FAIRTENDER_AI_TOKEN` if no longer needed. Remove Swagger authorization and avoid retaining token-bearing screenshots. Archive the Phase 8 original experiment reports privately. No new algorithm changes are required for documentation delivery. If a defect requires a code change, record a new baseline, rerun regression/contract tests, and do not relabel old held-out measurements as evidence for the changed algorithm.
