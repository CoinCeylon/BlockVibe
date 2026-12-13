"""Offline Python-to-runtime-signer compatibility verification.

Uses temporary Ed25519 keys, synthetic snapshots and HTTPX MockTransport.
Never submits a real blockchain transaction.
"""

import argparse
import asyncio
import base64
import copy
import json
import os
import shutil
import subprocess
import sys
import tempfile
import time

from pathlib import Path


CARDANO_DIR = Path(__file__).resolve().parents[1]

CLI = CARDANO_DIR / "src" / "runtimeEscrowSignerCli.mjs"

GATE = "FAIRTENDER_RUNTIME_SIGNING_ENABLED"
DIRECTORY = "FAIRTENDER_RUNTIME_SIGNER_CONFIG_DIR"
PIN = "FAIRTENDER_COORDINATOR_PUBLIC_KEY_SHA256"


def require(condition, message):

    if not condition:
        raise RuntimeError(message)


def uuid(number):

    return (
        "00000000-0000-4000-8000-"
        + str(number).zfill(12)
    )


def milliseconds():

    return time.time_ns() // 1_000_000


def isolated_environment():

    allowed = {
        "PATH",
        "SYSTEMROOT",
        "WINDIR",
        "TEMP",
        "TMP",
        "PATHEXT",
        "COMSPEC",
    }

    return {
        name: value
        for name, value in os.environ.items()
        if name.upper() in allowed
    }


def run_node(node, args, environment, input_bytes=b""):

    return subprocess.run(
        [node, *args],
        cwd=str(CARDANO_DIR),
        env=environment,
        input=input_bytes,
        capture_output=True,
        timeout=15,
        shell=False,
        check=False,
    )


KEY_GENERATOR = r"""
import {
    generateKeyPairSync,
    createHash
} from 'node:crypto';

import { writeFileSync } from 'node:fs';

import { join } from 'node:path';

const directory = process.argv[1];

const pair = generateKeyPairSync('ed25519');

writeFileSync(
    join(directory, 'private.pem'),
    pair.privateKey.export({
        type: 'pkcs8',
        format: 'pem'
    }),
    { mode: 0o600, flag: 'wx' }
);

writeFileSync(
    join(directory, 'public.pem'),
    pair.publicKey.export({
        type: 'spki',
        format: 'pem'
    }),
    { flag: 'wx' }
);

const fingerprint = createHash('sha256')
    .update(pair.publicKey.export({
        type: 'spki',
        format: 'der'
    }))
    .digest('hex');

process.stdout.write(fingerprint);
"""


SIGNATURE_VERIFIER = r"""
import { readFileSync } from 'node:fs';

import { createPublicKey } from 'node:crypto';

import {
    verifyAuthorization
} from './src/authorization.mjs';

const request = JSON.parse(
    readFileSync(0, 'utf8')
);

const key = createPublicKey(
    readFileSync(process.argv[1])
);

verifyAuthorization(
    request.authorization,
    key,
    { demo: true }
);

process.stdout.write('VERIFIED');
"""


def make_mapping():

    return {
        "network": "preprod",
        "buyer_organization_id": uuid(1),
        "supplier_organization_id": uuid(2),
        "buyer_address": "addr_test1" + "q" * 50,
        "supplier_address": "addr_test1" + "p" * 50,
        "coordinator_address": "addr_test1" + "z" * 50,
    }


def make_snapshot():

    return {
        "mode": "DEMO",
        "tender_id": uuid(3),
        "winner_id": uuid(4),
        "buyer_organization_id": uuid(1),
        "supplier_organization_id": uuid(2),
        "demo_verification_id": uuid(5),

        "rule_commitment": "a" * 64,
        "frozen_bid_set": "b" * 64,

        "rule_anchor": {
            "network": "preprod",
            "status": "CONFIRMED",
            "kind": "rule",
            "commitment": "a" * 64,
            "cardano_tx_id": "c" * 64,
            "confirmations": 3,
            "block_height": 100,
        },

        "frozen_anchor": {
            "network": "preprod",
            "status": "CONFIRMED",
            "kind": "frozen",
            "commitment": "b" * 64,
            "cardano_tx_id": "d" * 64,
            "confirmations": 3,
            "block_height": 101,
        },

        "deadline_ms": milliseconds() + 600_000,
    }


def encode(value):

    return json.dumps(
        value,
        ensure_ascii=False,
        allow_nan=False,
        separators=(",", ":"),
    ).encode("utf-8")


async def main():

    parser = argparse.ArgumentParser()

    parser.add_argument(
        "--backend-dir",
        required=True,
        type=Path,
    )

    args = parser.parse_args()

    backend = args.backend_dir.resolve()

    require(
        (backend / "app" / "integrations" / "cardano").is_dir(),
        "Backend adapter directory missing",
    )

    sys.path.insert(0, str(backend))

    import httpx

    from app.integrations.cardano import (
        CardanoClient,
        CardanoConfig,
        CardanoError,
        EscrowLockRequest,
    )

    for name in (GATE, DIRECTORY, PIN):

        require(
            name not in os.environ,
            "Unexpected parent runtime configuration",
        )

    require(
        "CARDANO_API_TOKEN" not in os.environ,
        "Use isolated development environment",
    )

    node = shutil.which("node")

    require(node is not None, "Node.js unavailable")

    environment = isolated_environment()

    with tempfile.TemporaryDirectory(
        prefix="fairtender-runtime-python-"
    ) as temporary:

        directory = Path(temporary).resolve()

        # CHECK 1: Default-disabled execution.

        disabled = run_node(
            node,
            [str(CLI)],
            environment,
        )

        require(
            disabled.returncode == 1
            and disabled.stdout == b""
            and disabled.stderr.strip()
                == b"RUNTIME_SIGNING_REJECTED",
            "Disabled CLI invocation was not rejected",
        )

        print("PASS 1: Default-disabled Python invocation")

        # Create synthetic keys. No real key is accessed.

        generated = run_node(
            node,
            [
                "--input-type=module",
                "-e",
                KEY_GENERATOR,
                str(directory),
            ],
            environment,
        )

        require(
            generated.returncode == 0,
            "Temporary key generation failed",
        )

        fingerprint = generated.stdout.decode("ascii")

        require(
            len(fingerprint) == 64
            and all(
                c in "0123456789abcdef"
                for c in fingerprint
            ),
            "Invalid temporary public-key fingerprint",
        )

        mapping = make_mapping()

        config = {
            "purpose": "FAIRTENDER_DEMO_RUNTIME_V1",
            "wallet_mapping": mapping,
        }

        (directory / "config.json").write_bytes(
            encode(config)
        )

        snapshot = make_snapshot()

        child_environment = {
            **environment,
            GATE: "1",
            DIRECTORY: str(directory),
            PIN: fingerprint,
        }

        # CHECK 2: Actual Python-to-Node subprocess.

        before = milliseconds()

        result = run_node(
            node,
            [str(CLI)],
            child_environment,
            encode(snapshot),
        )

        after = milliseconds()

        require(
            result.returncode == 0
            and result.stderr == b""
            and bool(result.stdout),
            "Runtime signing subprocess failed",
        )

        output = json.loads(
            result.stdout.decode("utf-8")
        )

        print("PASS 2: Python invoked actual runtime signer")

        # CHECK 3: Actual backend model validation.

        request = EscrowLockRequest.model_validate(
            output
        )

        require(
            request.model_dump(mode="json") == output,
            "Python serialization changed signed request",
        )

        require(
            json.loads(encode(output)) == output,
            "JSON round-trip changed signed envelope",
        )

        print("PASS 3: Exact backend JSON contract accepted")

        # CHECK 4: Fixed payment policy and signed terms.

        payload = output["authorization"]["payload"]

        expected = {
            "mode": "DEMO",
            "tender_id": snapshot["tender_id"],
            "winner_id": snapshot["winner_id"],
            "rule_commitment": snapshot["rule_commitment"],
            "frozen_bid_set": snapshot["frozen_bid_set"],
            "proof_ref": (
                "demo:" + snapshot["demo_verification_id"]
            ),
            "buyer_address": mapping["buyer_address"],
            "supplier_address": mapping["supplier_address"],
            "coordinator_address": mapping["coordinator_address"],
            "amount_lovelace": 5_000_000,
            "deadline_ms": snapshot["deadline_ms"],
        }

        require(
            set(payload) == set(expected) | {"expires_ms"},
            "Unexpected authorization fields",
        )

        require(
            all(
                payload[name] == value
                for name, value in expected.items()
            ),
            "Signed authorization terms mismatch",
        )

        require(
            before + 300_000
            <= payload["expires_ms"]
            <= after + 300_000,
            "Authorization lifetime mismatch",
        )

        require(
            payload["expires_ms"] <= payload["deadline_ms"],
            "Authorization exceeds escrow deadline",
        )

        require(
            output["rule_tx"]
            == snapshot["rule_anchor"]["cardano_tx_id"]
            and output["frozen_tx"]
            == snapshot["frozen_anchor"]["cardano_tx_id"],
            "Anchor transaction mismatch",
        )

        signature = base64.b64decode(
            output["authorization"]["signature"],
            validate=True,
        )

        require(
            len(signature) == 64,
            "Invalid Ed25519 signature length",
        )

        print("PASS 4: Fixed escrow policy and timing preserved")

        # CHECK 5: Original cryptographic protocol.

        verified = run_node(
            node,
            [
                "--input-type=module",
                "-e",
                SIGNATURE_VERIFIER,
                str(directory / "public.pem"),
            ],
            environment,
            encode(output),
        )

        require(
            verified.returncode == 0
            and verified.stdout == b"VERIFIED"
            and verified.stderr == b"",
            "Original authorization verification failed",
        )

        print("PASS 5: Original Ed25519 protocol verified")

        # Prepare simulated Cardano receipt.

        receipt_data = {
            "network": "preprod",
            "status": "LOCKED",
            "authorization_mode": "DEMO",
            "escrow_tx_id": "e" * 64,
            "escrow_output_index": 0,
            "amount_lovelace": 5_000_000,
            "escrow_explorer": (
                "https://preprod.cardanoscan.io/transaction/"
                + "e" * 64
            ),
            "datum_hash": "f" * 64,
            "script_address": "addr_test1" + "r" * 50,
            "terms": copy.deepcopy(payload),
            "confirmations": 3,
        }

        calls = []

        # Synthetic token and unreachable local URL.
        # Every request is intercepted by MockTransport.

        token = "1" * 64

        cardano_config = CardanoConfig(
            api_token=token,
            base_url="http://127.0.0.1:1",
        )

        def mock_handler(http_request):

            calls.append(http_request)

            require(
                http_request.method == "POST"
                and http_request.url.path == "/v1/escrow/lock",
                "Unexpected transport endpoint",
            )

            require(
                http_request.headers.get("Authorization")
                == "Bearer " + token,
                "Mock authentication mismatch",
            )

            require(
                json.loads(http_request.content) == output,
                "Adapter changed signed request",
            )

            return httpx.Response(
                200,
                json=receipt_data,
            )

        # CHECK 6: Actual adapter with mocked transport.

        async with CardanoClient(
            cardano_config,
            transport=httpx.MockTransport(mock_handler),
        ) as cardano:

            receipt = await cardano.lock_escrow(
                request.authorization,
                request.rule_tx,
                request.frozen_tx,
            )

        require(
            receipt.status == "LOCKED"
            and receipt.amount_lovelace == 5_000_000
            and receipt.terms == request.authorization.payload
            and len(calls) == 1,
            "Mock escrow receipt mismatch",
        )

        print("PASS 6: Actual adapter transport compatible")

        # CHECK 7: Reject inconsistent receipt, no retry.

        receipt_data["terms"]["winner_id"] = uuid(999)

        calls.clear()

        async with CardanoClient(
            cardano_config,
            transport=httpx.MockTransport(mock_handler),
        ) as cardano:

            try:

                await cardano.lock_escrow(
                    request.authorization,
                    request.rule_tx,
                    request.frozen_tx,
                )

            except CardanoError as exc:

                require(
                    exc.outcome == "UNCERTAIN",
                    "Incorrect mismatch outcome",
                )

            else:

                raise RuntimeError(
                    "Mismatched receipt was accepted"
                )

        require(
            len(calls) == 1,
            "Adapter retried uncertain operation",
        )

        print("PASS 7: Receipt mismatch rejected without retry")

        # CHECK 8: Wrong trusted public-key fingerprint.

        wrong_pin_environment = {
            **child_environment,
            PIN: (
                "0" * 64
                if fingerprint != "0" * 64
                else "1" * 64
            ),
        }

        rejected = run_node(
            node,
            [str(CLI)],
            wrong_pin_environment,
            encode(snapshot),
        )

        require(
            rejected.returncode == 1
            and rejected.stdout == b""
            and rejected.stderr.strip()
                == b"RUNTIME_SIGNING_REJECTED",
            "Untrusted signer key was not rejected",
        )

        print("PASS 8: Incorrect trusted key pin rejected")

    print()
    print("SUCCESS: 8/8 runtime signer compatibility checks")
    print("Temporary signing configuration removed")
    print("No real HTTP requests or blockchain transactions")


if __name__ == "__main__":

    asyncio.run(main())
