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
- Uses mock AI extraction/comparison, simulated Midnight verification, and the simulated Demo Wallet (`500 tADA` balance).

### 2. Real Authentication Integration Mode (`VITE_APP_MODE=integration`)
- Set `VITE_APP_MODE=integration` and `VITE_API_BASE_URL=http://127.0.0.1:8000/api/v1` in `frontend/.env.local`.
- Connects directly to the FastAPI backend (`origin/feature/backend` `docs/authentication-api.md`) using `withCredentials: false` (backend CORS allows `http://localhost:5173` with Bearer headers, not cross-origin cookies).
- Disables Quick Demo Login buttons, blocks access to synthetic procurement records (`mockProcurementStore`), and disables Demo Wallet persistence.

## Stage 1 Confirmed Authentication Endpoints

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

## Session & Token Management (Temporary Stage 1 Strategy)

- Access tokens and refresh tokens are held **strictly in memory** (`src/services/api/authSession.ts`) and are never written to `localStorage`, `sessionStorage`, cookies, or console logs.
- Concurrent `401` refreshes share a single in-flight refresh request (`runSingleFlightRefresh`) and update expiry from the server's `expires_in`.
- `403 Forbidden` is never treated as an expired token.
- Unsafe state-changing requests (`POST`, `PUT`, `PATCH`, `DELETE`) never auto-retry on errors.
- Logging out bumps a session generation counter so any stale in-flight refresh response cannot restore a cleared session, and resets wallet, search, and notification state.
- **Known limitation**: Because tokens are kept strictly in memory until a persistent cookie/session architecture is agreed with the backend team, reloading the browser page requires signing in again.

## Backend Startup & Development Test Accounts

To run live integration testing locally:
1. Start the FastAPI + PostgreSQL/Supabase backend from `backend/` on `http://127.0.0.1:8000` (Swagger: `http://127.0.0.1:8000/docs`, OpenAPI: `http://127.0.0.1:8000/openapi.json`).
2. Ensure CORS permits `http://localhost:5173`.
3. Development accounts documented by backend:
   - `fairtender.buyer@example.com`
   - `fairtender.supplier@example.com`
   - `fairtender.auditor@example.com`

Obtain development account passwords strictly through authorized team channels. Never commit or document passwords in the repository.

## Remaining Unsupported / Pending Modules

- **Password Reset & Email Change**: Endpoints pending in backend documentation; UI shows explicit pending/unavailable state in Integration Mode.
- **Public Registration Email Confirmation**: Implemented at `POST /auth/register`, but end-to-end email delivery and confirmation verification remain untested in backend.
- **Browser Session Persistence**: Requires team-wide agreement on cookie vs token persistence design.
- **Procurement Modules**: Tender, Quotation, AI Analysis, Midnight ZK, Cardano Escrow, Delivery, Inspection, and Audit APIs await dedicated backend endpoints and fail cleanly with `ServiceUnavailable` / `ENDPOINT_NOT_CONFIGURED` in Integration Mode.
