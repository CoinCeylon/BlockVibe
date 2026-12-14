
import type { Bid } from "../src/types/tender.js";

/**
 * Synthetic quotations for local testing.
 *
 * These are example UUIDs, not actual supplier or quotation records.
 */

export const sampleBids: Bid[] = [
  {
    bidId: "10000000-0000-4000-8000-000000000001",
    supplierId: "20000000-0000-4000-8000-000000000001",
    acceptedSequence: 1,
    totalPriceMinor: 125000n,
    eligible: true
  },
  {
    bidId: "10000000-0000-4000-8000-000000000002",
    supplierId: "20000000-0000-4000-8000-000000000002",
    acceptedSequence: 2,
    totalPriceMinor: 110000n,
    eligible: true
  },
  {
    bidId: "10000000-0000-4000-8000-000000000003",
    supplierId: "20000000-0000-4000-8000-000000000003",
    acceptedSequence: 3,
    totalPriceMinor: 95000n,
    eligible: false
  }
];
