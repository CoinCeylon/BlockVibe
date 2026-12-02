
import json

from pathlib import Path

from app.core.commitments import (
    canonical,
    commitment,
    verify_commitment,
    frozen_bid_set,
    new_salt,
    is_hash,
    MAX_SAFE_INTEGER,
)


FIXTURE_PATH = (
    Path(__file__).resolve().parent
    / "fixtures"
    / "commitment-test-vectors.json"
)


def run_tests():

    passed = 0

    def verify(label, condition):

        nonlocal passed

        assert condition, label

        passed += 1

        print(f"[PASS {passed:02d}] {label}")

    def must_reject(label, operation):

        try:

            operation()

        except (ValueError, TypeError):

            verify(label, True)

        else:

            raise AssertionError(
                f"Invalid input accepted: {label}"
            )

    with FIXTURE_PATH.open(
        encoding="utf-8-sig"
    ) as file:

        vectors = json.load(file)

    print("=" * 60)
    print("FAIRTENDER COMMITMENT INTEROPERABILITY TESTS")
    print("=" * 60)

    # ==================================================
    # PART 1: OFFICIAL CARDANO COMMITMENT VECTORS
    # ==================================================

    commitment_vectors = vectors["commitments"]

    assert len(commitment_vectors) == 5

    for index, vector in enumerate(
        commitment_vectors,
        start=1,
    ):

        kind = vector["kind"]
        payload = vector["payload"]
        salt = vector["salt"]

        serialized = canonical([
            "FairTender/v1",
            kind,
            salt,
            payload,
        ])

        digest = commitment(
            kind,
            payload,
            salt,
        )

        verify(
            f"Vector {index} ({kind}): canonical JSON",
            serialized == vector["canonical_json"],
        )

        verify(
            f"Vector {index} ({kind}): UTF-8 bytes",
            serialized.encode("utf-8").hex()
            == vector["utf8_hex"],
        )

        verify(
            f"Vector {index} ({kind}): SHA-256 digest",
            digest == vector["digest"],
        )

    # ==================================================
    # PART 2: FROZEN BID-SET COMPATIBILITY
    # ==================================================

    frozen = next(
        vector
        for vector in commitment_vectors
        if vector["kind"] == "frozen"
    )

    tender_id = frozen["payload"]["tender_id"]

    unordered_bids = vectors[
        "frozen_unsorted_input"
    ]

    frozen_digest = frozen_bid_set(
        tender_id,
        unordered_bids,
        frozen["salt"],
    )

    verify(
        "Unsorted bids match Cardano frozen commitment",
        frozen_digest == frozen["digest"],
    )

    verify(
        "Frozen commitment independent of input order",
        frozen_bid_set(
            tender_id,
            list(reversed(unordered_bids)),
            frozen["salt"],
        ) == frozen_digest,
    )

    # ==================================================
    # PART 3: DETERMINISTIC SERIALIZATION
    # ==================================================

    verify(
        "Object key ordering is deterministic",
        canonical({"b": 2, "a": 1})
        == canonical({"a": 1, "b": 2}),
    )

    verify(
        "Nested object ordering is deterministic",
        canonical({
            "z": {"b": 2, "a": 1},
            "a": True,
        })
        == canonical({
            "a": True,
            "z": {"a": 1, "b": 2},
        }),
    )

    verify(
        "Array ordering is preserved",
        canonical([1, 2, 3])
        != canonical([3, 2, 1]),
    )

    verify(
        "Maximum safe integer accepted",
        canonical(MAX_SAFE_INTEGER)
        == str(MAX_SAFE_INTEGER),
    )

    # ==================================================
    # PART 4: SECURE RANDOM SALTS
    # ==================================================

    salts = {
        new_salt()
        for _ in range(100)
    }

    verify(
        "Generated salts have valid hexadecimal format",
        all(is_hash(salt) for salt in salts),
    )

    verify(
        "100 generated salts are distinct",
        len(salts) == 100,
    )

    # ==================================================
    # PART 5: TAMPER DETECTION
    # ==================================================

    rule = commitment_vectors[0]

    verify(
        "Original rule commitment verified",
        verify_commitment(
            "rule",
            rule["payload"],
            rule["salt"],
            rule["digest"],
        ),
    )

    modified_rule = {
        **rule["payload"],
        "min_ram_gb": 8,
    }

    verify(
        "Modified rule detected",
        not verify_commitment(
            "rule",
            modified_rule,
            rule["salt"],
            rule["digest"],
        ),
    )

    verify(
        "Modified salt detected",
        not verify_commitment(
            "rule",
            rule["payload"],
            "ff" * 32,
            rule["digest"],
        ),
    )

    verify(
        "Different commitment kind detected",
        not verify_commitment(
            "bid",
            rule["payload"],
            rule["salt"],
            rule["digest"],
        ),
    )

    # ==================================================
    # PART 6: INVALID INPUT REJECTION
    # ==================================================

    must_reject(
        "Floating-point value rejected",
        lambda: canonical(100.25),
    )

    must_reject(
        "Unsafe integer rejected",
        lambda: canonical(MAX_SAFE_INTEGER + 1),
    )

    must_reject(
        "Unsafe negative integer rejected",
        lambda: canonical(-MAX_SAFE_INTEGER - 1),
    )

    must_reject(
        "Nested unsafe integer rejected",
        lambda: canonical({
            "specifications": {
                "value": MAX_SAFE_INTEGER + 1,
            },
        }),
    )

    must_reject(
        "Non-string object key rejected",
        lambda: canonical({1: "invalid"}),
    )

    must_reject(
        "Invalid Unicode string rejected",
        lambda: canonical("\ud800"),
    )

    must_reject(
        "Invalid salt rejected",
        lambda: commitment(
            "rule",
            {},
            "invalid-salt",
        ),
    )

    must_reject(
        "Invalid commitment kind rejected",
        lambda: commitment(
            "unknown",
            {},
            new_salt(),
        ),
    )

    must_reject(
        "Empty frozen bid set rejected",
        lambda: frozen_bid_set(
            tender_id,
            [],
            new_salt(),
        ),
    )

    must_reject(
        "Duplicate bid ID rejected",
        lambda: frozen_bid_set(
            tender_id,
            [
                unordered_bids[0],
                unordered_bids[0],
            ],
            new_salt(),
        ),
    )

    must_reject(
        "Invalid bid commitment rejected",
        lambda: frozen_bid_set(
            tender_id,
            [{
                "bid_id": "invalid-bid",
                "bid_commitment": "invalid-hash",
            }],
            new_salt(),
        ),
    )

    assert passed == 38

    print()
    print("=" * 60)
    print("FINAL COMMITMENT TEST SUMMARY")
    print("=" * 60)

    print("Cardano commitment vectors: 5/5")
    print("Canonical JSON compatibility: Verified")
    print("UTF-8 compatibility: Verified")
    print("SHA-256 compatibility: Verified")
    print("Unicode ordering: Verified")
    print("Frozen bid-set ordering: Verified")
    print("Salt generation: Verified")
    print("Tamper detection: Verified")
    print("Invalid input rejection: Verified")

    print()
    print("Tests passed:", passed)
    print("Tests failed: 0")
    print("All commitment tests passed.")


if __name__ == "__main__":

    run_tests()
