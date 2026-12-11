import type { Bid, SelectionResult } from "../types/tender.js";

const MIN_BIDS = 3;
const MAX_BIDS = 5;

/**
 * Deterministic application-side reference implementation.
 *
 * This function is useful for fixtures, expected results, and integration
 * tests. It is NOT a Zero-Knowledge Proof and must NOT be treated as the
 * cryptographic verifier. The Compact circuit is developed separately.
 */
export function selectLowestEligibleBid(
  bids: readonly Bid[]
): SelectionResult {
  if (bids.length < MIN_BIDS || bids.length > MAX_BIDS) {
    throw new Error(`Expected between ${MIN_BIDS} and ${MAX_BIDS} bids`);
  }

  const seenSupplierIds = new Set<string>();

  for (const bid of bids) {
    if (!/^[A-Za-z0-9_-]{1,32}$/.test(bid.supplierId)) {
      throw new Error(`Invalid canonical supplier ID: ${bid.supplierId}`);
    }

    if (seenSupplierIds.has(bid.supplierId)) {
      throw new Error(`Duplicate supplier ID: ${bid.supplierId}`);
    }

    seenSupplierIds.add(bid.supplierId);

    if (bid.totalPriceMinor < 0n) {
      throw new Error(`Negative price for supplier: ${bid.supplierId}`);
    }
  }

  const eligibleBids = bids.filter((bid) => bid.eligible);

  if (eligibleBids.length === 0) {
    return {
      status: "NO_ELIGIBLE_BID",
      winner: null
    };
  }

  // BigInt comparison avoids floating-point precision errors.
  // Supplier ID comparison uses deterministic code-unit ordering,
  // not locale-dependent localeCompare().
  const [winner] = [...eligibleBids].sort((a, b) => {
    if (a.totalPriceMinor < b.totalPriceMinor) return -1;
    if (a.totalPriceMinor > b.totalPriceMinor) return 1;

    if (a.supplierId < b.supplierId) return -1;
    if (a.supplierId > b.supplierId) return 1;

    return 0;
  });

  return {
    status: "WINNER_SELECTED",
    winner
  };
}
