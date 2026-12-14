
import type {
  Bid,
  CommittedBid,
  SelectionResult,
  TenderEvaluationInput
} from "../types/tender.js";

export const MIN_BIDS = 1;
export const MAX_BIDS = 5;

export const MAX_SAFE_PRICE = BigInt(Number.MAX_SAFE_INTEGER);
const MAX_UINT32 = 0xffffffff;

/**
 * Checks whether an ID is a lowercase canonical UUID.
 */
export function isCanonicalUuid(value: string): boolean {
  return (
    typeof value === "string" &&
    /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(
      value
    )
  );
}

/**
 * Checks whether a value is a 64-character lowercase hexadecimal digest/salt.
 */
export function isHex32(value: string): boolean {
  return (
    typeof value === "string" &&
    /^[0-9a-f]{64}$/.test(value)
  );
}

/**
 * Deterministic application-side reference implementation.
 *
 * Selection rule:
 * 1. Consider eligible bids only.
 * 2. Select the lowest-priced eligible bid.
 * 3. For equal prices, select the earliest accepted submission.
 *
 * This is NOT a Zero-Knowledge Proof or cryptographic verifier.
 * The Compact circuit independently enforces the same selection rule.
 */
export function selectLowestEligibleBid(
  bids: readonly Bid[]
): SelectionResult {
  if (
    !Array.isArray(bids) ||
    bids.length < MIN_BIDS ||
    bids.length > MAX_BIDS
  ) {
    throw new Error(`Expected between ${MIN_BIDS} and ${MAX_BIDS} bids`);
  }

  const seenBidIds = new Set<string>();
  const seenSupplierIds = new Set<string>();
  const seenSequences = new Set<number>();

  for (const bid of bids) {
    if (!bid || typeof bid !== "object") {
      throw new Error("Invalid bid: expected a bid object");
    }

    if (!isCanonicalUuid(bid.bidId)) {
      throw new Error(`Invalid quotation UUID: ${bid.bidId}`);
    }

    if (!isCanonicalUuid(bid.supplierId)) {
      throw new Error(`Invalid supplier UUID: ${bid.supplierId}`);
    }

    if (seenBidIds.has(bid.bidId)) {
      throw new Error(`Duplicate quotation ID: ${bid.bidId}`);
    }

    if (seenSupplierIds.has(bid.supplierId)) {
      throw new Error(`Duplicate supplier ID: ${bid.supplierId}`);
    }

    seenBidIds.add(bid.bidId);
    seenSupplierIds.add(bid.supplierId);

    if (
      !Number.isSafeInteger(bid.acceptedSequence) ||
      bid.acceptedSequence < 1
    ) {
      throw new Error(
        `Invalid accepted submission sequence: ${bid.acceptedSequence}`
      );
    }

    if (seenSequences.has(bid.acceptedSequence)) {
      throw new Error(
        `Duplicate accepted submission sequence: ${bid.acceptedSequence}`
      );
    }

    seenSequences.add(bid.acceptedSequence);

    if (typeof bid.totalPriceMinor !== "bigint") {
      throw new Error(`Price must be a bigint: ${bid.bidId}`);
    }

    if (bid.totalPriceMinor <= 0n) {
      throw new Error(`Price must be positive: ${bid.bidId}`);
    }

    if (bid.totalPriceMinor > MAX_SAFE_PRICE) {
      throw new Error(
        `Price exceeds shared safe integer range: ${bid.bidId}`
      );
    }

    if (typeof bid.eligible !== "boolean") {
      throw new Error(`Invalid eligibility value: ${bid.bidId}`);
    }
  }

  const eligibleBids = bids.filter((bid) => bid.eligible);

  if (eligibleBids.length === 0) {
    return {
      status: "NO_ELIGIBLE_BID",
      winner: null
    };
  }

  // Lowest price wins. Earliest accepted sequence breaks price ties.
  const sortedEligibleBids = [...eligibleBids].sort((a, b) => {
    if (a.totalPriceMinor < b.totalPriceMinor) return -1;
    if (a.totalPriceMinor > b.totalPriceMinor) return 1;

    return a.acceptedSequence - b.acceptedSequence;
  });

  return {
    status: "WINNER_SELECTED",
    winner: sortedEligibleBids[0]!
  };
}

/**
 * Validates the full tender evaluation input and returns:
 * - The deterministic reference selection.
 * - The winner's index in the canonical bidId-sorted list.
 * - All bids sorted by bidId for the Midnight circuit.
 */
export function validateTenderEvaluationInput(
  input: TenderEvaluationInput
): {
  selection: SelectionResult;
  winnerIndex: number;
  sortedBids: CommittedBid[];
} {
  if (!input || typeof input !== "object") {
    throw new Error("Invalid tender evaluation input");
  }

  if (!isCanonicalUuid(input.tenderId)) {
    throw new Error(`Invalid tender UUID: ${input.tenderId}`);
  }

  if (
    !Number.isSafeInteger(input.ruleVersion) ||
    input.ruleVersion < 1 ||
    input.ruleVersion > MAX_UINT32
  ) {
    throw new Error(`Invalid rule version: ${input.ruleVersion}`);
  }

  if (!isHex32(input.ruleCommitment)) {
    throw new Error(`Invalid ruleCommitment hash: ${input.ruleCommitment}`);
  }

  if (!isHex32(input.frozenSalt)) {
    throw new Error(
      "Invalid frozenSalt: expected 64 lowercase hex characters"
    );
  }

  if (
    input.externalFrozenBidSet !== undefined &&
    !isHex32(input.externalFrozenBidSet)
  ) {
    throw new Error(
      `Invalid externalFrozenBidSet hash: ${input.externalFrozenBidSet}`
    );
  }

  // Validate bids and calculate the reference selection.
  const selection = selectLowestEligibleBid(input.bids);

  // Validate the commitment-related fields of every bid.
  for (const bid of input.bids) {
    if (!isHex32(bid.salt)) {
      throw new Error(`Invalid salt for bid ${bid.bidId}`);
    }

    if (
      bid.bidCommitment !== undefined &&
      !isHex32(bid.bidCommitment)
    ) {
      throw new Error(`Invalid bidCommitment for bid ${bid.bidId}`);
    }
  }

  // Canonical ordering by bidId.
  // This ordering must be consistent with the backend frozen bid-set
  // and the order used to construct Midnight's fixed bid slots.
  const sortedBids = [...input.bids].sort((a, b) =>
    a.bidId < b.bidId ? -1 : a.bidId > b.bidId ? 1 : 0
  );

  // The circuit expects the winner's index in the canonical bid slots.
  // No eligible winner means there is no valid winner index.
  const winnerIndex =
    selection.status === "WINNER_SELECTED"
      ? sortedBids.findIndex(
          (bid) => bid.bidId === selection.winner.bidId
        )
      : -1;

  if (
    selection.status === "WINNER_SELECTED" &&
    winnerIndex === -1
  ) {
    throw new Error("Selected winner was not found in canonical bid slots");
  }

  return {
    selection,
    winnerIndex,
    sortedBids
  };
}
