# FairTender AI — Cardano starter (Preprod only)

Source overlay for `blockchain/cardano/` on `feature/cardano`, based on the repository's `develop` directory layout. This is a testnet-only hackathon starter, not an audited production escrow or a deployed application.

## Setup (PowerShell, from repository root)

```powershell
cd blockchain/cardano
npm init -y
npm pkg set type=module
npm install @meshsdk/core @meshsdk/wallet dotenv bip39
aiken new blockvibe/escrow
```

Extract the source ZIP contents into `blockchain/cardano/` after the Aiken scaffold is generated. The ZIP intentionally does not include `aiken.toml` or the package lock. Keep the generated Aiken configuration; ensure Plutus V3. Commit the generated lock files after a successful build. Copy `.env.example` to `.env` and enter your Preprod Blockfrost project ID. Never use mainnet credentials.

```powershell
Copy-Item .env.example .env
node --test tests/*.test.mjs
cd escrow
aiken check
aiken build
cd ..
node scripts/demo.mjs init
node scripts/demo.mjs addresses
```

Fund buyer and coordinator at https://docs.cardano.org/cardano-testnet/tools/faucet/ (supplier only needs test ADA for adversarial spending attempts). Wait for confirmations. `node scripts/demo.mjs balance buyer` checks funds. Split buyer and coordinator wallets with `node scripts/demo.mjs split buyer` and `node scripts/demo.mjs split coordinator`. Wait for confirmation after each submitted transaction. Ensure each has multiple ADA-only UTxOs for collateral and fees.

## Commitment workflow

```powershell
node scripts/demo.mjs fixture
node scripts/demo.mjs anchor rule <rule_commitment>
node scripts/demo.mjs anchor bid <first_bid_commitment>
node scripts/demo.mjs anchor bid <second_bid_commitment>
node scripts/demo.mjs anchor bid <third_bid_commitment>
node scripts/demo.mjs anchor frozen <frozen_bid_set>
node scripts/demo.mjs verify-anchor <confirmed_tx_hash> <kind> <digest>
```

Replace all angle-bracket placeholders (do not type the brackets). Run sequentially and confirm each transaction before submitting the next. Fixture is synthetic; salts and private prices stay in ignored `.local/fixture.json`. Metadata label 674 contains only a protocol tag, event type and 32-byte digest in hex. The frozen set includes all timely registered bids, including ineligible bids. The hash and canonical encoding are proposals; agree with Members 2 and 4 before integration. Midnight may need a circuit-compatible commitment and explicit binding between the two representations. Independent verification also needs a trusted anchor wallet address and off-chain expected digest.

## Escrow workflow

```powershell
node scripts/demo.mjs demo-auth 15 release
node scripts/demo.mjs lock release
node scripts/demo.mjs release release <lock_tx_hash> <output_index>
node scripts/demo.mjs demo-auth 5 refund
node scripts/demo.mjs lock refund
node scripts/demo.mjs refund refund <second_lock_tx_hash> <output_index>
```

Wait for each lock confirmation; inspect the actual script output index (not always 0) on the explorer. Refund only after the second deadline plus a few seconds. A demo signing key is intentionally separate from the Cardano wallet key; DEMO envelopes cannot pass default VERIFIED mode. This demo authorization does not verify a real Midnight proof. The coordinator's Cardano release signature represents trusted delivery confirmation; the coordinator must sign only after actual delivery approval. The demo CLI assumes approval for the test. The Aiken validator allows only coordinator-authorized release before deadline or buyer-authorized refund after deadline, with full ADA-only escrow value paid to the appropriate key. Fees are paid from the signing wallet. One escrow UTxO per settlement; no batching. Dispute/arbitration is not implemented.

## Before integration

- `src/anchor.mjs`, `src/escrow.mjs` provide callable transaction-building functions for Member 2. CLI is a local demo, not an authenticated HTTP service. Wire through authenticated internal service/adapter; do not expose a mnemonic or raw signing function to clients.
- Member 2 must persist the verified tender ID, winner ID, rule commitment, frozen set, proof reference, buyer/supplier/coordinator addresses, amount in integer lovelace, expiry/deadline and unique escrow ID. Enforce idempotency and a single accepted escrow per tender with a database unique constraint and transaction reconciliation.
- A verified authorization must be signed only by the trusted coordinator after real Midnight verification and validation of the matching public inputs, anchor records and supplier wallet ownership. Use an independently configured trusted public key. The demo CLI deliberately has no production VERIFIED signing path.
- A Cardano spending validator does not run when someone sends funds to its address. Verify the lock transaction's buyer funding, expected script address, exact inline datum, amount, output index and confirmation before recording an official escrow. A random deposit at that script address is not an authorized escrow.
- Do not expose winning prices/identity beyond the intended public scope: escrow addresses, amount, hashes and settlement are public on Cardano. Use synthetic data and separate test-only wallets. Public identifiers that are guessable are not anonymized merely by hashing them.
- Confirm transactions and record tx IDs, block and UTxO references in the backend. Never report a submitted tx as confirmed; handle retries and chain rollback. Negative tests: wrong signer (use funded buyer for release), wrong output/amount (modify builder for a local test), early refund, late release, double spend, tampered proof authorization, duplicate tender and altered anchor. An early refund rejected by the CLI is not evidence of validator-level rejection: construct an invalid transaction with an early slot to test the validator separately. Avoid submitting intentionally invalid transactions; use script evaluation.

## Verification status

Node syntax checks and four unit tests passed in the generation environment. Aiken compiler, Mesh SDK runtime and live Preprod transactions have not been exercised there; validate on your machine. SDK APIs follow Mesh's documented headless wallet and Plutus V3 transaction builder patterns. Do not deploy on mainnet.

References: https://meshjs.dev/apis/wallets/meshwallet ; https://meshjs.dev/apis/txbuilder/smart-contracts ; https://aiken-lang.org/fundamentals/getting-started ; https://aiken-lang.github.io/stdlib/aiken/interval.html
