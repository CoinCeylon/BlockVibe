import { createHash, randomBytes, timingSafeEqual } from "node:crypto";
import type { CommittedBid } from "../types/tender.js";

export const COMMITMENT_VERSION = "FairTender/v1";
export type CommitmentKind = "rule" | "bid" | "frozen";

export function sha256Hex(data: string | Uint8Array): string {
  return createHash("sha256").update(data).digest("hex");
}

export function newSaltHex(): string {
  return randomBytes(32).toString("hex");
}

export function isHashHex(value: unknown): value is string {
  return typeof value === "string" && /^[0-9a-f]{64}$/.test(value);
}

/**
 * Deterministic canonical JSON encoding matching Cardano (`src/commitments.mjs`)
 * and Backend (`app/core/commitments.py`) byte-for-byte.
 */
export function canonicalJson(value: unknown): string {
  if (
    value === null ||
    typeof value === "string" ||
    typeof value === "boolean"
  ) {
    return JSON.stringify(value);
  }

  if (typeof value === "number") {
    if (!Number.isSafeInteger(value)) {
      throw new Error("Only safe integer numbers are allowed in canonical JSON");
    }
    return JSON.stringify(value === 0 ? 0 : value);
  }

  if (Array.isArray(value)) {
    return `[${value.map(canonicalJson).join(",")}]`;
  }

  if (
    typeof value === "object" &&
    Object.getPrototypeOf(value) === Object.prototype
  ) {
    const record = value as Record<string, unknown>;
    const sortedKeys = Object.keys(record).sort();
    return `{${sortedKeys
      .map((k) => `${JSON.stringify(k)}:${canonicalJson(record[k])}`)
      .join(",")}}`;
  }

  throw new Error("Only JSON values and safe integer amounts are allowed");
}

export function computeCanonicalCommitment(
  kind: CommitmentKind,
  payload: unknown,
  salt: string
): string {
  if (kind !== "rule" && kind !== "bid" && kind !== "frozen") {
    throw new Error(`Invalid commitment kind: ${String(kind)}`);
  }
  if (!isHashHex(salt)) {
    throw new Error("Invalid commitment salt: expected 64 lowercase hex chars");
  }
  const canonical = canonicalJson([COMMITMENT_VERSION, kind, salt, payload]);
  return sha256Hex(Buffer.from(canonical, "utf8"));
}

export function verifyCanonicalCommitment(
  kind: CommitmentKind,
  payload: unknown,
  salt: string,
  expectedDigest: string
): boolean {
  if (!isHashHex(expectedDigest)) {
    return false;
  }
  const actual = computeCanonicalCommitment(kind, payload, salt);
  return timingSafeEqual(
    Buffer.from(actual, "hex"),
    Buffer.from(expectedDigest, "hex")
  );
}

export interface FrozenBidEntry {
  bid_id: string;
  bid_commitment: string;
}

export function computeCanonicalFrozenBidSet(
  tenderId: string,
  bids: readonly FrozenBidEntry[],
  salt: string
): string {
  if (typeof tenderId !== "string" || tenderId.length === 0) {
    throw new Error("Invalid tender ID");
  }
  if (!Array.isArray(bids) || bids.length === 0) {
    throw new Error("Frozen bid set cannot be empty");
  }

  const sorted = [...bids].sort((a, b) =>
    a.bid_id < b.bid_id ? -1 : a.bid_id > b.bid_id ? 1 : 0
  );

  const seen = new Set<string>();
  const normalized: FrozenBidEntry[] = [];

  for (const b of sorted) {
    if (typeof b.bid_id !== "string" || b.bid_id.length === 0) {
      throw new Error("Invalid bid ID in frozen set");
    }
    if (seen.has(b.bid_id)) {
      throw new Error(`Duplicate bid ID in frozen set: ${b.bid_id}`);
    }
    if (!isHashHex(b.bid_commitment)) {
      throw new Error(`Invalid bid commitment for bid ${b.bid_id}`);
    }
    seen.add(b.bid_id);
    normalized.push({
      bid_id: b.bid_id,
      bid_commitment: b.bid_commitment
    });
  }

  return computeCanonicalCommitment(
    "frozen",
    { tender_id: tenderId, bids: normalized },
    salt
  );
}

/**
 * Builds the canonical FairTender/v1 bid commitment for a quotation.
 */
export function computeStandardBidCommitment(
  tenderId: string,
  bid: CommittedBid
): string {
  return computeCanonicalCommitment(
    "bid",
    {
      tender_id: tenderId,
      bid_id: bid.bidId,
      supplier_id: bid.supplierId,
      accepted_sequence: bid.acceptedSequence,
      total_price_minor: Number(bid.totalPriceMinor),
      eligible: bid.eligible
    },
    bid.salt
  );
}

/**
 * Computes or verifies the Cardano/Backend canonical frozenBidSet digest
 * from a list of committed bids.
 */
export function deriveExternalFrozenBidSet(
  tenderId: string,
  bids: readonly CommittedBid[],
  frozenSalt: string
): string {
  const entries: FrozenBidEntry[] = bids.map((bid) => ({
    bid_id: bid.bidId,
    bid_commitment:
      bid.bidCommitment ?? computeStandardBidCommitment(tenderId, bid)
  }));
  return computeCanonicalFrozenBidSet(tenderId, entries, frozenSalt);
}
