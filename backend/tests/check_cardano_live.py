import asyncio
import json

from dataclasses import replace

from app.integrations.cardano import (
    CardanoClient,
    CardanoConfig,
    CardanoAuthenticationError,
)


RULE_DIGEST = (
    "db2fc65bd495fe496f5a9956af4bcad866"
    "f865e3dc82884d1c42f11a5e72088d"
)

RULE_TX_HASH = (
    "23dbbf98d63ff251c964edb901bbbd811"
    "a9fb5e8edc34399a96b2a4307dc0c2b"
)

BID_DIGEST = (
    "ff867de2964423938cdf13425c76ef4d40"
    "fa81c1dce47b19be28c82c6808e47f"
)

BID_TX_HASH = (
    "1ba123d77bc459c90e48cddd584b5e1d2"
    "e64dee4177c02daf7f4981192f9007f"
)

FROZEN_DIGEST = (
    "7637f5c40b35c7cd48a330b4ffcb44d7"
    "baceed39cc4b1b9d83b67b0bde6232a1"
)

FROZEN_TX_HASH = (
    "56af83531fb8e5d1dc37dc2111c05414"
    "a89f4f8b276f21aaa7cdab72cba0de5d"
)


def require(condition, message):

    if not condition:
        raise RuntimeError(message)


async def main():

    config = CardanoConfig.from_env()

    print("========================================")
    print("FairTender Cardano Live Read-Only Tests")
    print("========================================")

    print(config)

    async with CardanoClient(config) as client:

        health = await client.health()

        print(
            json.dumps(
                health.model_dump(),
                indent=2,
            )
        )

        require(
            health.network == "preprod",
            "Unexpected blockchain network",
        )

        require(
            health.authorization_mode == "DEMO",
            "Unexpected authorization mode",
        )

        require(
            not health.busy,
            "Cardano service is busy",
        )

        print("PASS: Live service health")

        fixtures = [
            (
                "rule",
                RULE_DIGEST,
                RULE_TX_HASH,
            ),
            (
                "bid",
                BID_DIGEST,
                BID_TX_HASH,
            ),
            (
                "frozen",
                FROZEN_DIGEST,
                FROZEN_TX_HASH,
            ),
        ]

        for kind, digest, tx_hash in fixtures:

            receipt = await client.verify_anchor(
                tx_hash=tx_hash,
                kind=kind,
                digest=digest,
            )

            require(
                receipt.cardano_tx_id == tx_hash,
                "Transaction hash mismatch",
            )

            require(
                receipt.commitment == digest,
                "Commitment mismatch",
            )

            require(
                receipt.kind == kind,
                "Commitment kind mismatch",
            )

            require(
                receipt.confirmations >= 2,
                "Insufficient confirmations",
            )

            print(
                json.dumps(
                    receipt.model_dump(),
                    indent=2,
                )
            )

            print(
                f"PASS: Live {kind} anchor verification"
            )

    # Test authentication using a deliberately
    # incorrect token and a read-only endpoint.

    replacement = (
        "0" if config.api_token[0] != "0" else "1"
    )

    invalid_token = (
        replacement + config.api_token[1:]
    )

    invalid_config = replace(
        config,
        api_token=invalid_token,
    )

    async with CardanoClient(
        invalid_config
    ) as client:

        try:

            await client.verify_anchor(
                tx_hash=RULE_TX_HASH,
                kind="rule",
                digest=RULE_DIGEST,
            )

        except CardanoAuthenticationError as error:

            require(
                error.code == "UNAUTHORIZED",
                "Unexpected authentication error",
            )

            require(
                error.http_status == 401,
                "Unexpected HTTP status",
            )

            require(
                error.outcome == "READ_FAILED",
                "Unexpected outcome classification",
            )

            print(
                json.dumps(
                    error.to_dict(),
                    indent=2,
                )
            )

            print("PASS: Live authentication rejection")

        else:

            raise RuntimeError(
                "Invalid authentication was accepted"
            )

    print("========================================")
    print("PASS: All 5 live read-only checks")
    print("No blockchain transactions submitted")
    print("========================================")


if __name__ == "__main__":

    asyncio.run(main())
