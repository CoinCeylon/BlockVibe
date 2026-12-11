import type { Bid } from "../src/types/tender.js";

export const sampleBids: Bid[] = [
  {
    supplierId: "S01",
    totalPriceMinor: 125000n,
    eligible: true
  },
  {
    supplierId: "S02",
    totalPriceMinor: 110000n,
    eligible: true
  },
  {
    supplierId: "S03",
    totalPriceMinor: 95000n,
    eligible: false
  }
];
