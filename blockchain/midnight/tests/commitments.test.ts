
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import {
  canonicalJson,
  computeCanonicalCommitment,
  computeCanonicalFrozenBidSet,
  verifyCanonicalCommitment
} from "../src/commitments/canonical.js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const fixturePath = path.join(
  __dirname,
  "fixtures",
  "commitment-vectors.json"
);

interface CommitmentVector {
  id: string;
  kind: "rule" | "bid" | "frozen";
  payload: unknown;
  salt: string;
  canonical_utf8_text: string;
  expected_sha256: string;
}

interface Fixture {
  version: string;
  vectors: CommitmentVector[];
  frozen_reorder_test: {
    tender_id: string;
    input_bids: Array<{
      bid_id: string;
      bid_commitment: string;
    }>;
    salt: string;
    expected_sha256: string;
  };
  negative_tests: Array<{
    description: string;
    expected: string;
    input_bids?: Array<{
      bid_id: string;
      bid_commitment: string;
    }>;
    salt?: string;
    value_as_decimal_string?: string;
  }>;
}

const fixture = JSON.parse(
  readFileSync(fixturePath, "utf8")
) as Fixture;

describe("FairTender/v1 shared commitment vectors", () => {
  it("uses the expected commitment version", () => {
    expect(fixture.version).toBe("FairTender/v1");
  });

  it.each(fixture.vectors)(
    "matches $id canonical JSON and SHA-256",
    (vector) => {
      const encoded = canonicalJson([
        fixture.version,
        vector.kind,
        vector.salt,
        vector.payload
      ]);

      expect(encoded).toBe(vector.canonical_utf8_text);

      expect(
        computeCanonicalCommitment(
          vector.kind,
          vector.payload,
          vector.salt
        )
      ).toBe(vector.expected_sha256);

      expect(
        verifyCanonicalCommitment(
          vector.kind,
          vector.payload,
          vector.salt,
          vector.expected_sha256
        )
      ).toBe(true);
    }
  );

  it("produces the same frozen commitment when input bids are reordered", () => {
    const test = fixture.frozen_reorder_test;

    expect(
      computeCanonicalFrozenBidSet(
        test.tender_id,
        test.input_bids,
        test.salt
      )
    ).toBe(test.expected_sha256);
  });

  it("rejects duplicate bid IDs", () => {
    const test = fixture.negative_tests.find(
      (item) => item.description === "duplicate bid IDs"
    );

    expect(test).toBeDefined();

    expect(() =>
      computeCanonicalFrozenBidSet(
        fixture.frozen_reorder_test.tender_id,
        test!.input_bids!,
        fixture.frozen_reorder_test.salt
      )
    ).toThrow("Duplicate bid ID");
  });

  it("rejects an empty frozen bid set", () => {
    expect(() =>
      computeCanonicalFrozenBidSet(
        fixture.frozen_reorder_test.tender_id,
        [],
        fixture.frozen_reorder_test.salt
      )
    ).toThrow("Frozen bid set cannot be empty");
  });

  it("rejects unsafe integer values", () => {
    const test = fixture.negative_tests.find(
      (item) => item.description === "unsafe integer"
    );

    expect(test).toBeDefined();

    const unsafeValue = Number(test!.value_as_decimal_string);

    expect(Number.isSafeInteger(unsafeValue)).toBe(false);
    expect(() => canonicalJson(unsafeValue)).toThrow(
      "Only safe integer numbers are allowed"
    );
  });

  it("rejects uppercase salts", () => {
    const test = fixture.negative_tests.find(
      (item) => item.description === "uppercase salt"
    );

    expect(test).toBeDefined();

    expect(() =>
      computeCanonicalCommitment(
        "rule",
        {},
        test!.salt!
      )
    ).toThrow("Invalid commitment salt");
  });
});
