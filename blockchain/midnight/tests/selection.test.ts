
import { describe, expect, it } from "vitest";

import { selectLowestEligibleBid } from "../src/selection/selection.js";
import { sampleBids } from "../examples/sample-bids.js";
import type { Bid } from "../src/types/tender.js";

const createBid = (
  index: number,
  price: bigint,
  eligible = true,
  sequence = index
): Bid => ({
  bidId: `10000000-0000-4000-8000-${String(index).padStart(12, "0")}`,
  supplierId: `20000000-0000-4000-8000-${String(index).padStart(12, "0")}`,
  acceptedSequence: sequence,
  totalPriceMinor: price,
  eligible
});

describe("selectLowestEligibleBid - reference algorithm", () => {
  it("selects the lowest-priced eligible quotation", () => {
    const result = selectLowestEligibleBid(sampleBids);

    expect(result.status).toBe("WINNER_SELECTED");

    if (result.status === "WINNER_SELECTED") {
      expect(result.winner.bidId).toBe(
        "10000000-0000-4000-8000-000000000002"
      );
      expect(result.winner.totalPriceMinor).toBe(110000n);
    }
  });

  it("does not select an ineligible quotation even when it is cheapest", () => {
    const result = selectLowestEligibleBid(sampleBids);

    expect(result.status).toBe("WINNER_SELECTED");

    if (result.status === "WINNER_SELECTED") {
      expect(result.winner.eligible).toBe(true);
      expect(result.winner.totalPriceMinor).toBe(110000n);
    }
  });

  it("selects the earliest accepted quotation when eligible prices tie", () => {
    const bids = [
      createBid(1, 10000n, true, 3),
      createBid(2, 10000n, true, 1),
      createBid(3, 12000n, true, 2)
    ];

    const result = selectLowestEligibleBid(bids);

    expect(result.status).toBe("WINNER_SELECTED");

    if (result.status === "WINNER_SELECTED") {
      expect(result.winner.acceptedSequence).toBe(1);
      expect(result.winner.bidId).toBe(
        "10000000-0000-4000-8000-000000000002"
      );
    }
  });

  it("returns no winner when every quotation is ineligible", () => {
    const bids = [
      createBid(1, 10000n, false),
      createBid(2, 11000n, false),
      createBid(3, 12000n, false)
    ];

    expect(selectLowestEligibleBid(bids)).toEqual({
      status: "NO_ELIGIBLE_BID",
      winner: null
    });
  });

  it("rejects duplicate quotation IDs", () => {
    const bids = [
      createBid(1, 10000n),
      { ...createBid(2, 11000n), bidId: createBid(1, 10000n).bidId },
      createBid(3, 12000n)
    ];

    expect(() => selectLowestEligibleBid(bids)).toThrow(
      "Duplicate quotation ID"
    );
  });

  it("rejects duplicate supplier IDs", () => {
    const bids = [
      createBid(1, 10000n),
      { ...createBid(2, 11000n), supplierId: createBid(1, 10000n).supplierId },
      createBid(3, 12000n)
    ];

    expect(() => selectLowestEligibleBid(bids)).toThrow(
      "Duplicate supplier ID"
    );
  });

  it("rejects duplicate accepted submission sequences", () => {
    const bids = [
      createBid(1, 10000n, true, 1),
      createBid(2, 11000n, true, 1),
      createBid(3, 12000n, true, 3)
    ];

    expect(() => selectLowestEligibleBid(bids)).toThrow(
      "Duplicate accepted submission sequence"
    );
  });

  it("rejects negative and zero prices", () => {
    const negative = [
      createBid(1, -100n),
      createBid(2, 11000n),
      createBid(3, 12000n)
    ];

    const zero = [
      createBid(1, 0n),
      createBid(2, 11000n),
      createBid(3, 12000n)
    ];

    expect(() => selectLowestEligibleBid(negative)).toThrow(
      "Price must be positive"
    );

    expect(() => selectLowestEligibleBid(zero)).toThrow(
      "Price must be positive"
    );
  });

  it("rejects prices above the shared safe integer limit", () => {
    const bids = [
      createBid(1, BigInt(Number.MAX_SAFE_INTEGER) + 1n),
      createBid(2, 11000n),
      createBid(3, 12000n)
    ];

    expect(() => selectLowestEligibleBid(bids)).toThrow(
      "Price exceeds shared safe integer range"
    );
  });

  it("rejects an invalid UUID", () => {
    const bids = [
      { ...createBid(1, 10000n), bidId: "S01" },
      createBid(2, 11000n),
      createBid(3, 12000n)
    ];

    expect(() => selectLowestEligibleBid(bids)).toThrow(
      "Invalid quotation UUID"
    );
  });

 it("accepts one quotation", () => {
  const result = selectLowestEligibleBid([
    createBid(1, 10000n)
  ]);

  expect(result.status).toBe("WINNER_SELECTED");

  if (result.status === "WINNER_SELECTED") {
    expect(result.winner.bidId).toBe(createBid(1, 10000n).bidId);
  }
});

it("accepts two quotations", () => {
  const result = selectLowestEligibleBid([
    createBid(1, 10000n),
    createBid(2, 11000n)
  ]);

  expect(result.status).toBe("WINNER_SELECTED");

  if (result.status === "WINNER_SELECTED") {
    expect(result.winner.bidId).toBe(createBid(1, 10000n).bidId);
  }
});
  it("rejects more than five quotations", () => {
    const bids = [
      createBid(1, 10000n),
      createBid(2, 11000n),
      createBid(3, 12000n),
      createBid(4, 13000n),
      createBid(5, 14000n),
      createBid(6, 15000n)
    ];

    expect(() => selectLowestEligibleBid(bids)).toThrow(
      "Expected between 1 and 5 bids"
    );
  });
});
