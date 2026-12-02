
import hashlib
import json
import re
import secrets

from typing import Any


COMMITMENT_VERSION = "FairTender/v1"

MAX_SAFE_INTEGER = 9007199254740991

VALID_KINDS = {"rule", "bid", "frozen"}

HASH_PATTERN = re.compile(r"[0-9a-f]{64}")


def sha256(data: bytes) -> str:

    return hashlib.sha256(data).hexdigest()


def new_salt() -> str:

    return secrets.token_hex(32)


def is_hash(value: Any) -> bool:

    return (
        isinstance(value, str)
        and HASH_PATTERN.fullmatch(value) is not None
    )


def canonical(value: Any) -> str:

    if value is None or type(value) is bool:

        return json.dumps(value)

    if type(value) is str:

        value.encode("utf-8")

        return json.dumps(
            value,
            ensure_ascii=False,
        )

    if type(value) is int:

        if abs(value) > MAX_SAFE_INTEGER:

            raise ValueError(
                "Integer exceeds JavaScript safe integer range."
            )

        return str(value)

    if type(value) is list:

        return (
            "["
            + ",".join(
                canonical(item)
                for item in value
            )
            + "]"
        )

    if type(value) is dict:

        if any(
            type(key) is not str
            for key in value
        ):

            raise ValueError(
                "JSON object keys must be strings."
            )

        sorted_keys = sorted(
            value.keys(),
            key=lambda key: key.encode("utf-16-be"),
        )

        return (
            "{"
            + ",".join(
                canonical(key)
                + ":"
                + canonical(value[key])
                for key in sorted_keys
            )
            + "}"
        )

    raise ValueError(
        "Only JSON values and safe integers are allowed."
    )


def commitment(
    kind: str,
    payload: Any,
    salt: str,
) -> str:

    if kind not in VALID_KINDS:

        raise ValueError(
            "Invalid commitment kind."
        )

    if not is_hash(salt):

        raise ValueError(
            "Invalid commitment salt."
        )

    envelope = [
        COMMITMENT_VERSION,
        kind,
        salt,
        payload,
    ]

    encoded = canonical(
        envelope
    ).encode("utf-8")

    return sha256(encoded)


def verify_commitment(
    kind: str,
    payload: Any,
    salt: str,
    expected_digest: str,
) -> bool:

    if not is_hash(expected_digest):

        return False

    actual_digest = commitment(
        kind,
        payload,
        salt,
    )

    return secrets.compare_digest(
        actual_digest,
        expected_digest,
    )


def frozen_bid_set(
    tender_id: str,
    bids: list[dict],
    salt: str,
) -> str:

    if not isinstance(tender_id, str) or not tender_id:

        raise ValueError(
            "Invalid tender ID."
        )

    if not isinstance(bids, list) or not bids:

        raise ValueError(
            "Frozen bid set cannot be empty."
        )

    normalized = []

    seen_ids = set()

    for bid in bids:

        if not isinstance(bid, dict):

            raise ValueError(
                "Invalid bid record."
            )

        bid_id = bid.get("bid_id")

        digest = bid.get("bid_commitment")

        if not isinstance(bid_id, str) or not bid_id:

            raise ValueError(
                "Invalid bid ID."
            )

        if bid_id in seen_ids:

            raise ValueError(
                "Duplicate bid ID."
            )

        if not is_hash(digest):

            raise ValueError(
                "Invalid bid commitment."
            )

        seen_ids.add(bid_id)

        normalized.append({
            "bid_id": bid_id,
            "bid_commitment": digest,
        })

    normalized.sort(
        key=lambda bid: (
            bid["bid_id"].encode("utf-16-be")
        )
    )

    payload = {
        "tender_id": tender_id,
        "bids": normalized,
    }

    return commitment(
        kind="frozen",
        payload=payload,
        salt=salt,
    )
