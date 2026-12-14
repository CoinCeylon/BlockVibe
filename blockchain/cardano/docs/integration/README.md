# FairTender Cardano handoff

Source checkpoint: `6957922` (`feature/cardano`). DEMO / Preprod only.

- `cardano-api-contract.md`: complete human-readable interface and open decisions.
- `openapi.json`: OpenAPI 3.0.3, hand-authored; import into Swagger Editor or Postman for schema review.
- `api-examples.json`: synthetic requests, responses and errors.
- `commitment-test-vectors.json`: deterministic commitment bytes/digests and an Ed25519 verification vector with a throwaway public key.

No real credentials. Examples are deliberately non-runnable against the deployed server. No live transactions were submitted while generating these documents. The JSON examples were checked against the documented schemas and commitment hashes checked independently. Full OpenAPI conformance tooling and live REST mutation tests were not run.

Copy this folder into `blockchain/cardano/docs/integration/` on the Cardano branch. Share with Members 2 and 4. Do not merge into main yet.
