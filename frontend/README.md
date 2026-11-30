# FairTender Frontend

Privacy-preserving procurement, document intelligence, delivery verification, and escrow settlement UI for **UniHack 2026** (`BlockVibe`).

## Stack

- React 19 + TypeScript + Vite
- Tailwind CSS v4 (`@tailwindcss/vite`)
- React Router DOM
- Axios (centralized client in `src/services/api/apiClient.ts`)
- Lucide React + Recharts

## Getting Started

```bash
cd frontend
npm install
cp .env.example .env.local
npm run dev
```

Useful scripts:
- `npm run dev` — start local Vite development server
- `npm run lint` — run ESLint (`eslint .`)
- `npm run build` — run strict TypeScript check and Vite production build (`tsc -b && vite build`)

## Environment Configuration

See [`.env.example`](.env.example).

- `VITE_APP_NAME`: Display name (`FairTender`)
- `VITE_APP_MODE`: `demo` (default) or `integration`
- `VITE_API_BASE_URL`: Backend FastAPI base URL (left blank until confirmed in `backend/`)
- `VITE_ENABLE_AI`: `true` or `false`
- `VITE_ENABLE_MIDNIGHT`: `true` or `false`
- `VITE_ENABLE_CARDANO`: `true` or `false`
- `VITE_CARDANO_NETWORK`: `preprod` (Mainnet is blocked in frontend validation)
- `VITE_REQUEST_TIMEOUT_MS`: HTTP timeout in ms (default `15000`)

**Security rule**: Never put database secrets, API keys, wallet private keys, or seed phrases into any `VITE_*` variable.

## Demo Mode vs Integration Mode

### Demo Mode (`VITE_APP_MODE=demo`)
- Runs completely offline/client-side with synthetic procurement fixtures (`localStorage` key `fairtender_demo_procurement_store_v6`).
- Uses mock AI extraction/comparison, simulated Midnight verification, simulated Demo Wallet (`500 tADA` demo balance), and local delivery/audit state machines.
- Displays an amber `Demo Mode` indicator in the workspace header.

### Integration Mode (`VITE_APP_MODE=integration`)
- Blocks access to synthetic `localStorage` procurement records and simulated Demo Wallet so mock data is never mixed into real environments.
- Uses the centralized Axios client (`apiClient`) and explicit module adapters (`src/services/adapters/`).
- Unconfirmed or offline backend/AI/Midnight/Cardano services fail explicitly with structured errors (`ENDPOINT_NOT_CONFIGURED` / `SERVICE_UNAVAILABLE`) instead of faking success.

## Integration Status Table

| Module | Status | Notes |
|---|---|---|
| Centralized Axios Client & Error Normalization | Integrated and tested (compile/lint) | Timeout, cancellation, upload progress, 401 handler, safe GET retry only |
| Environment Config & Feature Flags | Integrated and tested (compile/lint) | `env.ts`, `featureFlags.ts`, `apiConfig.ts`, `.env.example` |
| Service Availability UI (`ServiceStatusIndicator`) | Adapter ready | Only reports `Connected` after confirmed health check response |
| Authentication (`authAdapter`) | Adapter ready | Demo auth active in Demo Mode; awaits FastAPI auth contract in `backend/` |
| Tenders & Contracts (`tenderAdapter`, `evaluationAdapter`) | Mock only / Adapter ready | Demo Mode complete; awaits confirmed FastAPI CRUD + evaluation endpoints |
| Quotations & Document Uploads (`quotationAdapter`) | Mock only / Adapter ready | Multipart upload progress supported; awaits confirmed FastAPI endpoints |
| AI Document Analysis (`aiAdapter`) | Mock only / Adapter ready | Awaits Python AI extraction, job polling, and confidence schemas in `ai/` |
| Midnight ZK Verification (`midnightAdapter`) | Mock only / Adapter ready | Awaits Compact contract deployment & proof endpoints in `blockchain/midnight/` |
| Cardano Wallet CIP-30 (`cardanoAdapter`) | Partially integrated | Real browser `window.cardano` detection + Preprod `networkId === 0` enforcement implemented; Mainnet blocked |
| Cardano Payment Escrow (`escrowAdapter`) | Mock only / Adapter ready | Awaits Aiken validator script address, datum/redeemer schema, and Mesh tx builder in `blockchain/cardano/` |
| Delivery, Inspection & Auditor Oversight (`deliveryAdapter`, `auditAdapter`) | Mock only / Adapter ready | Awaits authorized FastAPI endpoints for persistent delivery, evidence & audit records |

## Teammate Contracts Needed to Enable Full Integration Mode

1. **Backend (`backend/`)**: Auth login/register/session/logout routes, OpenAPI schema, Tender/Quotation/Delivery/Inspection/Audit REST routes, multipart file upload contract, and CORS config for Vite dev server (`http://localhost:5173`).
2. **AI (`ai/`)**: Document upload/analysis submission endpoint, async job status polling schema, extracted fields, discrepancy flags, and model confidence format.
3. **Midnight (`blockchain/midnight/`)**: Deployed Compact circuit identifier, commitment serialization algorithm, and ZK proof request/verification endpoint.
4. **Cardano (`blockchain/cardano/`)**: Preprod Aiken escrow validator address, datum/redeemer schema, and transaction construction endpoint or browser Mesh SDK signing spec.

## Known Limitations

- `backend/`, `ai/`, `blockchain/cardano/`, and `blockchain/midnight/` currently contain `.gitkeep` only on `feature/frontend`, so no live endpoints exist yet to test end-to-end HTTP integration against.
- No unit test runner (`vitest`/`jest`) is installed in `package.json`; automated verification currently consists of `npm run lint` and `npm run build` (`tsc -b && vite build`).
