/**
 * Application-side and ZK integration types for FairTender AI (Member 04 - Midnight).
 *
 * Important:
 * - bidId identifies a quotation (lowercase canonical UUID).
 * - supplierId identifies the supplier organization (lowercase canonical UUID).
 * - acceptedSequence is assigned by the backend (positive safe integer >= 1).
 * - Prices use bigint minor units to avoid floating-point errors.
 */

export interface Bid {
  bidId: string;
  supplierId: string;
  acceptedSequence: number;
  totalPriceMinor: bigint;
  eligible: boolean;
}

export interface CommittedBid extends Bid {
  /** 32-byte private salt as 64 lowercase hex characters */
  salt: string;
  /** Optional precomputed FairTender/v1 canonical bid commitment (64 hex chars) */
  bidCommitment?: string;
}

export type SelectionResult =
  | {
      status: "WINNER_SELECTED";
      winner: Bid;
    }
  | {
      status: "NO_ELIGIBLE_BID";
      winner: null;
    };

export interface TenderEvaluationInput {
  tenderId: string;
  ruleVersion: number;
  ruleCommitment: string;
  frozenSalt: string;
  externalFrozenBidSet?: string;
  bids: readonly CommittedBid[];
}

export interface FairTenderPublicInputs {
  tenderId: string;
  ruleVersion: number;
  ruleCommitment: string;
  externalFrozenBidSet: string;
  zkFrozenBidSet: string;
  winnerBidId: string | null;
  hasWinner: boolean;
  bidCount: number;
}

export interface MidnightProofArtifact {
  proofVersion: "midnight-ledger-v9-zkir-v3";
  circuitId: "proveTenderEvaluation";
  circuitVersion: string;
  network: string;
  proofRef: string;
  contractAddress: string;
  initialContractStateHex: string;
  provenTransactionHex: string;
  publicInputs: FairTenderPublicInputs;
  generatedAt: string;
}

export interface VerificationResult {
  verified: boolean;
  status: "verified" | "failed";
  errorCode: string | null;
  errorMessage: string | null;
  tenderId: string;
  winnerId: string | null;
  winnerSupplierId: string | null;
  ruleVersion: number;
  ruleCommitment: string;
  frozenBidSet: string;
  zkFrozenBidSet: string;
  proofRef: string;
  circuitVersion: string;
  network: string;
  publicInputs: FairTenderPublicInputs;
  verifiedAt: string | null;
}
