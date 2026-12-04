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

### Stage 4 Integration Behavior & Restrictions
- **Nullable draft fields**: Summary and detail responses can contain `null` financials (`total_price_minor`, `subtotal_minor`, `tax_minor`, `discount_minor`), dates (`quotation_date`, `valid_until`, `submitted_at`), delivery (`delivery_days`, `payment_terms`), `submission_sequence`, and empty `items: []`; the UI renders explicit labels (`Not provided`, `Not specified`, `Not set`, `Not submitted`, `No quotation items added yet.`) and never coerces `null` to `0`.
- **Disabled Stage 4+ mutations**: Live quotation draft creation stays unavailable until published tenders with `rule_commitment` exist; draft editing, item entry, PDF upload, AI extraction, withdrawal, cancellation, final submission, and buyer/auditor quotation inspection await future backend integration stages.

## Session & Token Management (Temporary Stage 1 Strategy)

- Access tokens and refresh tokens are held **strictly in memory** (`src/services/api/authSession.ts`) and are never written to `localStorage`, `sessionStorage`, cookies, or console logs.
- Concurrent `401` refreshes share a single in-flight refresh request (`runSingleFlightRefresh`) and update expiry from the server's `expires_in`. `403 Forbidden` never triggers refresh, and unsafe mutations never auto-retry.
- **Known limitation**: Because tokens are kept strictly in memory until persistent session handling is agreed with backend, reloading the browser requires signing in again.

## Backend Startup & Development Test Accounts

1. Start the FastAPI + PostgreSQL/Supabase backend from `backend/` on `http://127.0.0.1:8000` (`http://127.0.0.1:8000/docs`, `http://127.0.0.1:8000/openapi.json`).
2. Ensure CORS permits `http://localhost:5173`.
3. Backend development accounts (`fairtender.buyer@example.com`, `fairtender.supplier@example.com`, `fairtender.auditor@example.com`) obtain passwords strictly via private authorized team channels.

## Remaining Unsupported / Pending Modules

- **Tender Publication & Blockchain Anchoring**: Disabled cleanly in Integration Mode until backend publication endpoints exist.
- **Published Tender Cancellation & Hard Deletion**: Not supported by backend APIs.
- **Quotation Editing, PDF Upload, AI Extraction, Final Submission & Evaluation**: Stage 4 connects supplier quotation draft initialization/list/detail reads (`POST/GET /quotations`); editing, withdrawal, AI analysis, Midnight ZK, delivery inspection, audit feeds, and Cardano escrow await later integration stages and surface explicit pending-integration UI states.
- **Password Reset, Email Change & Organization Detail Editing**: Endpoints pending in backend.
