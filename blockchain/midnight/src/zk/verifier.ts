import * as ledger from "@midnightntwrk/ledger-v9";
import { nodeZkConfigProvider } from "@midnightntwrk/midnight-js-node-zk-config-provider";
import { ledger as decodeFairTenderLedger } from "../../contracts/managed/fair_tender/contract/index.js";
import { sha256Hex } from "../commitments/canonical.js";
import { bytes16ToUuid, bytes32ToHex } from "../commitments/zkCommitments.js";
import type {
  FairTenderPublicInputs,
  MidnightProofArtifact,
  VerificationResult
} from "../types/tender.js";
import {
  DEFAULT_CIRCUIT_ID,
  DEFAULT_MANAGED_CONTRACT_DIR
} from "./prover.js";

const REJECTED_PLACEHOLDER_PREFIXES = [
  "DEMO-NOT-A-MIDNIGHT-PROOF",
  "SYNTHETIC-NOT-A-MIDNIGHT-PROOF"
];

export interface VerifierOptions {
  managedContractDir?: string;
  expectedPublicInputs?: Partial<FairTenderPublicInputs>;
  winnerSupplierId?: string | null;
}

function buildFailureResult(
  artifact: Partial<MidnightProofArtifact> | null | undefined,
  errorCode: string,
  errorMessage: string,
  winnerSupplierId: string | null = null
): VerificationResult {
  const pub = artifact?.publicInputs;
  return {
    verified: false,
    status: "failed",
    errorCode,
    errorMessage,
    tenderId: pub?.tenderId ?? "",
    winnerId: pub?.winnerBidId ?? null,
    winnerSupplierId,
    ruleVersion: pub?.ruleVersion ?? 0,
    ruleCommitment: pub?.ruleCommitment ?? "",
    frozenBidSet: pub?.externalFrozenBidSet ?? "",
    zkFrozenBidSet: pub?.zkFrozenBidSet ?? "",
    proofRef: artifact?.proofRef ?? "",
    circuitVersion: artifact?.circuitVersion ?? "",
    network: artifact?.network ?? "",
    publicInputs: pub ?? {
      tenderId: "",
      ruleVersion: 0,
      ruleCommitment: "",
      externalFrozenBidSet: "",
      zkFrozenBidSet: "",
      winnerBidId: null,
      hasWinner: false,
      bidCount: 0
    },
    verifiedAt: null
  };
}

/**
 * Cryptographically verifies a Midnight ZK proof artifact against the compiled
 * verifier key, executes the verified transaction against LedgerState, and
 * validates the resulting on-chain state against expected public inputs.
 */
export async function verifyTenderProof(
  artifact: MidnightProofArtifact | null | undefined,
  options: VerifierOptions = {}
): Promise<VerificationResult> {
  const winnerSupplierId = options.winnerSupplierId ?? null;

  if (!artifact || typeof artifact !== "object") {
    return buildFailureResult(
      null,
      "MISSING_PROOF_ARTIFACT",
      "Proof artifact is missing or not an object",
      winnerSupplierId
    );
  }

  if (
    typeof artifact.proofRef !== "string" ||
    artifact.proofRef.trim().length === 0 ||
    REJECTED_PLACEHOLDER_PREFIXES.some((p) => artifact.proofRef.startsWith(p))
  ) {
    return buildFailureResult(
      artifact,
      "PLACEHOLDER_OR_INVALID_PROOF_REF",
      "Placeholder or empty proof_ref is rejected",
      winnerSupplierId
    );
  }

  if (
    typeof artifact.provenTransactionHex !== "string" ||
    artifact.provenTransactionHex.length === 0 ||
    !/^[0-9a-f]+$/i.test(artifact.provenTransactionHex)
  ) {
    return buildFailureResult(
      artifact,
      "MISSING_PROVEN_TRANSACTION",
      "Missing or non-hex provenTransactionHex",
      winnerSupplierId
    );
  }

  if (
    typeof artifact.initialContractStateHex !== "string" ||
    artifact.initialContractStateHex.length === 0 ||
    !/^[0-9a-f]+$/i.test(artifact.initialContractStateHex)
  ) {
    return buildFailureResult(
      artifact,
      "MISSING_INITIAL_CONTRACT_STATE",
      "Missing or non-hex initialContractStateHex",
      winnerSupplierId
    );
  }

  try {
    const txBytes = Uint8Array.from(
      Buffer.from(artifact.provenTransactionHex, "hex")
    );
    const expectedProofRef = `midnight:v1:${sha256Hex(txBytes)}`;
    if (artifact.proofRef !== expectedProofRef) {
      return buildFailureResult(
        artifact,
        "PROOF_REF_MISMATCH",
        "proofRef does not match SHA-256 digest of proven transaction bytes",
        winnerSupplierId
      );
    }

    const managedContractDir =
      options.managedContractDir ?? DEFAULT_MANAGED_CONTRACT_DIR;
    const zkConfig = nodeZkConfigProvider<"proveTenderEvaluation">({
      directory: managedContractDir
    });
    const compiledVerifierKey =
      await zkConfig.getVerifierKey(DEFAULT_CIRCUIT_ID);

    const initialContractState = ledger.ContractState.deserialize(
      Uint8Array.from(Buffer.from(artifact.initialContractStateHex, "hex"))
    );
    // Always enforce the trusted compiled verifier key from disk.
    const trustedOp = new ledger.ContractOperation();
    trustedOp.verifierKey = compiledVerifierKey;
    initialContractState.setOperation(DEFAULT_CIRCUIT_ID, trustedOp);

    const blankLedger = ledger.LedgerState.blank(artifact.network || "preprod");
    const refLedgerState = blankLedger.updateIndex(
      artifact.contractAddress,
      initialContractState.data,
      initialContractState.balance
    );

    // Ensure the contract state entry in refLedgerState also carries the trusted operation VK.
    const indexedState = refLedgerState.index(artifact.contractAddress);
    if (!indexedState) {
      return buildFailureResult(
        artifact,
        "CONTRACT_STATE_INDEX_FAILED",
        "Failed to index contract state in LedgerState",
        winnerSupplierId
      );
    }
    indexedState.setOperation(DEFAULT_CIRCUIT_ID, trustedOp);

    const provenTx = ledger.Transaction.deserialize(
      "signature",
      "proof",
      "pre-binding",
      txBytes
    );

    const strictness = new ledger.WellFormedStrictness();
    strictness.enforceBalancing = false;
    strictness.verifyNativeProofs = true;
    strictness.verifyContractProofs = true;
    strictness.enforceLimits = true;
    strictness.verifySignatures = false;

    const now = new Date();
    const verifiedTx = provenTx.wellFormed(refLedgerState, strictness, now);

    const epochSeconds = BigInt(Math.floor(now.getTime() / 1000));
    const txContext = new ledger.TransactionContext(refLedgerState, {
      secondsSinceEpoch: epochSeconds,
      secondsSinceEpochErr: 0n as unknown as number,
      parentBlockHash: "0".repeat(64),
      lastBlockTime: epochSeconds
    } as unknown as ledger.BlockContext);

    const [postLedgerState, txResult] = refLedgerState.apply(
      verifiedTx,
      txContext
    );

    if (txResult.type !== "success") {
      return buildFailureResult(
        artifact,
        "LEDGER_APPLY_FAILED",
        `Transaction application failed: ${txResult.error ?? txResult.type}`,
        winnerSupplierId
      );
    }

    const postContractState = postLedgerState.index(artifact.contractAddress);
    if (!postContractState) {
      return buildFailureResult(
        artifact,
        "POST_STATE_MISSING",
        "Post-execution contract state missing",
        winnerSupplierId
      );
    }

    const decoded = decodeFairTenderLedger(postContractState.data as never);

    if (decoded.verificationCount < 1n) {
      return buildFailureResult(
        artifact,
        "VERIFICATION_COUNT_NOT_INCREMENTED",
        "Contract verificationCount was not incremented",
        winnerSupplierId
      );
    }

    const ledgerTenderId = bytes16ToUuid(decoded.lastTenderId);
    const ledgerRuleVersion = Number(decoded.lastRuleVersion);
    const ledgerRuleCommitment = bytes32ToHex(decoded.lastRuleCommitment);
    const ledgerExternalFrozen = bytes32ToHex(decoded.lastExternalFrozenBidSet);
    const ledgerZkFrozen = bytes32ToHex(decoded.lastZkFrozenBidSet);
    const ledgerHasWinner = decoded.lastHasWinner;
    const ledgerWinnerBidId = ledgerHasWinner
      ? bytes16ToUuid(decoded.lastWinnerBidId)
      : null;

    const pub = artifact.publicInputs;
    if (
      ledgerTenderId !== pub.tenderId ||
      ledgerRuleVersion !== pub.ruleVersion ||
      ledgerRuleCommitment !== pub.ruleCommitment ||
      ledgerExternalFrozen !== pub.externalFrozenBidSet ||
      ledgerZkFrozen !== pub.zkFrozenBidSet ||
      ledgerHasWinner !== pub.hasWinner ||
      ledgerWinnerBidId !== pub.winnerBidId
    ) {
      return buildFailureResult(
        artifact,
        "PUBLIC_INPUT_LEDGER_MISMATCH",
        "Verified ledger state does not match claimed publicInputs",
        winnerSupplierId
      );
    }

    const expected = options.expectedPublicInputs;
    if (expected) {
      if (expected.tenderId !== undefined && expected.tenderId !== ledgerTenderId) {
        return buildFailureResult(
          artifact,
          "EXPECTED_TENDER_MISMATCH",
          `Expected tenderId ${expected.tenderId}, got ${ledgerTenderId}`,
          winnerSupplierId
        );
      }
      if (
        expected.ruleVersion !== undefined &&
        expected.ruleVersion !== ledgerRuleVersion
      ) {
        return buildFailureResult(
          artifact,
          "EXPECTED_RULE_VERSION_MISMATCH",
          `Expected ruleVersion ${expected.ruleVersion}, got ${ledgerRuleVersion}`,
          winnerSupplierId
        );
      }
      if (
        expected.ruleCommitment !== undefined &&
        expected.ruleCommitment !== ledgerRuleCommitment
      ) {
        return buildFailureResult(
          artifact,
          "EXPECTED_RULE_COMMITMENT_MISMATCH",
          "Expected ruleCommitment mismatch",
          winnerSupplierId
        );
      }
      if (
        expected.externalFrozenBidSet !== undefined &&
        expected.externalFrozenBidSet !== ledgerExternalFrozen
      ) {
        return buildFailureResult(
          artifact,
          "EXPECTED_FROZEN_SET_MISMATCH",
          "Expected externalFrozenBidSet mismatch",
          winnerSupplierId
        );
      }
      if (
        expected.zkFrozenBidSet !== undefined &&
        expected.zkFrozenBidSet !== ledgerZkFrozen
      ) {
        return buildFailureResult(
          artifact,
          "EXPECTED_ZK_FROZEN_SET_MISMATCH",
          "Expected zkFrozenBidSet mismatch",
          winnerSupplierId
        );
      }
      if (
        expected.winnerBidId !== undefined &&
        expected.winnerBidId !== ledgerWinnerBidId
      ) {
        return buildFailureResult(
          artifact,
          "EXPECTED_WINNER_MISMATCH",
          `Expected winnerBidId ${String(expected.winnerBidId)}, got ${String(ledgerWinnerBidId)}`,
          winnerSupplierId
        );
      }
      if (
        expected.hasWinner !== undefined &&
        expected.hasWinner !== ledgerHasWinner
      ) {
        return buildFailureResult(
          artifact,
          "EXPECTED_HAS_WINNER_MISMATCH",
          "Expected hasWinner mismatch",
          winnerSupplierId
        );
      }
    }

    return {
      verified: true,
      status: "verified",
      errorCode: null,
      errorMessage: null,
      tenderId: ledgerTenderId,
      winnerId: ledgerWinnerBidId,
      winnerSupplierId,
      ruleVersion: ledgerRuleVersion,
      ruleCommitment: ledgerRuleCommitment,
      frozenBidSet: ledgerExternalFrozen,
      zkFrozenBidSet: ledgerZkFrozen,
      proofRef: artifact.proofRef,
      circuitVersion: artifact.circuitVersion,
      network: artifact.network,
      publicInputs: {
        ...pub,
        tenderId: ledgerTenderId,
        ruleVersion: ledgerRuleVersion,
        ruleCommitment: ledgerRuleCommitment,
        externalFrozenBidSet: ledgerExternalFrozen,
        zkFrozenBidSet: ledgerZkFrozen,
        winnerBidId: ledgerWinnerBidId,
        hasWinner: ledgerHasWinner
      },
      verifiedAt: now.toISOString()
    };
  } catch (err) {
    return buildFailureResult(
      artifact,
      "PROOF_VERIFICATION_FAILED",
      err instanceof Error ? err.message : String(err),
      winnerSupplierId
    );
  }
}
