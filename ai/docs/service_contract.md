# FairTender AI — Internal API contract and operations

## Contract (approved by Member 2)

Base URL for local development: `http://127.0.0.1:8001`.

`GET /health` returns HTTP 200 and `{"status":"ok","service":"fairtender-ai","schema_version":"1.0"}` when the token is configured. A missing or invalid configured token returns 503 and `status: not_ready`. This is a configuration/liveness check, not proof that Tesseract and every dependency are operational.

`POST /api/v1/extract` requires `Authorization: Bearer <service token>` and `multipart/form-data` containing exactly one file and two string fields:

| Field | Type | Meaning |
|---|---|---|
| file | PDF file, part media type application/pdf | Quotation document |
| quotation_id | UUID string | Backend-assigned quotation identifier |
| tender_id | UUID string | Backend-assigned tender identifier |

Let the HTTP client generate the multipart boundary. Do not pass supplier identity or reference date as client fields. The API supplies the current Sri Lanka date (UTC+05:30) to the Phase 6 validator. Member 2 approved endpoint and extraction-date policy. Final validity is checked by the backend at actual submission using the Asia/Colombo business date. Do not compare to the tender deadline unless explicitly agreed. The detailed completeness policy still needs confirmation. No client-controlled reference-date override is permitted. Tests inject a fixed reference date through the Python factory only.

### HTTP response semantics

A successfully admitted and parsed request returns HTTP 200 with the approved `QuotationExtractionResponse` schema version 1.0. Examine `extraction_status`:

- `extracted`: supported completeness and consistency checks passed; supplier confirmation still required.
- `needs_review`: missing/inconsistent fields or warnings; do not silently repair.
- `failed`: recognized PDF/OCR processing failure or no usable core fields. A corrupt PDF with a valid `%PDF-` prefix may return this domain status.

A request rejected before pipeline completion or encountering an unexpected server error returns a separate HTTP error body `{"detail":{"code":"...","message":"..."}}` for the endpoint errors below. Do not deserialize these into the quotation response schema.

| HTTP | Example code / condition |
|---|---|
| 400 | INVALID_MULTIPART, INVALID_PDF_SIGNATURE, INVALID_CONTENT_LENGTH |
| 401 | UNAUTHORIZED (WWW-Authenticate: Bearer) |
| 408 | UPLOAD_TIMEOUT |
| 413 | REQUEST_TOO_LARGE, PDF_TOO_LARGE |
| 415 | UNSUPPORTED_MEDIA_TYPE, UNSUPPORTED_FILE_TYPE |
| 422 | INVALID_FIELDS, INVALID_UUID |
| 500 | INTERNAL_ERROR (unexpected processing exception) |
| 503 | SERVICE_NOT_CONFIGURED, SERVICE_BUSY (Retry-After: 2 for busy) |

Malformed multipart with excess parts may be rejected as 400 before field validation. Generic server/router responses outside this endpoint may have different bodies. The UUIDs identify records but do not authenticate the supplier or prove tender membership. The main backend must enforce that association, authorization, persistence, idempotency, review and procurement policy. Never place the service token in frontend code or source control. Keep the service private; use TLS on nonlocal links. The service does not persist quotations; multipart parsing may use temporary files which are closed after normal processing.

## Limits and deployment assumptions

- 20 MiB PDF, 20 MiB + 64 KiB total multipart body, enforced against actual received bytes even without Content-Length.
- One active extraction (including upload) per Uvicorn worker; concurrent admitted requests receive 503 rather than queue without bounds. Run one worker per container for MVP. PDF/OCR work is offloaded from the event loop; PyMuPDF processing must not occur concurrently in the same process.
- 30-second body receive deadline; not a total processing deadline. The existing PDF extractor limits pages to 50 and OCR limits raster pixels and has a 30-second per-page Tesseract timeout. There is no hard whole-document CPU/time/memory isolation or malware scan. A PDF signature and media type are not proof of safety. Do not expose this service directly to the Internet. A production gateway must implement upload/time/rate limits, restricted execution and resource isolation. Client timeout does not guarantee worker termination.
- No new database/storage integration. Unknown currency is not converted. Schema 1.0 does not model all freight or discount conventions. The detailed required-field policy remains subject to agreement.
- OpenAPI and Swagger available on `/openapi.json` and `/docs`; keep these on the private network.
- A 32–256-character ASCII token using letters, digits, `_` and `-` is required. Generate a strong random value using `secrets.token_urlsafe(32)`. Missing/invalid configuration fails closed. Tokens must match between backend and AI service. No CORS middleware is needed for server-to-server calls.

## Windows startup

From `ai/` with the virtual environment active. First check that port 8001 is not already occupied. If a healthy service is already running with the correct token, reuse it. Generate a new local token only when starting a stopped service; for joint integration use the same securely provisioned token on both services.

```powershell
python -m pip install -r requirements.txt
$env:TESSERACT_CMD = "C:\Program Files\Tesseract-OCR\tesseract.exe"
$env:FAIRTENDER_AI_TOKEN = python -c "import secrets; print(secrets.token_urlsafe(32))"
$server = Start-Process -FilePath (Get-Command python).Source -ArgumentList "-m uvicorn src.api:app --host 127.0.0.1 --port 8001 --workers 1 --no-access-log" -PassThru
```

In the same original terminal, check health and run `python -m scripts.smoke_api`. When finished, identify the listening process with `Get-NetTCPConnection -LocalPort 8001 -State Listen` and verify its command line before stopping it. See the demo runbook. The smoke test uses fixtures valid during December 2026 and refuses to run outside that date window. Automated tests use fixed dates and remain reproducible.

## Example server-to-server client (Node.js 20+)

```javascript
// Run on the main backend only. IDs and bytes come from authorized backend records.
const form = new FormData();
form.append('file', new Blob([pdfBytes], {type: 'application/pdf'}), 'quotation.pdf');
form.append('quotation_id', quotationId);
form.append('tender_id', tenderId);
const response = await fetch(`${process.env.AI_BASE_URL}/api/v1/extract`, {
  method: 'POST',
  headers: {Authorization: `Bearer ${process.env.FAIRTENDER_AI_TOKEN}`},
  body: form,
  signal: AbortSignal.timeout(120000)
});
const body = await response.json();
if (!response.ok) {
  // Map transport/API failures separately; 503 busy may be retried with backoff.
  throw new Error(`AI HTTP ${response.status}`);
}
// Validate schema and identifiers again before storing or displaying results.
// Do not treat 'extracted' as supplier approval or eligibility.
```

The illustrative 120-second client deadline is a demo setting, not a guaranteed processing bound. Main backend must decide timeout/retry policy, especially for multi-page scans, and handle network errors and non-JSON proxy responses. No automatic payment or winner decision follows an extraction result.

## Container (optional, not yet verified)

Run from `ai/` with Docker installed. `docker build -t fairtender-ai:phase7 .` and `docker run --rm --name fairtender-ai -p 127.0.0.1:8001:8001 -e FAIRTENDER_AI_TOKEN fairtender-ai:phase7`. The build uses a non-root runtime, Python 3.12 slim, Tesseract English and headless OpenCV. No datasets or local credentials are copied into the image. Runtime direct dependencies are pinned but OS packages and transitive dependencies are not fully locked. Container build and OCR equivalence must be verified on the deployment host. Use a private network and secret injection for deployment. Never run the host server and the container on the same host port at once.

## Verification

Local reconstructed Linux environment: Python 3.13.5, FastAPI 0.128.2, Starlette 0.50.0, Uvicorn 0.48.0, HTTPX 0.28.1, python-multipart 0.0.29. Existing Phase 3–6 source and reconstructed Q30 fixtures used. Linux results do not replace Windows verification.

| Check | Linux measured | Windows measured |
|---|---|---|
| API-specific tests | 25/25 (1.82 s) | 25/25 (3.55 s) |
| Complete regression | 127/127 (16.29 s) | 127/127 (19.18 s) |
| Live Uvicorn HTTP smoke | 8/8 | 8/8, including after token rotation |
| Docker image build/run | Not tested (Docker unavailable) | Pending / optional |
| Actual main backend integration | Not tested | Pending Member 2 |

Run `python -m pytest tests/test_api.py -v`, `python -m pytest tests/ -q`, and the live smoke test. Phase 8 results are recorded in [final_evaluation.md](final_evaluation.md).

## Approved integration and remaining gaps

- Repository: https://github.com/CoinCeylon/BlockVibe/tree/feature/ai/ai ; implementation baseline `1a6276e`; evaluation documentation and utilities committed at `127f0d4`. Backend port 8000; AI port 8001; frontend port 5173. Backend retrieves authorized private PDFs. No direct frontend-to-AI calls.
- Send lowercase hyphenated UUID strings. Python UUID parsing also accepts some alternate valid spellings; strict wire-format rejection is not implemented. Responses serialize canonical UUIDs.
- Freight: keep printed subtotal, tax, discount and total unchanged for LKR; recognized nonzero freight triggers UNMODELED_FREIGHT and skips the grand-total equation. Schema 1.0 has no freight amount field and the warning does not carry the amount. Unrecognized freight layouts may evade this heuristic. Backend must block final acceptance until unresolved discrepancies are reviewed against the original PDF. No schema revision is implied.
- The validator checks date order, future issue dates and expiry relative to current Sri Lanka date; it does not compare to tender deadline. Missing validity stays null. Backend performs final submission-date checks.
- Malformed requests have HTTP errors; unexpected exceptions return HTTP 500. Known PDF/OCR errors return HTTP 200 with failed status. In particular OCR_FAILED may include missing Tesseract or other infrastructure problems: these are not yet separately classified. Do not treat failed as supplier fault. A dependency preflight and typed infrastructure errors are recommended follow-up before production.
- No hard whole-document deadline. Windows Phase 8 warm loopback benchmark (20 requests per class): digital mean 35.270 ms, P95 53.333 ms, maximum 105.657 ms; scanned mean 1119.605 ms, P95 1255.806 ms, maximum 1384.267 ms. 40/40 succeeded, 1.731 requests/s sequential throughput. These are repeated synthetic fixtures, not a worst-case guarantee. 30 s upload and 30 s per OCR call are separate limits; 50 pages maximum. Do not infer an end-to-end bound by multiplying those numbers.
- The example JSONs and OpenAPI snapshot in the previously shared backend handover bundle were generated using reconstructed Phase 7 source and repository schema, with fixed date 2026-12-03 and local Python dependencies. Refresh OpenAPI from the actual Windows server at /openapi.json if needed. The handover supplier_a.pdf is the uploaded demo fixture; QT-017 and QT-024 were regenerated using the existing synthetic generator, not claimed byte-identical to the Windows PDFs. corrupt.pdf is deliberately invalid. No real supplier data or live credentials.
- Manual Swagger, dependency checks, API tests, and live smoke tests passed on Windows; one Starlette/AnyIO deprecation warning. Docker and actual backend integration not verified.
