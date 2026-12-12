# FairTender AI — Quotation Processing Service

Internal document-processing service for the FairTender procurement MVP. Converts digital or scanned supplier quotations into a structured draft, reports missing fields and financial inconsistencies, and returns schema 1.0 JSON. Supplier confirmation and authoritative backend validation are mandatory. The AI service does not authenticate suppliers, submit quotations, evaluate tender eligibility, select winners or execute blockchain transactions.

## Status

- Approved implementation baseline: `1a6276e` (Phase 7).
- Evaluation utilities and measured results: `127f0d4` (Phase 8).
- Standalone Windows verification complete; Member 2 contract approved and handover accepted.
- Actual backend-to-AI integration and Docker build/runtime verification remain pending.

## Architecture

```mermaid
flowchart TD
    A[Authorized backend PDF retrieval] --> B[Internal authenticated FastAPI]
    B --> C[PDF text extraction and page routing]
    C --> D[Native text and geometry]
    C --> E[Rasterization and Tesseract OCR]
    D --> F[Layout-aware deterministic extraction]
    E --> F
    F --> G[Schema 1.0 and validation]
    G --> H[Draft JSON and errors to backend]
    H --> I[Supplier review and backend validation]
```

Python 3.12, PyMuPDF, Tesseract, OpenCV, Pydantic, FastAPI and Uvicorn. The extraction method is deterministic and layout-aware, not a trained neural quotation model. Unknown or uncertain values stay null; no calibrated confidence is claimed. LKR only at API level; monetary fields are integer minor units (100 per LKR).

## Quick start (Windows PowerShell, from ai/)

```powershell
python -m venv .venv
.\.venv\Scripts\Activate.ps1
python -m pip install -r requirements.txt
python -m pip check
$env:Path += ";C:\Program Files\Tesseract-OCR"
$env:TESSERACT_CMD = "C:\Program Files\Tesseract-OCR\tesseract.exe"
& $env:TESSERACT_CMD --version
python -m pytest tests/ -q
```

Install Tesseract and English language data separately; adjust the executable path for the host. Reuse an existing verified virtual environment instead of recreating it. The regression suite uses the tracked synthetic fixtures; external datasets are needed only for the full external evaluation. See the dataset documentation for acquisition and licensing limitations.

For standalone startup, follow [the demo runbook](docs/demo_runbook.md). Use a shared secret provisioned securely for joint integration. Never put `FAIRTENDER_AI_TOKEN` into the frontend, Git or screenshots. Keep port 8001 private. `AI_BASE_URL` belongs to the main backend configuration.

## API summary

- `GET /health`: configuration/liveness, not full OCR readiness.
- `POST /api/v1/extract`: Bearer authentication and multipart `file` (application/pdf), `quotation_id`, `tender_id` (canonical UUID strings).
- HTTP 200 domain statuses: `extracted`, `needs_review`, `failed`; HTTP errors are separate.
- Limits: 20 MiB PDF, 50 pages, one active extraction per worker. 30 s upload deadline and 30 s per OCR call; no hard whole-document deadline.
- Private Swagger `/docs`, OpenAPI `/openapi.json`.

## Measured results

| Metric | Result |
|---|---:|
| Held-out OCR CER / WER | 2.25% / 5.78% (20 images) |
| Held-out quotation field exact match | 1026/1060 (96.79%) |
| Held-out document exact match | 0/20 |
| Q30 development-fixture validation | 30/30 exact outcomes |
| HTTP benchmark | 40/40 successful |
| Digital / scanned mean latency | 35.270 ms / 1119.605 ms |
| Digital / scanned P95 | 53.333 ms / 1255.806 ms |
| Sequential throughput | 1.731 requests/s |
| Peak sampled process-tree RSS | 368.938 MiB |
| Regression suite | 138/138 |

Windows, Intel Core i5-1335U (10 cores, 12 logical processors), 7.72 GiB system-reported RAM, single worker and local loopback. External extraction scoring uses the internal draft, not the LKR-only response. Missing evaluated fields (20 discounts, 10 taxes, four dates) explain the zero document exact match. Reference annotations may encode implicit values. Benchmarks do not establish production capacity or worst-case bounds.

## Documentation

- [Approved service contract and operations](docs/service_contract.md)
- [Historical Phase 7 verification](docs/api_integration.md) — contract subsequently approved; actual integration still pending.
- [Phase 8 evaluation protocol](docs/evaluation_protocol.md)
- [Phase 8 measured results](docs/final_evaluation.md)
- [Demonstration and integration acceptance runbook](docs/demo_runbook.md)

Preserve experiment manifests and raw results privately under `datasets/external/`. Do not commit credentials, private quotations, external dataset dumps or token-bearing screenshots. The supplied Docker configuration is unverified. The known `OCR_FAILED` classification may include infrastructure faults; do not treat it as supplier error.
