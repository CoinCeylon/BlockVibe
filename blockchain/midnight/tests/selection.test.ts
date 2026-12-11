import { describe, expect, it } from "vitest";
import { selectLowestEligibleBid } from "../src/selection/selection.js";
import { sampleBids } from "../examples/sample-bids.js";

describe("selectLowestEligibleBid - application reference model", () => {
  it("selects the lowest-priced eligible supplier", () => {
    const result = selectLowestEligibleBid(sampleBids);

    expect(result.status).toBe("WINNER_SELECTED");

    if (result.status === "WINNER_SELECTED") {
      expect(result.winner.supplierId).toBe("S02");
      expect(result.winner.totalPriceMinor).toBe(110000n);
    }
  });

  it("does not select an ineligible supplier even when it is cheapest", () => {
    const result = selectLowestEligibleBid(sampleBids);

    expect(result.status).toBe("WINNER_SELECTED");

    if (result.status === "WINNER_SELECTED") {
      expect(result.winner.supplierId).not.toBe("S03");
    }
  });

  it("uses supplier ID as a deterministic tie-breaker", () => {
    const bids = [
      { supplierId: "S03", totalPriceMinor: 10000n, eligible: true },
      { supplierId: "S01", totalPriceMinor: 10000n, eligible: true },
      { supplierId: "S02", totalPriceMinor: 12000n, eligible: true }
    ];

    const result = selectLowestEligibleBid(bids);

    expect(result.status).toBe("WINNER_SELECTED");

    if (result.status === "WINNER_SELECTED") {
      expect(result.winner.supplierId).toBe("S01");
    }
  });

  it("returns no winner when all bids are ineligible", () => {
    const bids = [
      { supplierId: "S01", totalPriceMinor: 10000n, eligible: false },
      { supplierId: "S02", totalPriceMinor: 11000n, eligible: false },
      { supplierId: "S03", totalPriceMinor: 12000n, eligible: false }
    ];

    expect(selectLowestEligibleBid(bids)).toEqual({
      status: "NO_ELIGIBLE_BID",
      winner: null
    });
  });

  it("rejects duplicate supplier IDs", () => {
    const bids = [
      { supplierId: "S01", totalPriceMinor: 10000n, eligible: true },
      { supplierId: "S01", totalPriceMinor: 11000n, eligible: true },
      { supplierId: "S03", totalPriceMinor: 12000n, eligible: true }
    ];

    expect(() => selectLowestEligibleBid(bids)).toThrow(
      "Duplicate supplier ID: S01"
    );
  });

  it("rejects fewer than three bids", () => {
    const bids = [
      { supplierId: "S01", totalPriceMinor: 10000n, eligible: true },
      { supplierId: "S02", totalPriceMinor: 11000n, eligible: true }
    ];

    expect(() => selectLowestEligibleBid(bids)).toThrow(
      "Expected between 3 and 5 bids"
    );
  });
});
