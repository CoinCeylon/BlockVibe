# FairTender AI - Member 04 architecture notes

## Purpose

Member 04 owns the Midnight Compact contract and the zero-knowledge verification component.

The intended final statement is:

> For the frozen set of registered bids and the committed procurement rule,
> the selected supplier is eligible and no other eligible registered supplier
> has a better price under the deterministic tie-break rule.

## Privacy boundary

Private:
- individual bid prices;
- private commitment salts;
- private witness values;
- confidential quotation contents.

Potentially public:
- tender identifier;
- procurement rule commitment;
- frozen bid-set commitment;
- winner identifier (if the team decides to disclose it);
- proof verification status and transaction references.

Never place raw losing prices or private salts in public ledger state.

## Current implementation status

### Implemented in this starter

- TypeScript reference selection function using bigint.
- Eligibility filtering.
- Deterministic supplier-ID tie-breaker in the reference function.
- Duplicate supplier ID and input-range checks.
- A minimal Compact pairwise proof primitive.

### Not implemented yet

- Bid commitment construction shared with Member 02 and Member 05.
- Binding to tender ID and original rule commitment.
- Binding to the complete frozen bid-set commitment.
- Proof that every registered bid was included.
- Cryptographic binding of supplier ID to each private price.
- Compact-level deterministic tie-breaking.
- Midnight.js witness implementation and deployment flow.
- Local devnet / Preprod integration.

The TypeScript selection function is a reference model only. It is not cryptographic verification.

The Compact circuit is a first proof primitive only. It is not yet the complete FairTender winner-selection proof.

## Next engineering milestones

1. Compile the Compact proof primitive using the network-compatible toolchain.
2. Agree canonical bid encoding and commitment format with Member 02 and Member 05.
3. Design a fixed-size three-to-five-bid private witness model.
4. Prove that the private witness opens the frozen bid-set commitment.
5. Prove eligibility and winner selection across every registered bid.
6. Bind the proof to tender ID, rule commitment and snapshot.
7. Test tampering, omission, replay and privacy.
8. Integrate with the actual Midnight proving and verification workflow.
