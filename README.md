
# FairTender AI

### Private Quotations. Verifiable Decisions. Secure Payments.

FairTender AI is a privacy-focused procurement platform combining Artificial Intelligence, Midnight zero-knowledge technology, and Cardano smart contracts to improve transparency, fairness, confidentiality, and payment accountability in procurement.

**Competition:** UniHack 2026
**Team:** BlockVibe
**Theme:** Blockchain for Real-World Adoption
**License:** Apache 2.0

---

## 1. Problem Statement

Traditional procurement processes face several challenges:

- Leakage of confidential supplier quotations.
- Manual and error-prone quotation analysis.
- Manipulation of procurement requirements.
- Unfair or inconsistent supplier selection.
- Limited transparency and auditability.
- Delayed payments and disputes after delivery.

Existing procurement platforms primarily digitize workflows without necessarily providing independent cryptographic verification of procurement decisions.

FairTender AI addresses these challenges through intelligent document processing, cryptographic commitments, privacy-preserving verification, and conditional payment escrow.

---

## 2. Our Solution

FairTender AI combines three complementary technologies:

| Technology | Responsibility |
|---|---|
| Artificial Intelligence | Extract and validate structured information from supplier quotation documents |
| Midnight | Support privacy-preserving verification of supplier selection |
| Cardano | Record tamper-evident procurement commitments and support conditional payment escrow |

The platform connects buyers, suppliers, and auditors through dedicated role-based interfaces.

### Core Objectives

- Reduce manual quotation processing.
- Protect sensitive procurement information.
- Prevent undetected modifications to committed procurement rules.
- Support deterministic and fair supplier selection.
- Improve supplier payment accountability.
- Establish a traceable procurement lifecycle.

---

## 3. Key Features

### Buyer Portal

- Role-based authentication.
- Procurement dashboard.
- Tender creation and management.
- Technical specifications and eligibility criteria.
- Quotation comparison.
- AI document analysis.
- Supplier evaluation.
- Contract award workflow.
- Delivery inspection and approval.
- Payment escrow interface.

### Supplier Portal

- Supplier authentication.
- Available tender discovery.
- Quotation preparation.
- Private PDF document upload.
- AI-assisted quotation extraction.
- Extraction review and confirmation.
- Awarded contract management.
- Delivery submission.
- Payment tracking.

### Auditor Portal

- Read-only procurement oversight interface.
- Tender lifecycle inspection.
- Supplier selection transparency.
- Blockchain transaction history.
- Audit reports and export workflow.

### AI Document Intelligence

- Native PDF text extraction.
- OCR for scanned quotation documents.
- Product and specification extraction.
- Quantity and price extraction.
- Financial consistency validation.
- Missing-field detection.
- Structured extraction results.
- Human review before final acceptance.

### Midnight Verification

- Compact smart contract implementation.
- Canonical cryptographic commitments.
- Zero-knowledge proof generation and verification implementation.
- Lowest-priced eligible supplier selection.
- Submission sequence-based tie-breaking.
- Invalid and tampered proof rejection tests.
- Backend and Cardano handoff interfaces.

### Cardano Blockchain

- Procurement rule commitments.
- Bid commitment support.
- Frozen bid-set commitments.
- Independent transaction verification.
- Aiken smart contract escrow.
- Coordinator-authorized payment release.
- Buyer-authorized refund after the deadline.
- Persistent operation journal.
- Transaction reconciliation and duplicate-operation protection.

---

## 4. System Architecture

```mermaid
flowchart TD
    Buyer[Buyer Portal]
    Supplier[Supplier Portal]
    Auditor[Auditor Portal]

    Buyer --> Frontend
    Supplier --> Frontend
    Auditor --> Frontend

    Frontend[React and TypeScript Frontend]
    Backend[FastAPI Backend]
    Database[(Supabase PostgreSQL)]
    Auth[Supabase Authentication]
    AI[AI Document Extraction]
    Midnight[Midnight ZK Verification]
    Cardano[Cardano REST Service]
    Chain[Cardano Preprod]
    Escrow[Aiken Escrow Validator]

    Frontend --> Backend
    Backend --> Auth
    Backend --> Database
    Backend --> AI
    Backend -. Verification integration .-> Midnight
    Backend -. Blockchain integration .-> Cardano
    Cardano --> Chain
    Chain --> Escrow
```

The backend acts as the central orchestration and authorization layer.

Sensitive quotation documents and private data remain off-chain. Cryptographic commitments are used to support tamper-evident verification.

The diagram represents the intended system architecture. Some cross-module integration paths remain subject to final testing.

---

## 5. Procurement Lifecycle

```mermaid
flowchart TD
    A[Buyer Defines Tender] --> B[Commit Procurement Rules]
    B --> C[Publish Tender]
    C --> D[Supplier Prepares Quotation]
    D --> E[AI Extraction and Validation]
    E --> F[Supplier Reviews Quotation]
    F --> G[Confidential Bid Submission]
    G --> H[Close Tender and Freeze Bid Set]
    H --> I[Eligibility Evaluation]
    I --> J[Midnight Verification]
    J --> K[Select Eligible Winner]
    K --> L[Contract Award]
    L --> M[Cardano Escrow]
    M --> N[Supplier Delivery]
    N --> O[Buyer Inspection]
    O --> P{Delivery Accepted?}
    P -->|Yes| Q[Authorized Payment Release]
    P -->|Deadline and Refund Conditions Met| R[Authorized Refund]
    Q --> S[Audit Trail]
    R --> S
```

The complete lifecycle is available as a synthetic frontend demonstration. Individual live services and selected integration paths have also been tested independently.

---

## 6. Supplier Selection Strategy

FairTender AI follows the lowest-priced eligible supplier principle.

A supplier must satisfy the mandatory procurement requirements before being considered for ranking.

Eligible bids are ranked using:

1. Total quotation price.
2. Earliest accepted submission sequence when prices are equal.

For example:

| Supplier | Quotation Price | Eligibility | Result |
|---|---:|---|---|
| Supplier A | LKR 2,300,000 | Eligible | Rank 2 |
| Supplier B | LKR 2,100,000 | Eligible | Winner |
| Supplier C | LKR 1,900,000 | Ineligible | Disqualified |

The above table is illustrative synthetic data.

AI extraction assists document processing but does not independently determine the winning supplier.

---

## 7. Technology Stack

| Component | Technologies |
|---|---|
| Frontend | React, TypeScript, Vite, Tailwind CSS |
| Backend | Python, FastAPI, SQLAlchemy, Pydantic |
| Database | PostgreSQL, Supabase |
| Authentication | Supabase Auth |
| Database Migrations | Alembic |
| AI Document Processing | PyMuPDF, OpenCV, Tesseract OCR |
| Privacy Verification | Midnight, Compact, TypeScript |
| Blockchain | Cardano Preprod |
| Smart Contracts | Aiken, Plutus V3 |
| Cardano Integration | Mesh SDK, Node.js |
| Testing | Python, Vitest, Node.js Test Runner |
| Version Control | GitHub |

---

## 8. Repository Structure

```text
BlockVibe/
├── frontend/
│   ├── src/
│   ├── tests/
│   └── README.md
│
├── backend/
│   ├── app/
│   ├── tests/
│   └── README.md
│
├── ai/
│   ├── src/
│   ├── datasets/
│   ├── scripts/
│   ├── tests/
│   └── README.md
│
├── blockchain/
│   ├── cardano/
│   │   ├── src/
│   │   ├── escrow/
│   │   ├── scripts/
│   │   ├── tests/
│   │   └── README.md
│   │
│   └── midnight/
│       ├── contracts/
│       ├── src/
│       ├── tests/
│       └── README.md
│
├── docs/
├── tests/
├── .env.example
├── .gitignore
├── LICENSE
└── README.md
```

---

## 9. Getting Started

### Prerequisites

- Git
- Node.js 22 or compatible newer version
- npm
- Python 3.11 or 3.12
- PostgreSQL / Supabase development project
- Tesseract OCR with English language data
- Aiken compiler for Cardano contract development
- Compatible Midnight Compact toolchain
- WSL2 recommended for Compact development on Windows

Python 3.11.5 was successfully used for the local AI runtime demonstration.

### Clone the Repository

```bash
git clone https://github.com/CoinCeylon/BlockVibe.git
cd BlockVibe
```

---

### 9.1 Frontend

From the repository root:

```bash
cd frontend
npm ci
```

On Windows PowerShell:

```powershell
Copy-Item .env.example .env.local
```

For the complete synthetic demonstration:

```env
VITE_APP_MODE=demo
VITE_API_BASE_URL=
VITE_CARDANO_NETWORK=preprod
```

Keep all live integration feature flags disabled.

Start the frontend:

```bash
npm run dev
```

Open:

http://localhost:5173

To verify the frontend build:

```bash
npm run build
```

For genuine backend authentication, configure:

```env
VITE_APP_MODE=integration
VITE_API_BASE_URL=http://127.0.0.1:8000/api/v1
```

The backend CORS configuration must match the actual frontend origin.

See the [Frontend Documentation](frontend/README.md).

---

### 9.2 Backend

From the repository root:

```bash
cd backend
python -m venv .venv
```

On Windows PowerShell:

```powershell
.\.venv\Scripts\Activate.ps1
python -m pip install -r requirements.txt
Copy-Item .env.example .env
```

Configure the following environment variables privately:

```env
APP_ENV=development
DEBUG=false
BACKEND_HOST=127.0.0.1
BACKEND_PORT=8000
FRONTEND_URL=http://localhost:5173
DATABASE_URL=
SUPABASE_URL=
SUPABASE_PUBLISHABLE_KEY=
```

An authorized development database and restricted runtime database role are required.

For fresh database provisioning, follow the backend migration documentation. Never run migrations against an existing shared database without coordination.

Start the backend:

```bash
python -m uvicorn app.main:app --host 127.0.0.1 --port 8000
```

Backend endpoints:

- API Documentation: http://127.0.0.1:8000/docs
- Health Check: http://127.0.0.1:8000/health
- Database Health: http://127.0.0.1:8000/health/db

See the [Backend Documentation](backend/README.md).

---

### 9.3 AI Document Extraction Service

From the repository root:

```bash
cd ai
python -m venv .venv
```

On Windows PowerShell:

```powershell
.\.venv\Scripts\Activate.ps1

python -m pip install -r requirements-runtime.txt httpx==0.28.1
```

Configure the locally installed Tesseract executable and English language data.

Example:

```powershell
$env:TESSERACT_CMD = "C:\Program Files\Tesseract-OCR\tesseract.exe"

& $env:TESSERACT_CMD --list-langs
```

For a new standalone local service, generate a private token:

```powershell
$env:FAIRTENDER_AI_TOKEN = python -c "import secrets; print(secrets.token_urlsafe(32))"
```

Start the service:

```bash
python -m uvicorn src.api:app --host 127.0.0.1 --port 8001 --workers 1 --no-access-log
```

AI endpoints:

- API Documentation: http://127.0.0.1:8001/docs
- Health Check: http://127.0.0.1:8001/health

Run live smoke tests from an environment containing the same private service token:

```bash
python -m scripts.smoke_api
```

The tracked smoke-test fixtures use a December 2026 validity window.

For shared backend integration, provision the same token securely to both services. Do not regenerate an active shared service token.

See the [AI Demonstration Runbook](ai/docs/demo_runbook.md).

---

### 9.4 Cardano Service

From the repository root:

```bash
cd blockchain/cardano
npm ci
```

Configure the authorized Preprod environment, test wallets, Blockfrost access, API authentication token, and coordinator verification key according to the Cardano documentation.

Example non-secret settings:

```env
CARDANO_NETWORK=preprod
CARDANO_API_HOST=127.0.0.1
CARDANO_API_PORT=3005
CARDANO_AUTH_MODE=DEMO
```

Never commit wallet secrets, signing keys or actual API credentials.

Run local tests:

```bash
node --test tests/*.test.mjs
```

After authorized provisioning, start the REST service:

```bash
npm start
```

Health endpoint:

http://127.0.0.1:3005/health

Cardano execution is restricted to the Preprod test network. Live transaction submission and runtime signing must remain disabled until the required integration approvals and safety checks are complete.

See the [Cardano Documentation](blockchain/cardano/README.md).

---

### 9.5 Midnight Verification

From the repository root:

```bash
cd blockchain/midnight
npm ci
```

Install a compatible Compact compiler and required Midnight proving parameters.

Compile the contract:

```bash
npm run compile:compact
```

Run TypeScript validation and tests:

```bash
npm run typecheck
npm test
```

Compiled Compact artifacts and local proving parameter caches are excluded from Git and must be generated or provisioned separately.

The module contains proof-generation, proof-verification and integration code. Successful compilation, proof execution and compatibility with the backend must be verified before enabling live verification.

See the [Midnight Documentation](blockchain/midnight/README.md).

---

## 10. Local Service Architecture

| Service | Default Local Address |
|---|---|
| Frontend | http://localhost:5173 |
| Backend | http://127.0.0.1:8000 |
| AI Extraction | http://127.0.0.1:8001 |
| Cardano REST API | http://127.0.0.1:3005 |
| Database | Supabase PostgreSQL |
| Midnight | Local proving environment or configured proof provider |

---

## 11. Demonstration Guide

The frontend provides two execution modes.

### Demo Mode

A complete synthetic procurement scenario that demonstrates:

1. Buyer login and tender management.
2. Supplier quotation preparation.
3. AI document analysis interface.
4. Confidential bidding workflow.
5. Simulated Midnight verification.
6. Deterministic supplier evaluation.
7. Contract award.
8. Simulated escrow funding.
9. Supplier delivery submission.
10. Buyer inspection and acceptance.
11. Simulated payment release.
12. Auditor reports.

The seeded demonstration tender is:

**FT-2026-001 — Computer Laboratory Equipment Procurement**

- Quantity: 20 laptops.
- Maximum budget: LKR 2,500,000.
- Synthetic winner: LankaTech Solutions.
- Winning quotation: LKR 2,100,000.

Use the frontend competition demo guide for the complete walkthrough.

### Integration Mode

Connects the frontend to the real backend API.

Verified local integration functionality includes:

- Actual buyer authentication.
- Actual supplier authentication.
- Organization and role retrieval.
- Supabase PostgreSQL connectivity.
- Tender API connectivity.
- Quotation API connectivity.
- Retrieval of existing buyer tender records.

Additional write operations and blockchain features require coordinated integration testing.

---

## 12. Testing and Technical Evidence

### Live AI Verification

The AI service passed eight live HTTP smoke tests on Python 3.11.5.

| Test | Result |
|---|---|
| AI service health | PASS |
| Digital PDF extraction | PASS |
| Scanned PDF extraction | PASS |
| Incorrect financial total detection | PASS |
| Missing-field detection | PASS |
| Corrupted PDF handling | PASS |
| Unauthorized request rejection | PASS |
| Invalid UUID rejection | PASS |

**Result: 8/8 smoke tests passed.**

This result represents the tested scenarios, not general-purpose extraction accuracy.

### AI Development Evaluation

The AI module's documented development evaluation reports:

| Metric | Result |
|---|---:|
| Held-out field exact match | 96.79% |
| Completely correct held-out documents | 0/20 |
| OCR character error rate | 2.25% |
| OCR word error rate | 5.78% |
| Known validation outcomes | 30/30 |
| Automated tests | 138/138 |
| Measured HTTP requests | 40/40 |

These are module-level experimental results from documented datasets and local test conditions.

Human review remains essential before accepting extracted information.

### Backend Integration Verification

The local backend integration baseline successfully demonstrated:

- FastAPI service startup.
- Actual Supabase database connectivity.
- Frontend CORS configuration.
- Buyer and supplier authentication.
- Organization-context retrieval.
- Tender and quotation API requests.

The verified backend baseline was commit `b81e6a0`. The newer consolidated backend implementation requires additional regression testing.

### Cardano Verification

Four live Python Cardano adapter checks passed:

- Cardano service health.
- Historical anchor operation retrieval.
- Blockchain commitment verification.
- Final service idle-state verification.

The historical tender rule commitment had 36,744 confirmations at the recorded verification time.

---

## 13. Actual Cardano Testnet Evidence

The following transactions are historical Cardano Preprod test transactions.

| Transaction | Explorer |
|---|---|
| Tender rule commitment | [View transaction](https://preprod.cardanoscan.io/transaction/b386b19808b9a28affe61177bd4c5de75b4d5c63b864ff95ef4b6119f4866bbd) |
| Smart contract escrow lock | [View transaction](https://preprod.cardanoscan.io/transaction/5be390f452119a4422fa0e7718df81e0eefbe2fd647a2abe187be12e1a05108d) |
| Authorized payment release | [View transaction](https://preprod.cardanoscan.io/transaction/2545326c40da4becf599a10cd70f37cc35f5ff3bdeb89ce1a37bb34cad33ae1a) |
| Authorized refund | [View transaction](https://preprod.cardanoscan.io/transaction/dbc64c5bb533a52c28d070b887e4d96e52f4e9e938de0400b2c3734cfe69196d) |

These transactions demonstrate standalone Cardano commitment and escrow functionality.

They are not transactions generated by the current synthetic frontend tender.

The escrow demonstration uses 5 test ADA independently of the commercial contract value in LKR.

---

## 14. Security and Privacy

FairTender AI follows these development security principles:

- Restricted database runtime permissions.
- Role-based and organization-scoped authorization.
- Private quotation document handling.
- Cryptographic commitment verification.
- Authenticated internal service communication.
- Separate coordinator signing and wallet keys.
- Transaction reconciliation before retrying uncertain operations.
- Testnet-only blockchain execution.
- No database passwords, private keys or seed phrases in version control.
- No sensitive quotation documents published on public blockchains.
- Human review before final quotation confirmation.

The prototype is not an independently audited production procurement or financial system.

---

## 15. Innovation

FairTender AI goes beyond conventional procurement digitization by combining:

### Intelligent Automation

AI reduces manual document processing and identifies quotation inconsistencies.

### Privacy-Preserving Verification

Midnight provides a foundation for verifying procurement decisions while minimizing disclosure of sensitive bid information.

### Tamper-Evident Procurement

Cardano commitments support independent verification of procurement rules and registered bid information.

### Conditional Payment Settlement

Smart contract escrow supports authorized release and refund paths under predefined conditions.

### Accountability

Role-based workflows and audit records improve procurement traceability.

---

## 16. Real-World Applications

- University equipment procurement.
- Government procurement systems.
- Private-sector supplier management.
- Healthcare equipment procurement.
- NGO and development-project purchasing.
- SME supply-chain procurement.

The solution is designed to support existing procurement processes rather than require buyers and suppliers to replace all their current infrastructure.

---

## 17. Sustainability and Future Development

Potential adoption models include:

- Subscription-based procurement management.
- Institutional licensing.
- Usage-based document-processing services.
- Enterprise procurement integration.
- Optional audit and verification services.

Future development priorities include:

- Complete cross-module integration.
- Independent security and smart contract audits.
- Stronger cryptographic binding between eligibility attestations, registered bids and proof outputs.
- Production-ready deployment infrastructure.
- Expanded quotation document support.
- Real-world procurement pilot studies.
- Regulatory and operational compliance assessment.

---

## 18. Current Implementation Status

| Component | Status |
|---|---|
| Frontend application | Implemented and running |
| Complete synthetic UI workflow | Available |
| FastAPI backend | Implemented and running |
| Supabase database connectivity | Live verified |
| Buyer and supplier authentication | Live verified |
| Existing tender retrieval | Live verified |
| Standalone AI extraction | 8/8 live smoke tests passed |
| Cardano REST service | Live verified |
| Python Cardano adapter | Live verified |
| Cardano commitment | Historical testnet verified |
| Cardano escrow release and refund | Historical testnet verified |
| Midnight proof implementation | Source integrated; independent runtime verification pending |
| AI extraction through complete live UI | Pending final integration |
| Complete procurement-to-payment live workflow | Pending final integration |

All five core modules are consolidated into the main branch.

The submission represents a hackathon prototype with verified individual components, partial live integration, and a complete synthetic workflow demonstration.

---

## Adoption Brief

### Target Users

FairTender AI is designed for organizations that regularly manage procurement processes, including:

- Universities and educational institutions.
- Government departments and public-sector organizations.
- Private companies and manufacturing businesses.
- NGOs and development organizations.
- Small and medium-sized enterprises.

Suppliers benefit from simplified quotation submission, fair evaluation and improved payment accountability, while auditors benefit from traceable procurement records.

### Who Pays?

FairTender AI proposes a B2B and B2G business model in which purchasing organizations pay for access to the platform.

Potential revenue streams include:

- **Subscription plans:** Monthly or annual subscriptions for businesses.
- **Institutional licensing:** Dedicated procurement solutions for universities and government institutions.
- **Usage-based pricing:** Charges based on document processing and procurement volume.
- **Enterprise integration:** Customized integration with existing procurement and ERP systems.
- **Premium audit services:** Advanced reporting and verification capabilities.

Suppliers could access essential quotation submission features free of charge, reducing barriers to participation.

### Why Blockchain Adds Value

Traditional procurement databases depend heavily on trust in the organization managing the system. FairTender AI introduces complementary blockchain-based verification mechanisms.

| Technology | Real-World Value |
|---|---|
| Cardano commitments | Make unauthorized modifications to procurement rules and committed bid records detectable. |
| Midnight zero-knowledge proofs | Support verification of supplier selection while protecting confidential bid information. |
| Cardano smart contract escrow | Enforce predefined payment release and refund conditions. |
| Blockchain transaction records | Provide independently verifiable evidence for procurement auditing. |
| Off-chain storage | Protect sensitive documents and reduce blockchain storage costs. |

Blockchain is used selectively where independent verification and programmable settlement provide meaningful benefits. Ordinary application operations remain off-chain for efficiency and privacy.

### Adoption Strategy

**Phase 1 — University Pilot**

Introduce FairTender AI for small-scale university equipment procurement using synthetic and controlled development environments.

**Phase 2 — SME Adoption**

Extend the platform to private businesses seeking affordable procurement automation and supplier management.

**Phase 3 — Institutional Expansion**

Integrate with existing enterprise procurement systems and explore public-sector adoption following security audits and regulatory assessment.

### Long-Term Sustainability

FairTender AI adopts a hybrid architecture to minimize unnecessary blockchain transactions and infrastructure costs.

AI-powered document processing can reduce manual administrative work, while subscription revenue and institutional licensing could support infrastructure, maintenance, security audits and continuous development.

The current hackathon prototype provides a foundation for future commercialization. Production adoption requires complete integration testing, security audits, regulatory compliance and real-world pilot validation.

## 19. Team Responsibilities

### Team BlockVibe

| Member | Responsibility |
|---|---|
| Member 1 | Frontend Engineering and UI/UX |
| Member 2 | Backend Engineering and System Integration |
| Member 3 | AI Engineering and Document Processing |
| Member 4 | Midnight Blockchain and Zero-Knowledge Verification |
| Member 5 | Cardano Blockchain and Smart Contract Engineering |

---

## 20. Documentation

- [Frontend Documentation](frontend/README.md)
- [Backend Documentation](backend/README.md)
- [AI Documentation](ai/README.md)
- [AI Demonstration Runbook](ai/docs/demo_runbook.md)
- [Cardano Documentation](blockchain/cardano/README.md)
- [Midnight Documentation](blockchain/midnight/README.md)
- [Project Documentation](docs/)

---

## 21. Demonstration Video

Watch the official FairTender AI project demonstration:

[Watch Demo Video on YouTube](https://youtu.be/FOHxkoH1PWA?si=qWsAtRTKm98kIlge)

Developed by Team BlockVibe for UniHack 2026.
---

## 22. License

The project is distributed under the Apache License 2.0.

See the [LICENSE](LICENSE) file for details.

---

**FairTender AI — Private Quotations. Verifiable Decisions. Secure Payments.**

Developed by Team BlockVibe for UniHack 2026.
