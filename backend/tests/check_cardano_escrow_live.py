import argparse
import asyncio
import hashlib
import json
import re

from pathlib import Path

from app.integrations.cardano import (
    CardanoClient,
    CardanoConfig,
    CardanoError,
    EscrowLockReceipt,
)


FIXTURES = (
    {
        "tender_id": "DEMO-001",

        "status": "RELEASED",

        "action": "release",

        "lock_tx": (
            "5be390f452119a4422fa0e7718df81e0e"
            "efbe2fd647a2abe187be12e1a05108d"
        ),

        "settlement_tx": (
            "2545326c40da4becf599a10cd70f37cc"
            "35f5ff3bdeb89ce1a37bb34cad33ae1a"
        ),
    },

    {
        "tender_id":
            "1d806a43-c95c-4040-8e34-715b3dd81e78",

        "status": "REFUNDED",

        "action": "refund",

        "lock_tx": (
            "8005f2d45e4798f1569019ebfc89c08"
            "0ee928b680b3f963fedc343037d15f598"
        ),

        "settlement_tx": (
            "dbc64c5bb533a52c28d070b887e4d96"
            "e52f4e9e938de0400b2c3734cfe69196d"
        ),
    },
)


def require(condition, message):

    if not condition:

        raise RuntimeError(message)


def journal_path(directory, key):

    filename = hashlib.sha256(
        key.encode("utf-8")
    ).hexdigest()

    return directory / (filename + ".json")


def read_api_token(cardano_dir):

    env_file = cardano_dir / ".env"

    matches = []

    for line in env_file.read_text(
        encoding="utf-8-sig"
    ).splitlines():

        match = re.match(
            r"^\s*CARDANO_API_TOKEN\s*=(.*)$",
            line,
        )

        if match:

            matches.append(
                match.group(1).strip().strip("'\"")
            )

    require(
        len(matches) == 1,
        "Expected exactly one Cardano API token",
    )

    token = matches[0]

    require(
        re.fullmatch(
            r"[0-9a-f]{64}",
            token,
        ) is not None,
        "Invalid Cardano API token",
    )

    return token


def prepare_fixtures(cardano_dir):

    journal_dir = (
        cardano_dir
        / ".local"
        / "api-journal"
    )

    require(
        journal_dir.is_dir(),
        "Original Cardano journal directory not found",
    )

    snapshots = {}

    prepared = []

    for fixture in FIXTURES:

        tender_id = fixture["tender_id"]

        lock_key = f"lock:{tender_id}"

        lock_file = journal_path(
            journal_dir,
            lock_key,
        )

        lock_bytes = lock_file.read_bytes()

        lock_record = json.loads(
            lock_bytes
        )

        require(
            lock_record["key"] == lock_key,
            "Unexpected lock operation identity",
        )

        require(
            lock_record["state"] == "COMPLETED",
            "Original lock is not completed",
        )

        require(
            lock_record["cardano_tx_id"]
                == fixture["lock_tx"],
            "Original lock transaction mismatch",
        )

        receipt = EscrowLockReceipt.model_validate(
            lock_record["result"]
        )

        require(
            receipt.terms.tender_id == tender_id,
            "Original tender identity mismatch",
        )

        require(
            receipt.escrow_tx_id
                == fixture["lock_tx"],
            "Lock receipt transaction mismatch",
        )

        settlement_key = (
            f"settle:{receipt.escrow_tx_id}:"
            f"{receipt.escrow_output_index}"
        )

        settlement_file = journal_path(
            journal_dir,
            settlement_key,
        )

        settlement_bytes = (
            settlement_file.read_bytes()
        )

        settlement_record = json.loads(
            settlement_bytes
        )

        require(
            settlement_record["key"]
                == settlement_key,
            "Unexpected settlement operation identity",
        )

        require(
            settlement_record["state"]
                == "COMPLETED",
            "Original settlement requires investigation",
        )

        require(
            settlement_record["request"]["action"]
                == fixture["action"],
            "Original settlement action mismatch",
        )

        require(
            settlement_record["cardano_tx_id"]
                == fixture["settlement_tx"],
            "Original settlement transaction mismatch",
        )

        snapshots[lock_file] = lock_bytes

        snapshots[settlement_file] = (
            settlement_bytes
        )

        prepared.append(
            (fixture, receipt)
        )

        print(
            "PASS: Original completed journal "
            f"verified for {tender_id}"
        )

    return prepared, snapshots


async def verify_live(cardano_dir):

    token = read_api_token(cardano_dir)

    config = CardanoConfig(
        api_token=token,

        base_url="http://127.0.0.1:3005",

        read_timeout=120.0,
    )

    fixtures, snapshots = prepare_fixtures(
        cardano_dir
    )

    checks = 0

    def passed(message):

        nonlocal checks

        checks += 1

        print(f"PASS {checks}: {message}")

    try:

        async with CardanoClient(config) as client:

            health = await client.health()

            require(
                health.network == "preprod",
                "Unexpected Cardano network",
            )

            require(
                health.authorization_mode == "DEMO",
                "Unexpected authorization mode",
            )

            require(
                not health.busy,
                "Cardano service is busy",
            )

            passed(
                "Cardano Preprod service ready"
            )

            for fixture, receipt in fixtures:

                tender_id = fixture["tender_id"]

                # Read the original lock operation.
                # This endpoint does not submit transactions.

                operation = await (
                    client.get_escrow_operation(
                        tender_id
                    )
                )

                require(
                    operation.state == "COMPLETED",
                    "Unexpected lock operation state",
                )

                require(
                    operation.cardano_tx_id
                        == fixture["lock_tx"],
                    "Unexpected lock operation hash",
                )

                passed(
                    f"{tender_id}: lock evidence"
                )

                # Query current blockchain status.
                # Existing completed settlement records
                # must not require journal reconciliation.

                status = await client.get_escrow_status(
                    tender_id,

                    expected_lock=receipt,
                )

                require(
                    status.status
                        == fixture["status"],
                    "Unexpected settlement status",
                )

                passed(
                    f"{tender_id}: settlement status"
                )

                require(
                    status.settlement_tx_id
                        == fixture["settlement_tx"],
                    "Unexpected settlement transaction",
                )

                passed(
                    f"{tender_id}: settlement identity"
                )

                require(
                    status.confirmations >= 2,
                    "Insufficient confirmation depth",
                )

                passed(
                    f"{tender_id}: confirmations "
                    f"{status.confirmations}"
                )

                recipient = (
                    receipt.terms.supplier_address
                    if fixture["status"] == "RELEASED"
                    else receipt.terms.buyer_address
                )

                require(
                    status.recipient == recipient,
                    "Unexpected settlement recipient",
                )

                require(
                    status.amount_lovelace
                        == receipt.amount_lovelace,
                    "Unexpected settlement amount",
                )

                passed(
                    f"{tender_id}: amount and recipient"
                )

                require(
                    type(status.fees_lovelace) is int,
                    "Settlement fee was not normalized",
                )

                passed(
                    f"{tender_id}: fee normalization"
                )

                print(
                    json.dumps(
                        status.model_dump(
                            exclude_unset=True
                        ),
                        indent=2,
                    )
                )

            # Negative authentication check.
            # Deliberately alter only one token character.

            invalid_token = (
                ("1" if token[0] == "0" else "0")
                + token[1:]
            )

            invalid_config = CardanoConfig(
                api_token=invalid_token
            )

            async with CardanoClient(
                invalid_config
            ) as unauthorized:

                try:

                    await unauthorized.get_escrow_operation(
                        FIXTURES[0]["tender_id"]
                    )

                except CardanoError as error:

                    require(
                        error.code == "UNAUTHORIZED",
                        "Unexpected authentication error",
                    )

                    require(
                        error.http_status == 401,
                        "Expected HTTP 401",
                    )

                    require(
                        error.outcome == "READ_FAILED",
                        "Unexpected authentication outcome",
                    )

                else:

                    raise RuntimeError(
                        "Invalid token was accepted"
                    )

            passed(
                "Unauthorized operation lookup rejected"
            )

            # Derive a test identity known to be absent
            # from the original local journal.

            missing_tender = (
                "ADAPTER-READ-ONLY-MISSING-TEST"
            )

            missing_file = journal_path(
                cardano_dir / ".local" / "api-journal",
                f"lock:{missing_tender}",
            )

            require(
                not missing_file.exists(),
                "Missing-operation fixture already exists",
            )

            try:

                await client.get_escrow_operation(
                    missing_tender
                )

            except CardanoError as error:

                require(
                    error.code == "OPERATION_NOT_FOUND",
                    "Unexpected missing-operation error",
                )

                require(
                    error.http_status == 404,
                    "Expected HTTP 404",
                )

                require(
                    error.outcome == "READ_FAILED",
                    "Unexpected missing-operation outcome",
                )

            else:

                raise RuntimeError(
                    "Missing operation unexpectedly found"
                )

            require(
                not missing_file.exists(),
                "Lookup created an unexpected record",
            )

            passed(
                "Missing operation safely rejected"
            )

    finally:

        # Verify the four original records are unchanged
        # even if a live request or assertion fails.

        for path, before in snapshots.items():

            require(
                path.read_bytes() == before,
                "Original journal record changed",
            )

        print(
            "PASS: All four original journal "
            "records remain byte-for-byte unchanged"
        )

    passed(
        "Original journal preservation"
    )

    print()

    print(
        f"SUCCESS: {checks}/16 live verification checks"
    )


def main():

    parser = argparse.ArgumentParser()

    parser.add_argument(
        "--cardano-dir",
        required=True,
        type=Path,
    )

    args = parser.parse_args()

    try:

        asyncio.run(
            verify_live(
                args.cardano_dir.resolve()
            )
        )

    except CardanoError as error:

        print(
            json.dumps(
                error.to_dict(),
                indent=2,
            )
        )

        raise SystemExit(1) from None


if __name__ == "__main__":

    main()
