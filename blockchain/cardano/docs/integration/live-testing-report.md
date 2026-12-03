# FairTender Cardano Live Integration Testing

## 1. Environment

- Project: FairTender
- Team: BlockVibe
- Component: Cardano blockchain and escrow
- Network: Cardano Preprod testnet
- Authorization mode: DEMO
- Testing date: 2026-12-03
- Implementation reference: ebedc9a
- Commitment protocol reference: 785ab15

All financial transactions use test ADA.
No production funds or genuine Midnight proofs are involved.

## 2. Automated Regression Testing

| Test category | Passed |
|---|---:|
| Original regression tests | 54 |
| Settlement verification polling | 7 |
| Settlement reconciliation | 6 |
| Total | 67 |

Failed: 0.

## 3. REST API Validation

- API health check passed.
- Bearer token authentication tested.
- Invalid commitment rejected with HTTP 400.
- Unknown escrow rejected with HTTP 404.
- Malformed JSON rejected with HTTP 400.
- Confirmed commitment verification passed.

## 4. Supplier Release Workflow

Tender: DEMO-001

Escrow amount: 5000000 lovelace.

Lock transaction:
5be390f452119a4422fa0e7718df81e0eefbe2fd647a2abe187be12e1a05108d

Settlement transaction:
2545326c40da4becf599a10cd70f37cc35f5ff3bdeb89ce1a37bb34cad33ae1a

Results:

- Live REST escrow locking passed.
- Original escrow output independently verified.
- Duplicate lock request returned the original transaction.
- Supplier release transaction confirmed.
- Original escrow input consumed.
- Correct release redeemer verified.
- Supplier received exactly 5000000 lovelace.
- Settlement fee: 244433 lovelace.
- Duplicate release returned the original settlement.
- Refund after release rejected with HTTP 409.
- Final blockchain status: RELEASED.
- Final operation journal state: COMPLETED.

Explorer:
https://preprod.cardanoscan.io/transaction/2545326c40da4becf599a10cd70f37cc35f5ff3bdeb89ce1a37bb34cad33ae1a

## 5. Settlement Reliability Incident

The original supplier release transaction confirmed successfully,
but immediate independent settlement verification returned
SETTLEMENT_UNVERIFIED.

The local journal entered RECONCILIATION_REQUIRED.

Subsequent blockchain queries verified the correct supplier payment.

The exact initial verification response was not recorded.
The observations were consistent with delayed provider indexing.

The implementation was improved with:

- Bounded settlement verification polling.
- Maximum 15 verification attempts.
- Polling interval of 3000 milliseconds.
- Verification-only retries.
- Known settlement hash reconciliation.
- Preservation of reconciliation history.
- Duplicate settlement protection.

The original supplier settlement journal was safely reconciled
to COMPLETED without submitting another payment.

Reliability fix commit: ebedc9a.

## 6. UUID-Based Refund Fixture

Tender UUID:
1d806a43-c95c-4040-8e34-715b3dd81e78

Winning quotation UUID:
54f54927-3dfd-4d98-a532-96cdc907f7fa

Supplier organization UUID:
d40b93cb-6fe5-45bc-b95b-93318f5635d8

The fixture contains three synthetic quotations.

The winning quotation is selected using a demonstration
minimum RAM eligibility rule and lowest eligible price.

These rules are not the finalized procurement or Midnight
verification protocol.

## 7. Live REST Commitment Publication

Rule commitment:
db2fc65bd495fe496f5a9956af4bcad866f865e3dc82884d1c42f11a5e72088d

Rule anchor transaction:
23dbbf98d63ff251c964edb901bbbd811a9fb5e8edc34399a96b2a4307dc0c2b

Frozen bid-set commitment:
7637f5c40b35c7cd48a330b4ffcb44d7baceed39cc4b1b9d83b67b0bde6232a1

Frozen bid-set anchor transaction:
56af83531fb8e5d1dc37dc2111c05414a89f4f8b276f21aaa7cdab72cba0de5d

Both anchors were published through the REST API
and independently verified with two confirmations.

Individual bid anchoring was not repeated in this REST test.

## 8. Buyer Refund Workflow

Escrow amount: 5000000 lovelace.

Lock transaction:
8005f2d45e4798f1569019ebfc89c080ee928b680b3f963fedc343037d15f598

Refund transaction:
dbc64c5bb533a52c28d070b887e4d96e52f4e9e938de0400b2c3734cfe69196d

Results:

- UUID-based DEMO authorization passed.
- Live REST escrow locking passed.
- Premature refund rejected with HTTP 409.
- Original escrow remained locked.
- No premature settlement journal was created.
- Refund after deadline succeeded.
- REST API returned REFUNDED directly.
- Duplicate refund returned the original transaction.
- Release after refund rejected with HTTP 409.
- Final blockchain status: REFUNDED.
- Final operation journal state: COMPLETED.
- Journal error: null.
- Reconciliation required: false.

Refund transaction fee: 244837 lovelace.

Explorer:
https://preprod.cardanoscan.io/transaction/dbc64c5bb533a52c28d070b887e4d96e52f4e9e938de0400b2c3734cfe69196d

## 9. Final Independent Refund Verification

All 11 checks passed:

1. Correct transaction hash.
2. Valid smart contract execution.
3. Sufficient confirmation depth.
4. Original escrow output spent by the refund.
5. Original escrow input consumed.
6. Buyer received exactly 5000000 lovelace.
7. Correct refund redeemer.
8. Settlement journal completed.
9. Correct journal settlement action.
10. Journal transaction hash matches.
11. Correct journal result and recipient.

Observed confirmation depth: 13.

## 10. Integration Compatibility

The settlement reliability improvements do not change:

- Commitment encoding.
- Canonical JSON representation.
- SHA-256 hashing.
- Private salt format.
- Anchor API request format.
- Authorization payload.
- Ed25519 signing format.
- Supported identifier requirements.

New procurement records should consistently use lowercase
canonical UUID strings.

The winner_id and bid_id represent quotation UUIDs.
Supplier organization UUIDs are maintained separately.

## 11. Current Limitations

- The service operates in DEMO authorization mode.
- Genuine Midnight proof verification is not implemented.
- VERIFIED coordinator authorization remains pending.
- The Cardano validator does not directly verify Midnight proofs.
- FastAPI adapter integration remains pending.
- Final procurement payloads require cross-component agreement.
- Joint end-to-end testing remains pending.
- The local operation journal is not a distributed database.
- Unknown submissions require manual reconciliation.
- Settlement polling does not retry thrown provider errors.
- Exact HTTP error codes for the negative settlement requests
  require confirmation from server logs.
- The live refund succeeded with the updated verifier, but the
  number of polling attempts was not captured in this report.

## 12. Conclusion

The independent Cardano DEMO component has successfully
demonstrated live commitment publication, escrow locking,
supplier payment, buyer refund, settlement verification,
persistent journal recovery and duplicate settlement protection
on Cardano Preprod.

The component is ready for staged backend integration,
subject to final shared interface agreements and the
remaining verified authorization requirements.
