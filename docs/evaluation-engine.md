# FairTender - Deterministic Evaluation Engine

## Implementation

backend/app/services/evaluation_engine.py

## Algorithm

Algorithm version: draft-1

Evaluation method: lowest_price_eligible

The engine evaluates all supplied accepted quotations
using deterministic procurement rules.

## Proposed Eligibility Policy

- Supplier organization must be active.
- Quotation price must not exceed the tender budget.
- Every requested tender item must be covered.
- One quotation line per requested item.
- Quantities must match the requested quantities.
- Minimum numeric specifications must be satisfied.
- Other specifications require exact typed matching.
- Minimum warranty requirements must be satisfied.
- Maximum delivery period must be satisfied.
- Quotation must remain valid at the submission deadline.
- Required supplier credentials must be verified.

## Winner Selection

Eligible bids are ranked by ascending total_price_minor.

Equal prices are resolved using the earliest accepted
submission_sequence.

All ineligible bids retain their disqualification reasons.

If no eligible bids exist, no winner is selected.

## Integrity Protection

The engine rejects duplicate quotation identities,
duplicate supplier quotations, duplicate submission
sequences, inconsistent financial records, foreign
quotation items and unsupported procurement rules.

## Verification

Evaluation engine tests: 21/21.
Combined regression tests: 65/65.
Cumulative backend development checks: 604.
Registered API operations: 26.

## Current Limitations

The evaluation policy is provisional pending final
agreement with the Midnight integration team.

The engine does not persist evaluation records,
verify frozen bid-set completeness, generate proofs
or award contracts.

Historical supplier credential snapshots are required
for reproducible eligibility verification.

No actual blockchain or AI request is performed.

