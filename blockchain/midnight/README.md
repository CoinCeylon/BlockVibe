# FairTender AI - Midnight module (Member 04)

This folder is the isolated work area for Member 04: Midnight and Zero-Knowledge Proof verification.

## Important

This is a starter implementation, not the completed FairTender ZK system.

- `src/selection/selection.ts` is an ordinary TypeScript reference model.
- `contracts/fair_tender.compact` is a first Compact proof primitive.
- Neither file alone proves that the final winner matches a frozen registered bid set.
- Do not describe the current starter as a complete ZK procurement solution.

## 1. Check your Git branch

From the repository root:

```bash
git branch --show-current
git status
```

Continue only if the branch is `feature/midnight`.

## 2. Install Node dependencies

Run from this `midnight/` directory:

```bash
npm install
```

## 3. Run the TypeScript reference tests

```bash
npm run typecheck
npm test
```

These tests validate the application-side expected selection behavior. They do not generate Midnight proofs.

## 4. Install Compact on Windows

Midnight's current official guidance recommends developing through WSL2 on Windows.

Open Ubuntu (WSL), install the current compatible Compact toolchain, and verify it:

```bash
compact --version
```

For the current Ledger 9 public networks, the official compatibility guidance identifies Compact toolchain 0.36.1 and language version 0.28.0. Confirm the compatibility matrix before changing versions.

## 5. Compile the Compact contract

From the `midnight/` directory in the WSL terminal:

```bash
npm run compile:compact
```

The command expects the Compact compiler to be installed and available in the WSL PATH.

## 6. What this first milestone proves

The Compact circuit accepts private candidate and competitor values and proves:
- the proposed winner is eligible; and
- any eligible competitor has a strictly higher price.

Equal-price cases are intentionally not accepted by this first circuit. The complete contract must add the canonical supplier-ID tie-breaker and bind all private bid data to the frozen bid-set commitment.

## 7. Security rules

- Never commit `.env` files, seed phrases, mnemonics or private keys.
- Never put raw bid prices or private salts in public ledger state.
- Do not use floating-point arithmetic for prices.
- Do not treat TypeScript selection output as a ZK proof.
- Do not claim Preprod deployment unless it has actually succeeded and has a verifiable transaction/contract reference.
