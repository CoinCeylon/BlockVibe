import * as compactRuntime from "@midnight-ntwrk/compact-runtime";
import type { BidSlot } from "../../contracts/managed/fair_tender/contract/index.js";
import type { CommittedBid } from "../types/tender.js";
import { isCanonicalUuid, isHex32 } from "../selection/selection.js";

export const MAX_BID_SLOTS = 5;

const bytes16Type = new compactRuntime.CompactTypeBytes(16);
const bytes32Type = new compactRuntime.CompactTypeBytes(32);
const boolType = compactRuntime.CompactTypeBoolean;
const uint8Type = new compactRuntime.CompactTypeUnsignedInteger(255n, 1);
const uint32Type = new compactRuntime.CompactTypeUnsignedInteger(4294967295n, 4);
const uint64Type = new compactRuntime.CompactTypeUnsignedInteger(
  18446744073709551615n,
  8
);
const slotCommitVectorType = new compactRuntime.CompactTypeVector(
  MAX_BID_SLOTS,
  bytes32Type
);

interface BidCommitmentPayloadValue {
  tenderId: Uint8Array;
  ruleCommitment: Uint8Array;
  isPresent: boolean;
  bidId: Uint8Array;
  supplierId: Uint8Array;
  acceptedSequence: bigint;
  totalPriceMinor: bigint;
  eligible: boolean;
}

interface FrozenSetCommitmentPayloadValue {
  tenderId: Uint8Array;
  ruleVersion: bigint;
  ruleCommitment: Uint8Array;
  externalFrozenBidSet: Uint8Array;
  bidCount: bigint;
  slotCommitments: Uint8Array[];
}

const bidCommitmentPayloadDescriptor: compactRuntime.CompactType<BidCommitmentPayloadValue> =
  {
    alignment() {
      return bytes16Type
        .alignment()
        .concat(
          bytes32Type
            .alignment()
            .concat(
              boolType
                .alignment()
                .concat(
                  bytes16Type
                    .alignment()
                    .concat(
                      bytes16Type
                        .alignment()
                        .concat(
                          uint64Type
                            .alignment()
                            .concat(
                              uint64Type
                                .alignment()
                                .concat(boolType.alignment())
                            )
                        )
                    )
                )
            )
        );
    },
    fromValue(value) {
      return {
        tenderId: bytes16Type.fromValue(value),
        ruleCommitment: bytes32Type.fromValue(value),
        isPresent: boolType.fromValue(value),
        bidId: bytes16Type.fromValue(value),
        supplierId: bytes16Type.fromValue(value),
        acceptedSequence: uint64Type.fromValue(value),
        totalPriceMinor: uint64Type.fromValue(value),
        eligible: boolType.fromValue(value)
      };
    },
    toValue(value) {
      return bytes16Type
        .toValue(value.tenderId)
        .concat(
          bytes32Type
            .toValue(value.ruleCommitment)
            .concat(
              boolType
                .toValue(value.isPresent)
                .concat(
                  bytes16Type
                    .toValue(value.bidId)
                    .concat(
                      bytes16Type
                        .toValue(value.supplierId)
                        .concat(
                          uint64Type
                            .toValue(value.acceptedSequence)
                            .concat(
                              uint64Type
                                .toValue(value.totalPriceMinor)
                                .concat(boolType.toValue(value.eligible))
                            )
                        )
                    )
                )
            )
        );
    }
  };

const frozenSetCommitmentPayloadDescriptor: compactRuntime.CompactType<FrozenSetCommitmentPayloadValue> =
  {
    alignment() {
      return bytes16Type
        .alignment()
        .concat(
          uint32Type
            .alignment()
            .concat(
              bytes32Type
                .alignment()
                .concat(
                  bytes32Type
                    .alignment()
                    .concat(
                      uint8Type
                        .alignment()
                        .concat(slotCommitVectorType.alignment())
                    )
                )
            )
        );
    },
    fromValue(value) {
      return {
        tenderId: bytes16Type.fromValue(value),
        ruleVersion: uint32Type.fromValue(value),
        ruleCommitment: bytes32Type.fromValue(value),
        externalFrozenBidSet: bytes32Type.fromValue(value),
        bidCount: uint8Type.fromValue(value),
        slotCommitments: slotCommitVectorType.fromValue(value)
      };
    },
    toValue(value) {
      return bytes16Type
        .toValue(value.tenderId)
        .concat(
          uint32Type
            .toValue(value.ruleVersion)
            .concat(
              bytes32Type
                .toValue(value.ruleCommitment)
                .concat(
                  bytes32Type
                    .toValue(value.externalFrozenBidSet)
                    .concat(
                      uint8Type
                        .toValue(value.bidCount)
                        .concat(
                          slotCommitVectorType.toValue(value.slotCommitments)
                        )
                    )
                )
            )
        );
    }
  };

export function zeroBytes16(): Uint8Array {
  return new Uint8Array(16);
}

export function zeroBytes32(): Uint8Array {
  return new Uint8Array(32);
}

export function uuidToBytes16(uuid: string): Uint8Array {
  if (!isCanonicalUuid(uuid)) {
    throw new Error(`Invalid canonical UUID: ${uuid}`);
  }
  const hex = uuid.replace(/-/g, "");
  return Uint8Array.from(Buffer.from(hex, "hex"));
}

export function bytes16ToUuid(bytes: Uint8Array): string {
  if (bytes.length !== 16) {
    throw new Error(`Expected 16 bytes for UUID, got ${bytes.length}`);
  }
  const hex = Buffer.from(bytes).toString("hex");
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20, 32)}`;
}

export function hexToBytes32(hex: string): Uint8Array {
  if (!isHex32(hex)) {
    throw new Error(`Expected 64 lowercase hex characters, got: ${hex}`);
  }
  return Uint8Array.from(Buffer.from(hex, "hex"));
}

export function bytes32ToHex(bytes: Uint8Array): string {
  if (bytes.length !== 32) {
    throw new Error(`Expected 32 bytes, got ${bytes.length}`);
  }
  return Buffer.from(bytes).toString("hex");
}

export function buildFixedBidSlots(sortedBids: readonly CommittedBid[]): BidSlot[] {
  if (
  !Array.isArray(sortedBids) ||
  sortedBids.length < 1 ||
  sortedBids.length > MAX_BID_SLOTS
) {
  throw new Error(`Expected 1..5 bids, got ${sortedBids.length}`);
}

  const slots: BidSlot[] = [];
  for (let i = 0; i < MAX_BID_SLOTS; i++) {
    const bid = sortedBids[i];
    if (bid) {
      slots.push({
        isPresent: true,
        bidId: uuidToBytes16(bid.bidId),
        supplierId: uuidToBytes16(bid.supplierId),
        acceptedSequence: BigInt(bid.acceptedSequence),
        totalPriceMinor: bid.totalPriceMinor,
        eligible: bid.eligible,
        salt: hexToBytes32(bid.salt)
      });
    } else {
      slots.push({
        isPresent: false,
        bidId: zeroBytes16(),
        supplierId: zeroBytes16(),
        acceptedSequence: 0n,
        totalPriceMinor: 0n,
        eligible: false,
        salt: zeroBytes32()
      });
    }
  }
  return slots;
}

export function computeSlotCommitment(
  tenderId: Uint8Array,
  ruleCommitment: Uint8Array,
  slot: BidSlot
): Uint8Array {
  return compactRuntime.persistentCommit(
    bidCommitmentPayloadDescriptor,
    {
      tenderId,
      ruleCommitment,
      isPresent: slot.isPresent,
      bidId: slot.bidId,
      supplierId: slot.supplierId,
      acceptedSequence: slot.acceptedSequence,
      totalPriceMinor: slot.totalPriceMinor,
      eligible: slot.eligible
    },
    slot.salt
  );
}

export function computeZkFrozenBidSet(params: {
  tenderId: string;
  ruleVersion: number;
  ruleCommitment: string;
  externalFrozenBidSet: string;
  bidCount: number;
  slots: readonly BidSlot[];
  frozenSalt: string;
}): Uint8Array {
  const tenderIdBytes = uuidToBytes16(params.tenderId);
  const ruleCommitmentBytes = hexToBytes32(params.ruleCommitment);
  const externalFrozenBytes = hexToBytes32(params.externalFrozenBidSet);
  const frozenSaltBytes = hexToBytes32(params.frozenSalt);

  const slotCommitments = params.slots.map((slot) =>
    computeSlotCommitment(tenderIdBytes, ruleCommitmentBytes, slot)
  );

  return compactRuntime.persistentCommit(
    frozenSetCommitmentPayloadDescriptor,
    {
      tenderId: tenderIdBytes,
      ruleVersion: BigInt(params.ruleVersion),
      ruleCommitment: ruleCommitmentBytes,
      externalFrozenBidSet: externalFrozenBytes,
      bidCount: BigInt(params.bidCount),
      slotCommitments
    },
    frozenSaltBytes
  );
}
