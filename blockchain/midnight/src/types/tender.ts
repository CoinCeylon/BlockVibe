/**
 * Application-side types for FairTender AI.
 *
 * Prices are represented as bigint minor currency units.
 * Do not use JavaScript floating-point numbers for money.
 */
export interface Bid {
  supplierId: string;
  totalPriceMinor: bigint;
  eligible: boolean;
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
