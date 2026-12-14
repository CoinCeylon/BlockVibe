import argparse
import asyncio
import json
import os
import subprocess
import uuid

from pathlib import Path

from app.core.commitments import (
    commitment,
    new_salt,
)

from app.integrations.cardano import (
    CardanoClient,
    CardanoConfig,
    CardanoError,
)


def require(condition, message):

    if not condition:
        raise RuntimeError(message)


def save_json(path, data):

    # Exclusive creation prevents overwriting evidence.

    with path.open("x", encoding="utf-8") as file:

        json.dump(data, file, indent=2)

        file.write("\n")

        file.flush()

        os.fsync(file.fileno())


def check_existing_operation(cardano_dir, digest):

    script = """
    import { readOperation }
      from './src/operationJournal.mjs';

    const digest = process.argv[1];

    const record = readOperation(
      `anchor:rule:${digest}`
    );

    if (record) {
      console.error(
        'STOP: Existing anchor operation:',
        record.state
      );
      process.exit(1);
    }

    console.log(
      'PASS: No existing anchor operation'
    );
    """

    subprocess.run(
        [
            "node",
            "--input-type=module",
            "-e",
            script,
            digest,
        ],
        cwd=cardano_dir,
        check=True,
    )


async def main(args):

    config = CardanoConfig.from_env()

    run_dir = Path(args.run_dir).resolve()

    cardano_dir = Path(args.cardano_dir).resolve()

    adapter_root = Path(
        __file__
    ).resolve().parents[2]

    cardano_root = cardano_dir.parents[1]

    require(
        not run_dir.is_relative_to(adapter_root),
        "Fixture directory must be outside the adapter repository",
    )

    require(
        not run_dir.is_relative_to(cardano_root),
        "Fixture directory must be outside the Cardano repository",
    )

    require(
        not run_dir.exists(),
        "Existing test directory found. Inspect it before continuing.",
    )

    async with CardanoClient(config) as client:

        health = await client.health()

        require(
            health.network == "preprod",
            "Unexpected network",
        )

        require(
            health.authorization_mode == "DEMO",
            "Unexpected authorization mode",
        )

        require(
            not health.busy,
            "Cardano service is busy",
        )

        print("PASS: Cardano service ready")

        # Create a synthetic procurement fixture.
        # This is not the finalized rule payload.

        payload = {
            "tender_id": str(uuid.uuid4()),
            "rule_version": 1,
            "evaluation_method":
                "lowest_price_eligible",
            "currency": "LKR",
            "minimum_ram_gb": 16,
            "test_only": True,
        }

        salt = new_salt()

        digest = commitment(
            "rule",
            payload,
            salt,
        )

        require(
            len(digest) == 64,
            "Invalid commitment length",
        )

        # A previously used run directory cannot
        # be reused for a new submission.

        run_dir.mkdir(
            parents=True,
            exist_ok=False,
        )

        save_json(
            run_dir / "fixture.json",
            {
                "encoding_version": "FairTender/v1",
                "kind": "rule",
                "payload": payload,
                "private_salt": salt,
                "digest": digest,
            },
        )

        print("PASS: Synthetic fixture persisted")

        print("Tender ID:", payload["tender_id"])

        print("Rule commitment:", digest)

        check_existing_operation(
            cardano_dir,
            digest,
        )

        # Persist evidence before sending the request.

        save_json(
            run_dir / "submission-started.json",
            {
                "kind": "rule",
                "digest": digest,
                "state": "PENDING",
            },
        )

        print(
            "Submitting rule anchor to Cardano Preprod...",
            flush=True,
        )

        try:

            receipt = await client.create_anchor(
                kind="rule",
                digest=digest,
            )

        except CardanoError as error:

            save_json(
                run_dir / "submission-error.json",
                error.to_dict(),
            )

            print(
                json.dumps(
                    error.to_dict(),
                    indent=2,
                )
            )

            raise SystemExit(1) from None

        save_json(
            run_dir / "submission-receipt.json",
            receipt.model_dump(),
        )

        print(
            json.dumps(
                receipt.model_dump(),
                indent=2,
            )
        )

        print("PASS: Live rule anchor submitted")

        # This call performs a fresh chain verification.

        try:

            verified = await client.verify_anchor(
                tx_hash=receipt.cardano_tx_id,
                kind="rule",
                digest=digest,
            )

        except CardanoError as error:

            save_json(
                run_dir / "verification-error.json",
                error.to_dict(),
            )

            print(
                json.dumps(
                    error.to_dict(),
                    indent=2,
                )
            )

            raise SystemExit(1) from None

        require(
            verified.cardano_tx_id ==
                receipt.cardano_tx_id,
            "Verification transaction mismatch",
        )

        require(
            verified.commitment == digest,
            "Verification commitment mismatch",
        )

        require(
            verified.confirmations >= 2,
            "Insufficient confirmations",
        )

        save_json(
            run_dir / "verified-receipt.json",
            verified.model_dump(),
        )

        print(
            json.dumps(
                verified.model_dump(),
                indent=2,
            )
        )

        print("PASS: Live rule anchor independently verified")

        print("Evidence directory:", run_dir)

        print("PASS: Live submission workflow completed")


if __name__ == "__main__":

    parser = argparse.ArgumentParser()

    parser.add_argument(
        "--submit",
        action="store_true",
    )

    parser.add_argument(
        "--run-dir",
        required=True,
    )

    parser.add_argument(
        "--cardano-dir",
        required=True,
    )

    args = parser.parse_args()

    if not args.submit:

        parser.error(
            "Explicit --submit flag required"
        )

    asyncio.run(main(args))
