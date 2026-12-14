# FairTender Frontend

Privacy-preserving procurement, document intelligence, delivery verification, and escrow settlement UI for **UniHack 2026** (`BlockVibe`).

## Stack

- React 19 + TypeScript + Vite
- Tailwind CSS v4 (`@tailwindcss/vite`)
- React Router DOM
- Axios (centralized client in `src/services/api/apiClient.ts` & `src/services/api/httpClientCore.ts`)
- Lucide React + Recharts
- Node built-in test runner (`node --test`)

## Getting Started

```bash
cd frontend
npm install
cp .env.example .env.local
npm run dev
```

Available scripts:
- `npm run dev` — start local Vite development server (`http://localhost:5173`)
- `npm run test` — compile and run unit/integration contract suites (`npm run test`)
- `npm run lint` — run ESLint (`eslint .`)
- `npm run build` — run strict TypeScript check and Vite production build (`tsc -b && vite build`)

## Environment Configuration

See [`.env.example`](.env.example).

| Variable | Value / Default | Notes |
|---|---|---|
| `VITE_APP_NAME` | `FairTender` | Display application name |
| `VITE_APP_MODE` | `demo` (default) or `integration` | Selects offline Demo Mode vs real backend API Integration Mode |
| `VITE_API_BASE_URL` | `http://127.0.0.1:8000/api/v1` | FastAPI base URL including `/api/v1` (leave blank in Demo Mode) |
| `VITE_ENABLE_AI` | `false` | AI integration flag (pending `ai/`) |
| `VITE_ENABLE_MIDNIGHT` | `false` | Midnight integration flag (pending `blockchain/midnight/`) |
| `VITE_ENABLE_CARDANO` | `false` | Cardano backend integration flag |
| `VITE_ENABLE_BID_SUBMISSION` | `false` | Confirmed sealed bid submission flag (disabled until coordinated integration session) |
| `VITE_ENABLE_TENDER_CLOSURE` | `false` | Proposed tender closure endpoints flag (disabled until backend confirmation) |
| `VITE_ENABLE_TENDER_EVALUATION` | `false` | Proposed tender evaluation endpoints flag (disabled until backend confirmation) |
| `VITE_ENABLE_MIDNIGHT_VERIFICATION` | `false` | Proposed tender-level Midnight verification endpoints flag (disabled until backend confirmation) |
| `VITE_ENABLE_CONTRACT_AWARD` | `false` | Proposed contract award endpoints flag (disabled until backend confirmation) |
| `VITE_ENABLE_ESCROW_INTEGRATION` | `false` | Proposed Cardano escrow endpoints flag (disabled until backend confirmation) |
| `VITE_ENABLE_DELIVERY_INTEGRATION` | `false` | Proposed contract delivery & inspection endpoints flag (disabled until backend confirmation) |
| `VITE_ENABLE_AUDITOR_INTEGRATION` | `false` | Proposed read-only auditor oversight endpoints flag (disabled until backend confirmation) |
| `VITE_CARDANO_NETWORK` | `preprod` | Enforces Cardano Preprod testnet (Mainnet is blocked) |
| `VITE_REQUEST_TIMEOUT_MS` | `15000` | Centralized Axios timeout in milliseconds |

**Security rule**: Never place database secrets, API keys, JWT signing secrets, account passwords, wallet private keys, or seed phrases into any `VITE_*` variable or documentation file.

## Execution Modes

### 1. Demo Mode (`VITE_APP_MODE=demo`)
- Runs client-side using synthetic procurement fixtures (`localStorage` key `fairtender_demo_procurement_store_v6`) and one-click Demo Login presets (`Buyer`, `Supplier`, `Supplier B`, `Auditor`).
- Supports synthetic draft/published tender creation, simulated AI comparison, Midnight verification, delivery inspection, and the simulated Demo Wallet (`500 tADA` balance).

### 2. Real Integration Mode (`VITE_APP_MODE=integration`)
- Set `VITE_APP_MODE=integration` and `VITE_API_BASE_URL=http://127.0.0.1:8000/api/v1` in `frontend/.env.local`.
- Connects directly to the FastAPI backend (`origin/feature/backend` `docs/authentication-api.md`, `docs/tender-api.md`, and `docs/quotation-api.md`) using `withCredentials: false`.
- Hides Quick Demo Login buttons, blocks fallback to synthetic procurement records (`mockProcurementStore`), disables Demo Wallet persistence, and surfaces pending-integration indicators for unimplemented modules.

## Confirmed Stage 1 Authentication Endpoints

Relative to `VITE_API_BASE_URL=http://127.0.0.1:8000/api/v1`:

| Method | Path | Purpose | Headers |
|---|---|---|---|
| `POST` | `/auth/register` | Public email + password (12+ chars) registration (`202 Accepted`) | None |
| `POST` | `/auth/login` | Authenticate user and retrieve access/refresh tokens (`200 OK`) | None |
| `GET` | `/auth/me` | Fetch user profile, verified memberships, and `onboarding_required` (`200 OK`) | `Authorization: Bearer` |
| `POST` | `/auth/onboarding` | Complete `buyer` or `supplier` organization onboarding (`201 Created`) | `Authorization: Bearer` |
| `GET` | `/auth/context` | Verify active organization & role context (`200 OK`) | `Authorization: Bearer`, `X-Organization-ID` |
| `POST` | `/auth/refresh` | Single-flight refresh replacing access + refresh tokens (`200 OK`) | None |
| `POST` | `/auth/logout` | Revoke current refresh credentials (`204 No Content`) | `Authorization: Bearer` |
| `PATCH` | `/auth/profile` | Update `full_name` and/or nullable `phone` (`200 OK`) | `Authorization: Bearer` |

## Confirmed Stage 2 Tender Management Endpoints

All tender requests require `Authorization: Bearer ACCESS_TOKEN` and `X-Organization-ID: ORGANIZATION_UUID`:

| Method | Path | Purpose | Role Scope |
|---|---|---|---|
| `POST` | `/tenders` | Create uncommitted draft tender (`201 Created`) | Buyer |
| `GET` | `/tenders?limit=50&offset=0` | List authorized tenders ordered newest-first (`200 OK`, `limit` 1–100) | Buyer (org), Supplier (published future-deadline), Auditor (authorized published) |
| `GET` | `/tenders/{tender_id}` | Fetch full `TenderDetailResponse` by UUID (`200 OK`, `404` when missing/hidden) | Role/Org scoped |
| `PATCH` | `/tenders/{tender_id}` | Update uncommitted draft with optimistic `expected_rule_version` (`200 OK`, `409` on conflict) | Owning Buyer |
| `POST` | `/tenders/{tender_id}/cancel` | Cancel uncommitted draft with `expected_rule_version` & `reason` (`200 OK`) | Owning Buyer |
| `GET` | `/tenders/{tender_id}/publication` | Read-only publication & Cardano anchor status (`200 OK`, `403` for non-buyer, `404` when unavailable) | Owning Buyer |
| `POST` | `/tenders/{tender_id}/close` | *(Proposed — disabled by default via `VITE_ENABLE_TENDER_CLOSURE=false`)* Execute buyer tender closure with `{ expected_rule_version }` | Owning Buyer |
| `GET` | `/tenders/{tender_id}/closure` | *(Proposed — disabled by default via `VITE_ENABLE_TENDER_CLOSURE=false`)* Retrieve closure state (`NOT_READY`, `READY`, `PENDING`, `RECONCILIATION_REQUIRED`, `CLOSED`, `NO_BIDS`, `INCONSISTENT`), accepted bid count, frozen bid-set & Cardano anchor | Owning Buyer |
| `POST` | `/tenders/{tender_id}/evaluate` | *(Proposed — disabled by default via `VITE_ENABLE_TENDER_EVALUATION=false`)* Trigger deterministic tender evaluation with `{ expected_frozen_bid_set }` | Owning Buyer |
| `GET` | `/tenders/{tender_id}/evaluation` | *(Proposed — disabled by default via `VITE_ENABLE_TENDER_EVALUATION=false`)* Retrieve evaluation state (`NOT_STARTED`, `PENDING`, `COMPLETED`, `NO_ELIGIBLE_BID`, `NO_BIDS`, `FAILED`), backend rankings & disqualification reasons | Owning Buyer |
| `POST` | `/tenders/{tender_id}/verification` | *(Proposed — disabled by default via `VITE_ENABLE_MIDNIGHT_VERIFICATION=false`)* Trigger tender-level Midnight proof verification with `{ expected_evaluation_id, expected_frozen_bid_set }` | Owning Buyer |
| `GET` | `/tenders/{tender_id}/verification` | *(Proposed — disabled by default via `VITE_ENABLE_MIDNIGHT_VERIFICATION=false`)* Retrieve tender-level Midnight verification state (`NOT_STARTED`, `PENDING`, `GENERATED`, `VERIFIED`, `FAILED`, `NOT_APPLICABLE`), `selection_status`, commitments & proof/network references | Owning Buyer |
| `POST` | `/tenders/{tender_id}/award` | *(Proposed — disabled by default via `VITE_ENABLE_CONTRACT_AWARD=false`)* Award contract explicitly using `{ expected_evaluation_id, expected_winner_quotation_id, terms? }` | Owning Buyer |
| `GET` | `/tenders/{tender_id}/contract` | *(Proposed — disabled by default via `VITE_ENABLE_CONTRACT_AWARD=false`)* Retrieve tender's awarded contract record (`awarded`, `in_delivery`, `delivery_accepted`, `completed`, `cancelled`, `disputed`) | Owning Buyer / Supplier |
| `GET` | `/contracts/{contract_id}` | *(Proposed — disabled by default via `VITE_ENABLE_CONTRACT_AWARD=false`)* Retrieve contract record details by contract UUID | Authorized Org |
| `GET` | `/contracts/{contract_id}/escrow` | *(Proposed — disabled by default via `VITE_ENABLE_ESCROW_INTEGRATION=false`)* Retrieve Cardano escrow status (`NOT_FOUND`, `PENDING`, `LOCKED`, `RELEASED`, `REFUNDED`, `SPENT_UNVERIFIED`), operation state, permissions (`can_lock`, `can_release`, `can_refund`), tx hashes & confirmations | Authorized Org |
| `POST` | `/contracts/{contract_id}/escrow/lock` | *(Proposed — disabled by default via `VITE_ENABLE_ESCROW_INTEGRATION=false`)* Lock 5 test ADA (`5,000,000` lovelace) with `{ acknowledged: true }` | Owning Buyer |
| `POST` | `/contracts/{contract_id}/escrow/release` | *(Proposed — disabled by default via `VITE_ENABLE_ESCROW_INTEGRATION=false`)* Release locked escrow funds with `{ acknowledged: true }` | Owning Buyer |
| `POST` | `/contracts/{contract_id}/escrow/refund` | *(Proposed — disabled by default via `VITE_ENABLE_ESCROW_INTEGRATION=false`)* Refund locked escrow funds with `{ acknowledged: true }` | Owning Buyer |
| `POST` | `/contracts/{contract_id}/deliveries` | *(Proposed — disabled by default via `VITE_ENABLE_DELIVERY_INTEGRATION=false`)* Submit one complete delivery (`{ delivery_reference, delivery_date, delivered_items, notes? }`) | Winning Supplier |
| `GET` | `/contracts/{contract_id}/deliveries` | *(Proposed — disabled by default via `VITE_ENABLE_DELIVERY_INTEGRATION=false`)* List deliveries for an awarded contract | Owning Buyer / Winning Supplier |
| `POST` | `/deliveries/{delivery_id}/inspect` | *(Proposed — disabled by default via `VITE_ENABLE_DELIVERY_INTEGRATION=false`)* Submit buyer inspection (`accepted` or `rejected` with mandatory notes, updating `escrow_release_eligible` without auto-releasing escrow) | Owning Buyer |
| `GET` | `/deliveries/{delivery_id}/inspection` | *(Proposed — disabled by default via `VITE_ENABLE_DELIVERY_INTEGRATION=false`)* Retrieve inspection record, `contract_status`, and `escrow_release_eligible` | Owning Buyer / Winning Supplier |
| `GET` | `/auditor/tenders/{tender_id}/records` | *(Proposed — disabled by default via `VITE_ENABLE_AUDITOR_INTEGRATION=false`)* Read-only auditor record of rule/bid/frozen anchors, evaluation, verification, award & escrow evidence (no confidential payloads) | Authorized Auditor |
| `GET` | `/auditor/tenders/{tender_id}/events?limit=50&offset=0` | *(Proposed — disabled by default via `VITE_ENABLE_AUDITOR_INTEGRATION=false`)* Paginated read-only auditor timeline events (`success`, `pending`, `failure`) | Authorized Auditor |

### Stage 2 Mapping & Precision Guarantees
- **Monetary amounts**: Frontend Rupee values convert via exact decimal string arithmetic into backend integer LKR minor units (`src/utils/money.ts`: `LKR 2,500,000` -> `250000000`), enforcing safe integers and max 2 decimal places.
- **Warranty & Delivery**: Per-item minimum warranty is converted to integer months (`0–120`); optional delivery limit uses `1–3650` days and can be cleared with `null` on draft updates.
- **Draft Update Restrictions**: Items & criteria update by position without client-supplied IDs/positions; existing item removal/reordering is disabled in Integration Mode draft edit mode while new items can be appended.
- **Revision Conflicts (`409 Conflict`)**: Preserves unsaved buyer edits, reloads the latest server revision, and offers choosing server values or retrying explicitly against the latest `rule_version` (never auto-retried).

## Confirmed Stage 4 Quotation Management Endpoints (Supplier-Only)

All supplier quotation endpoints require `Authorization: Bearer ACCESS_TOKEN` and `X-Organization-ID: ORGANIZATION_UUID` for an active `supplier` organization membership (`403 Forbidden` for buyer or auditor roles):

| Method | Path | Purpose | Role Scope |
|---|---|---|---|
| `POST` | `/quotations` | Initialize quotation draft for `{ tender_id }` (`201 Created`, `409 Conflict` if duplicate, `400`/`404` if tender not published/committed or expired) | Supplier |
| `GET` | `/quotations?limit=50&offset=0` | List supplier organization quotation summaries ordered newest-first (`200 OK`, `limit` 1–100) | Supplier |
| `GET` | `/quotations/{quotation_id}` | Fetch `QuotationDetailResponse` including nullable financials and `items` array (`200 OK`, `404` when missing or owned by another supplier org) | Owning Supplier |
| `PATCH` | `/quotations/{quotation_id}` | Save complete editable draft snapshot (`QuotationEditRequest`) guarded by exact `expected_updated_at` timestamp (`200 OK`, `409` on stale revision or non-editable state) | Owning Supplier |
| `POST` | `/quotations/{quotation_id}/documents` | Upload a private quotation PDF (`multipart/form-data` with `file` and exact `expected_updated_at`; returns `document` metadata & `quotation_updated_at`) (`201 Created`) | Owning Supplier |
| `GET` | `/quotations/{quotation_id}/documents` | List quotation PDF metadata (`id`, `original_filename`, `content_type`, `file_size_bytes`, `document_hash`, `created_at`) without exposing storage paths (`200 OK`) | Owning Supplier |
| `POST` | `/quotations/{quotation_id}/documents/{document_id}/extract` | Initiate backend-proxied AI extraction (`{ expected_updated_at }`, 150s client timeout, does not mutate quotation revision) (`200 OK`) | Owning Supplier |
| `GET` | `/quotations/{quotation_id}/documents/{document_id}/extractions` | Retrieve extraction attempts newest-first without re-invoking AI (`200 OK`) | Owning Supplier |
| `POST` | `/quotations/{quotation_id}/confirm` | Explicitly confirm reviewed quotation draft linked to document + extraction (`expected_updated_at`, `document_id`, `extraction_id`, `acknowledged: true`; locks draft & advances `updated_at`) (`200 OK`) | Owning Supplier |
| `POST` | `/quotations/{quotation_id}/submit` | *(Confirmed contract — disabled by default via `VITE_ENABLE_BID_SUBMISSION=false` until coordinated session)* Submit confirmed sealed bid with `{ expected_updated_at }` (`BidSubmissionStatus`) | Owning Supplier |
| `GET` | `/quotations/{quotation_id}/submission` | *(Confirmed contract — disabled by default via `VITE_ENABLE_BID_SUBMISSION=false` until coordinated session)* Retrieve `BidSubmissionStatus` (`is_confirmed`, `deadline_passed`, `quotation_updated_at`, `submission_state`, commitment & Cardano anchor) | Owning Supplier |

### Stage 4 & Quotation Editing / Document / Extraction / Confirmation Behavior
- **Complete Snapshot & Nullable Fields**: `PATCH /quotations/{quotation_id}` submits all 12 top-level editable fields (using explicit `null` for blank optional fields and integer `0` when entered) and omits client-controlled status, ownership, commitment, and item `id`/`position` fields.
- **Timestamp Revision Protection**: The exact backend `updated_at` string (including microsecond fractional precision and timezone offset) is preserved untouched and sent as `expected_updated_at` on draft edits, PDF uploads, AI extraction, and confirmation requests; PDF uploads and confirmations replace stored revision from `quotation_updated_at`, while AI extraction never advances quotation revision. On HTTP `409`, the UI reloads `GET /quotations/{quotation_id}` without auto-retrying.
- **Private PDF Constraints**: Maximum `20 MiB` per PDF, maximum `5` documents per quotation, `application/pdf` and `%PDF-` signature validation, editable unconfirmed drafts (`confirmed_by === null`) linked to open anchored tenders only, and no client-side storage paths or download URLs.
- **AI Extraction & Explicit Confirmation**: Supports `processing`, `extracted`, `needs_review`, and `failed` statuses (`error_code`, `validation_errors`, nullable confidence/fields, missing fields), maximum `3` attempts per document (retries only after `failed`), keeps extraction results separate until supplier review + explicit `PATCH` save, requires explicit `acknowledged: true` + complete saved quotation values + an `extracted` or `needs_review` attempt to call `POST /quotations/{quotation_id}/confirm`, renders confirmed drafts as `Confirmed — awaiting submission`, and locks editing/uploads/extraction while keeping final sealed bid submission disabled.
- **Item Editing & Financial Rules**: Existing item positions can be updated and new rows appended; removing previously saved rows or reordering is blocked. Financial & date validation checks nonnegative safe integers, positive item quantities (`1–1,000,000`), line totals (`quantity * unit_price_minor`), subtotal matches, final total (`subtotal + tax - discount`), and `valid_until >= quotation_date`, while permitting incomplete drafts.
- **Disabled Mutations**: Live quotation draft creation, editing, PDF upload, extraction, and confirmation depend on genuinely open, anchored tenders; withdrawal, cancellation, deletion, final sealed bid submission, tender publication execution, and buyer/auditor quotation/AI inspection await future backend integration stages.

## Session & Token Management (Temporary Stage 1 Strategy)

- Access tokens and refresh tokens are held **strictly in memory** (`src/services/api/authSession.ts`) and are never written to `localStorage`, `sessionStorage`, cookies, or console logs.
- Concurrent `401` refreshes share a single in-flight refresh request (`runSingleFlightRefresh`) and update expiry from the server's `expires_in`. `403 Forbidden` never triggers refresh, and unsafe mutations never auto-retry.
- **Known limitation**: Because tokens are kept strictly in memory until persistent session handling is agreed with backend, reloading the browser requires signing in again.

## Backend Startup & Development Test Accounts

1. Start the FastAPI + PostgreSQL/Supabase backend from `backend/` on `http://127.0.0.1:8000` (`http://127.0.0.1:8000/docs`, `http://127.0.0.1:8000/openapi.json`).
2. Ensure CORS permits `http://localhost:5173`.
3. Backend development accounts (`fairtender.buyer@example.com`, `fairtender.supplier@example.com`, `fairtender.auditor@example.com`) obtain passwords strictly via private authorized team channels.

## Remaining Unsupported / Pending Modules

- **Tender Publication Execution & Blockchain Anchoring**: `GET /tenders/{tender_id}/publication` provides read-only buyer status tracking (`NOT_STARTED`, `PENDING`, `PUBLISHED`, etc.); buyer-facing publication execution mutations remain disabled in Integration Mode.
- **Published Tender Cancellation & Hard Deletion**: Not supported by backend APIs.
- **Final Sealed Bid Submission, Evaluation, Verification, Contract Award, Delivery, Escrow & Auditor Oversight**: Quotation draft creation/read/edit, private PDF uploads, backend-proxied AI extraction, and supplier confirmation (`POST/GET/PATCH /quotations`, `/documents`, `/extract`, `/extractions`, `/confirm`) are connected when an open, anchored tender exists; confirmed sealed bid submission (`POST /quotations/{quotation_id}/submit`, `GET /quotations/{quotation_id}/submission`) is integrated behind `VITE_ENABLE_BID_SUBMISSION=false` until the coordinated integration session, while proposed tender closure (`POST /tenders/{tender_id}/close`, `GET /tenders/{tender_id}/closure`) is prepared behind `VITE_ENABLE_TENDER_CLOSURE=false`, proposed tender evaluation (`POST /tenders/{tender_id}/evaluate`, `GET /tenders/{tender_id}/evaluation`) is prepared behind `VITE_ENABLE_TENDER_EVALUATION=false`, proposed tender-level Midnight verification (`POST /tenders/{tender_id}/verification`, `GET /tenders/{tender_id}/verification`) is prepared behind `VITE_ENABLE_MIDNIGHT_VERIFICATION=false`, proposed contract award (`POST /tenders/{tender_id}/award`, `GET /tenders/{tender_id}/contract`, `GET /contracts/{contract_id}`) is prepared behind `VITE_ENABLE_CONTRACT_AWARD=false`, proposed Cardano escrow (`GET /contracts/{contract_id}/escrow`, `POST /contracts/{contract_id}/escrow/lock|release|refund` sending `{ acknowledged: true }` only, showing `5 test ADA (5,000,000 lovelace)` separately from `LKR` contract value) is prepared behind `VITE_ENABLE_ESCROW_INTEGRATION=false`, proposed contract delivery & buyer inspection (`POST/GET /contracts/{contract_id}/deliveries`, `POST /deliveries/{delivery_id}/inspect`, `GET /deliveries/{delivery_id}/inspection`) is prepared behind `VITE_ENABLE_DELIVERY_INTEGRATION=false`, and proposed read-only auditor oversight (`GET /auditor/tenders/{tender_id}/records`, `GET /auditor/tenders/{tender_id}/events`) is prepared behind `VITE_ENABLE_AUDITOR_INTEGRATION=false` without exposing confidential bid payloads, salts, private documents, or signing credentials. Cancellation, deletion, and buyer-side AI comparison await subsequent integration stages.
- **Password Reset, Email Change & Organization Detail Editing**: Endpoints pending in backend.

## Integration Readiness Summary

### 1. Implemented & Active APIs (`VITE_APP_MODE=integration`)
- **Authentication & Organization Context (Stage 1)**: `POST /auth/register`, `POST /auth/login`, `GET /auth/me`, `POST /auth/onboarding`, `GET /auth/context`, `POST /auth/refresh`, `POST /auth/logout`, `PATCH /auth/profile`.
- **Tender Drafts & Publication (Stage 2 + Publication)**: `POST /tenders`, `GET /tenders`, `GET /tenders/{tender_id}`, `PATCH /tenders/{tender_id}`, `POST /tenders/{tender_id}/cancel`, `GET /tenders/{tender_id}/publication`, `POST /tenders/{tender_id}/publish`.
- **Supplier Quotations, Documents, Extraction & Confirmation (Stage 4 + Confirm)**: `POST /quotations`, `GET /quotations`, `GET /quotations/{quotation_id}`, `PATCH /quotations/{quotation_id}`, `POST/GET /quotations/{quotation_id}/documents`, `POST /quotations/{quotation_id}/documents/{document_id}/extract`, `GET /quotations/{quotation_id}/documents/{document_id}/extractions`, `POST /quotations/{quotation_id}/confirm`.

### 2. Confirmed Contract — Disabled Until Coordinated Session
- **Sealed Bid Submission**: `POST /quotations/{quotation_id}/submit`, `GET /quotations/{quotation_id}/submission` (`VITE_ENABLE_BID_SUBMISSION=false`).

### 3. Proposed APIs — Disabled Feature Flags (`false` by default)
- **Tender Closure**: `POST /tenders/{tender_id}/close`, `GET /tenders/{tender_id}/closure` (`VITE_ENABLE_TENDER_CLOSURE=false`)
- **Deterministic Tender Evaluation**: `POST /tenders/{tender_id}/evaluate`, `GET /tenders/{tender_id}/evaluation` (`VITE_ENABLE_TENDER_EVALUATION=false`)
- **Tender-Level Midnight Verification**: `POST /tenders/{tender_id}/verification`, `GET /tenders/{tender_id}/verification` (`VITE_ENABLE_MIDNIGHT_VERIFICATION=false`)
- **Contract Award & Lookup**: `POST /tenders/{tender_id}/award`, `GET /tenders/{tender_id}/contract`, `GET /contracts/{contract_id}` (`VITE_ENABLE_CONTRACT_AWARD=false`)
- **Cardano Preprod Escrow (5 test ADA = 5,000,000 lovelace separated from LKR)**: `GET /contracts/{contract_id}/escrow`, `POST /contracts/{contract_id}/escrow/lock|release|refund` (`VITE_ENABLE_ESCROW_INTEGRATION=false`)
- **Delivery & Inspection**: `POST/GET /contracts/{contract_id}/deliveries`, `POST /deliveries/{delivery_id}/inspect`, `GET /deliveries/{delivery_id}/inspection` (`VITE_ENABLE_DELIVERY_INTEGRATION=false`)
- **Auditor Read-Only Oversight**: `GET /auditor/tenders/{tender_id}/records`, `GET /auditor/tenders/{tender_id}/events` (`VITE_ENABLE_AUDITOR_INTEGRATION=false`)

### 4. Remaining Live Dependencies
- Backend confirmation and activation of the sealed submission session and proposed post-submission routes (`closure`, `evaluation`, `verification`, `award`, `escrow`, `deliveries`, `auditor`).
- Buyer-side AI comparison & eligibility batch extraction endpoints (`VITE_ENABLE_AI=false`).
- Midnight Compact ZK circuit deployment and real proof verification (`VITE_ENABLE_MIDNIGHT=false`, distinguishing backend `DEMO` authorization from genuine `MIDNIGHT` verification).
- Cardano Preprod Aiken escrow validator integration and transaction indexers (`VITE_ENABLE_CARDANO=false`).
