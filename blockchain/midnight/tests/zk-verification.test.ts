import { describe, expect, it } from "vitest";
import {
  buildCardanoHandoff,
  deriveExternalFrozenBidSet,
  evaluateAndProveTender,
  generateTenderProof,
  verifyTenderProof,
  type CommittedBid,
  type TenderEvaluationInput
} from "../src/index.js";

const TENDER_ID = "10000000-0000-4000-8000-000000000001";
const OTHER_TENDER_ID = "10000000-0000-4000-8000-000000000099";
const RULE_COMMITMENT = "817b9d3fc61265f8df40fd88fb012cbef671c5b76a4a44a072f405972c2fceed";
const FROZEN_SALT = "04".repeat(32);

function makeBid(
  index: number,
  price: bigint,
  eligible = true,
  sequence = index
): CommittedBid {
  const hexByte = String(index + 1).padStart(2, "0");
  return {
    bidId: `20000000-0000-4000-8000-${String(index).padStart(12, "0")}`,
    supplierId: `30000000-0000-4000-8000-${String(index).padStart(12, "0")}`,
    acceptedSequence: sequence,
    totalPriceMinor: price,
    eligible,
    salt: hexByte.repeat(32)
  };
}

describe("Midnight Real ZK Proof Generation & Verification", () => {
  it(
    "generates and cryptographically verifies a real ZK proof for lowest eligible bid (excluding cheaper ineligible bid)",
    async () => {
      const bids: CommittedBid[] = [
        makeBid(1, 125000n, true, 1),
        makeBid(2, 110000n, true, 2),
        makeBid(3, 95000n, false, 3) // cheaper but ineligible
      ];

      const input: TenderEvaluationInput = {
        tenderId: TENDER_ID,
        ruleVersion: 1,
        ruleCommitment: RULE_COMMITMENT,
        frozenSalt: FROZEN_SALT,
        bids
      };

      const result = await evaluateAndProveTender(input);

      expect(result.verification.verified).toBe(true);
      expect(result.verification.status).toBe("verified");
      expect(result.verification.winnerId).toBe(bids[1]!.bidId);
      expect(result.verification.winnerSupplierId).toBe(bids[1]!.supplierId);
      expect(result.backendPayload.verified).toBe(true);
      expect(result.backendPayload.status).toBe("verified");
      expect(result.backendPayload.proof_ref).toMatch(/^midnight:v1:[0-9a-f]{64}$/);
      expect(result.cardanoHandoff).not.toBeNull();
      expect(result.cardanoHandoff?.winner_id).toBe(bids[1]!.bidId);
      expect(result.cardanoHandoff?.proof_ref).toBe(
        result.backendPayload.proof_ref
      );
    },
    120_000
  );

  it(
    "proves earliest acceptedSequence tie-breaking across 5 bids",
    async () => {
      const bids: CommittedBid[] = [
        makeBid(1, 100000n, true, 4),
        makeBid(2, 100000n, true, 2), // tied lowest, earliest eligible
        makeBid(3, 120000n, true, 3),
        makeBid(4, 90000n, false, 1), // ineligible
        makeBid(5, 130000n, true, 5)
      ];

      const result = await evaluateAndProveTender({
        tenderId: TENDER_ID,
        ruleVersion: 2,
        ruleCommitment: RULE_COMMITMENT,
        frozenSalt: FROZEN_SALT,
        bids
      });

      expect(result.verification.verified).toBe(true);
      expect(result.verification.winnerId).toBe(bids[1]!.bidId);
      expect(result.verification.publicInputs.bidCount).toBe(5);
      expect(result.verification.publicInputs.ruleVersion).toBe(2);
    },
    120_000
  );

  it(
    "proves NO_ELIGIBLE_BID when all quotations are ineligible and blocks Cardano handoff",
    async () => {
      const bids: CommittedBid[] = [
        makeBid(1, 100000n, false, 1),
        makeBid(2, 110000n, false, 2),
        makeBid(3, 120000n, false, 3)
      ];

      const result = await evaluateAndProveTender({
        tenderId: TENDER_ID,
        ruleVersion: 1,
        ruleCommitment: RULE_COMMITMENT,
        frozenSalt: FROZEN_SALT,
        bids
      });

      expect(result.verification.verified).toBe(true);
      expect(result.verification.winnerId).toBeNull();
      expect(result.verification.publicInputs.hasWinner).toBe(false);
      expect(result.cardanoHandoff).toBeNull();
    },
    600_000
  );

  it(
    "rejects placeholder proofs, tampered proof bytes, wrong tender, wrong winner, and wrong frozen bid set",
    async () => {
      const bids: CommittedBid[] = [
        makeBid(1, 125000n, true, 1),
        makeBid(2, 110000n, true, 2),
        makeBid(3, 130000n, true, 3)
      ];

      const artifact = await generateTenderProof({
        tenderId: TENDER_ID,
        ruleVersion: 1,
        ruleCommitment: RULE_COMMITMENT,
        frozenSalt: FROZEN_SALT,
        bids
      });

      // 1. Missing proof
      const missingRes = await verifyTenderProof(null);
      expect(missingRes.verified).toBe(false);
      expect(missingRes.errorCode).toBe("MISSING_PROOF_ARTIFACT");
      expect(buildCardanoHandoff(missingRes)).toBeNull();

      // 2. Old Cardano placeholder rejected
      const placeholderRes = await verifyTenderProof({
        ...artifact,
        proofRef: "DEMO-NOT-A-MIDNIGHT-PROOF"
      });
      expect(placeholderRes.verified).toBe(false);
      expect(placeholderRes.errorCode).toBe("PLACEHOLDER_OR_INVALID_PROOF_REF");

      // 3. Tampered proof bytes
      const flippedChar = artifact.provenTransactionHex.endsWith("0") ? "1" : "0";
      const tamperedTxHex =
        artifact.provenTransactionHex.slice(0, -1) + flippedChar;
      const tamperedRes = await verifyTenderProof({
        ...artifact,
        provenTransactionHex: tamperedTxHex
      });
      expect(tamperedRes.verified).toBe(false);

      // 4. Incorrect winner identifier expected
      const wrongWinnerRes = await verifyTenderProof(artifact, {
        expectedPublicInputs: {
          tenderId: TENDER_ID,
          winnerBidId: bids[0]!.bidId
        }
      });
      expect(wrongWinnerRes.verified).toBe(false);
      expect(wrongWinnerRes.errorCode).toBe("EXPECTED_WINNER_MISMATCH");

      // 5. Incorrect tender identifier expected
      const wrongTenderRes = await verifyTenderProof(artifact, {
        expectedPublicInputs: {
          tenderId: OTHER_TENDER_ID
        }
      });
      expect(wrongTenderRes.verified).toBe(false);
      expect(wrongTenderRes.errorCode).toBe("EXPECTED_TENDER_MISMATCH");

      // 6. Proof generated for a different quotation set
      const otherBids: CommittedBid[] = [
        makeBid(1, 125000n, true, 1),
        makeBid(2, 109000n, true, 2), // modified price
        makeBid(3, 130000n, true, 3)
      ];
      const otherFrozen = deriveExternalFrozenBidSet(
        TENDER_ID,
        otherBids,
        FROZEN_SALT
      );
      const wrongSetRes = await verifyTenderProof(artifact, {
        expectedPublicInputs: {
          tenderId: TENDER_ID,
          externalFrozenBidSet: otherFrozen
        }
      });
      expect(wrongSetRes.verified).toBe(false);
      expect(wrongSetRes.errorCode).toBe("EXPECTED_FROZEN_SET_MISMATCH");

      // 7. Modified price / eligibility after commitment rejected at proof generation
      await expect(
        generateTenderProof({
          tenderId: TENDER_ID,
          ruleVersion: 1,
          ruleCommitment: RULE_COMMITMENT,
          frozenSalt: FROZEN_SALT,
          externalFrozenBidSet: artifact.publicInputs.externalFrozenBidSet,
          bids: otherBids
        })
      ).rejects.toThrow("externalFrozenBidSet");
    },
    120_000
  );
});
