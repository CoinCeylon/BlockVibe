import {
  computeCanonicalCommitment,
  deriveExternalFrozenBidSet
} from "../commitments/canonical.js";
import { validateTenderEvaluationInput } from "../selection/selection.js";
import type {
  MidnightProofArtifact,
  TenderEvaluationInput,
  VerificationResult
} from "../types/tender.js";
import { generateTenderProof, type ProverOptions } from "../zk/prover.js";
import { verifyTenderProof, type VerifierOptions } from "../zk/verifier.js";

/**
 * Serialized verification record aligned with Backend `VerificationProof`
 * (`backend-verification-model.txt`) and Cardano handoff (`cardano-api-contract.txt`).
 */
export interface BackendVerificationPayload {
  tender_id: string;
  winner_id: string | null;
  winner_supplier_id: string | null;
  proof_type: "winner_selection";
  rule_version: number;
  rule_commitment: string;
  frozen_bid_set: string;
  zk_frozen_bid_set: string;
  proof_ref: string;
  circuit_version: string;
  network: string;
  status: "verified" | "failed";
  verified: boolean;
  public_inputs: {
    tender_id: string;
    rule_version: number;
    rule_commitment: string;
    external_frozen_bid_set: string;
    zk_frozen_bid_set: string;
    winner_id: string | null;
    has_winner: boolean;
    bid_count: number;
  };
  generated_at: string;
  verified_at: string | null;
  error_code: string | null;
  error_message: string | null;
}

export interface CardanoProofHandoff {
  tender_id: string;
  winner_id: string;
  winner_supplier_id: string;
  rule_commitment: string;
  frozen_bid_set: string;
  proof_ref: string;
  verified: true;
  network: string;
  circuit_version: string;
  verified_at: string;
}

export interface EvaluateAndProveResponse {
  artifact: MidnightProofArtifact;
  verification: VerificationResult;
  backendPayload: BackendVerificationPayload;
  cardanoHandoff: CardanoProofHandoff | null;
}

export function serializeForBackend(
  verification: VerificationResult,
  generatedAt: string
): BackendVerificationPayload {
  return {
    tender_id: verification.tenderId,
    winner_id: verification.winnerId,
    winner_supplier_id: verification.winnerSupplierId,
    proof_type: "winner_selection",
    rule_version: verification.ruleVersion,
    rule_commitment: verification.ruleCommitment,
    frozen_bid_set: verification.frozenBidSet,
    zk_frozen_bid_set: verification.zkFrozenBidSet,
    proof_ref: verification.proofRef,
    circuit_version: verification.circuitVersion,
    network: verification.network,
    status: verification.status,
    verified: verification.verified,
    public_inputs: {
      tender_id: verification.publicInputs.tenderId,
      rule_version: verification.publicInputs.ruleVersion,
      rule_commitment: verification.publicInputs.ruleCommitment,
      external_frozen_bid_set: verification.publicInputs.externalFrozenBidSet,
      zk_frozen_bid_set: verification.publicInputs.zkFrozenBidSet,
      winner_id: verification.publicInputs.winnerBidId,
      has_winner: verification.publicInputs.hasWinner,
      bid_count: verification.publicInputs.bidCount
    },
    generated_at: generatedAt,
    verified_at: verification.verifiedAt,
    error_code: verification.errorCode,
    error_message: verification.errorMessage
  };
}

export function buildCardanoHandoff(
  verification: VerificationResult
): CardanoProofHandoff | null {
  if (
    !verification.verified ||
    verification.status !== "verified" ||
    !verification.winnerId ||
    !verification.winnerSupplierId ||
    !verification.verifiedAt
  ) {
    return null;
  }

  return {
    tender_id: verification.tenderId,
    winner_id: verification.winnerId,
    winner_supplier_id: verification.winnerSupplierId,
    rule_commitment: verification.ruleCommitment,
    frozen_bid_set: verification.frozenBidSet,
    proof_ref: verification.proofRef,
    verified: true,
    network: verification.network,
    circuit_version: verification.circuitVersion,
    verified_at: verification.verifiedAt
  };
}

/**
 * End-to-end Midnight service entry point:
 * 1. Validates inputs and runs reference winner selection.
 * 2. Generates a real Midnight ZK proof.
 * 3. Cryptographically verifies the proof before returning any verified status.
 * 4. Serializes Backend and Cardano handoff payloads.
 */
export async function evaluateAndProveTender(
  input: TenderEvaluationInput,
  options: ProverOptions & VerifierOptions = {}
): Promise<EvaluateAndProveResponse> {
  const { selection } = validateTenderEvaluationInput(input);
  const winnerSupplierId =
    selection.status === "WINNER_SELECTED" ? selection.winner.supplierId : null;

  const artifact = await generateTenderProof(input, options);
  const verification = await verifyTenderProof(artifact, {
    managedContractDir: options.managedContractDir,
    winnerSupplierId,
    expectedPublicInputs: {
      tenderId: input.tenderId,
      ruleVersion: input.ruleVersion,
      ruleCommitment: input.ruleCommitment,
      externalFrozenBidSet: deriveExternalFrozenBidSet(
        input.tenderId,
        input.bids,
        input.frozenSalt
      ),
      winnerBidId:
        selection.status === "WINNER_SELECTED" ? selection.winner.bidId : null,
      hasWinner: selection.status === "WINNER_SELECTED"
    }
  });

  if (!verification.verified) {
    throw new Error(
      `Generated proof failed cryptographic verification: ${verification.errorCode ?? "UNKNOWN"} (${verification.errorMessage ?? ""})`
    );
  }

  const backendPayload = serializeForBackend(
    verification,
    artifact.generatedAt
  );
  const cardanoHandoff = buildCardanoHandoff(verification);

  return {
    artifact,
    verification,
    backendPayload,
    cardanoHandoff
  };
}

export { computeCanonicalCommitment, verifyTenderProof };
