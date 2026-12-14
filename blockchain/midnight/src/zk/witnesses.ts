import type { WitnessContext } from "@midnight-ntwrk/compact-runtime";
import type {
  BidSlot,
  Ledger,
  Witnesses
} from "../../contracts/managed/fair_tender/contract/index.js";

export interface FairTenderPrivateState {
  readonly bids: BidSlot[];
  readonly frozenSalt: Uint8Array;
  readonly winnerIndex: bigint;
}

export function createFairTenderWitnesses(): Witnesses<FairTenderPrivateState> {
  return {
    privateBids(
      context: WitnessContext<Ledger, FairTenderPrivateState>
    ): [FairTenderPrivateState, BidSlot[]] {
      return [context.privateState, context.privateState.bids];
    },
    privateFrozenSalt(
      context: WitnessContext<Ledger, FairTenderPrivateState>
    ): [FairTenderPrivateState, Uint8Array] {
      return [context.privateState, context.privateState.frozenSalt];
    },
    privateWinnerIndex(
      context: WitnessContext<Ledger, FairTenderPrivateState>
    ): [FairTenderPrivateState, bigint] {
      return [context.privateState, context.privateState.winnerIndex];
    }
  };
}
