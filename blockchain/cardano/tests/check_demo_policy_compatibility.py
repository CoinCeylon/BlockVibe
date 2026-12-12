"""Offline JavaScript/Python DEMO escrow compatibility checks."""

import argparse
import asyncio
import base64
import json
import os
import subprocess
import sys

from pathlib import Path


POLICY_DIR = Path(__file__).resolve().parents[1]

NOW = 1800000000000

TOKEN = "a" * 64

LOCK_TX = "e" * 64

DATUM_HASH = "f" * 64


def require(condition, message):

    if not condition:
        raise RuntimeError(message)


# ============================================================
# JavaScript signing fixture
# ============================================================

JS_SOURCE = r"""
import { generateKeyPairSync } from 'node:crypto';

import {
  signDemoLockRequest
} from './src/demoEscrowPolicy.mjs';

import {
  verifyAuthorization
} from './src/authorization.mjs';

const now = 1800000000000;

const mapping = {

  network: 'preprod',

  buyer_organization_id:
    '00000000-0000-4000-8000-000000000003',

  supplier_organization_id:
    '00000000-0000-4000-8000-000000000004',

  buyer_address:
    'addr_test1' + 'q'.repeat(50),

  supplier_address:
    'addr_test1' + 'p'.repeat(50),

  coordinator_address:
    'addr_test1' + 'z'.repeat(50)

};

function anchor(kind, commitment, tx, height) {

  return {

    network: 'preprod',

    status: 'CONFIRMED',

    kind,

    commitment,

    cardano_tx_id: tx,

    confirmations: 3,

    block_height: height

  };

}

const snapshot = {

  mode: 'DEMO',

  tender_id:
    '00000000-0000-4000-8000-000000000001',

  winner_id:
    '00000000-0000-4000-8000-000000000002',

  buyer_organization_id:
    mapping.buyer_organization_id,

  supplier_organization_id:
    mapping.supplier_organization_id,

  demo_verification_id:
    '00000000-0000-4000-8000-000000000005',

  rule_commitment: 'a'.repeat(64),

  frozen_bid_set: 'b'.repeat(64),

  rule_anchor: anchor(
    'rule',
    'a'.repeat(64),
    'c'.repeat(64),
    100
  ),

  frozen_anchor: anchor(
    'frozen',
    'b'.repeat(64),
    'd'.repeat(64),
    101
  ),

  deadline_ms: now + 600000,

  procurement_price_minor: 25000000

};

// Temporary Ed25519 test keys only.

const keys = generateKeyPairSync('ed25519');

const request = signDemoLockRequest(

  snapshot,

  mapping,

  {
    privateKey: keys.privateKey,
    publicKey: keys.publicKey,
    now
  }

);

// Verify using the original Cardano authorization protocol.

verifyAuthorization(

  request.authorization,

  keys.publicKey,

  {
    demo: true,
    now
  }

);

// Never export the temporary private key.

console.log(JSON.stringify(request));
"""


def generate_request():

    allowed = {
        "PATH",
        "SYSTEMROOT",
        "WINDIR",
        "TEMP",
        "TMP",
        "PATHEXT",
        "COMSPEC",
    }

    child_env = {
        key: value
        for key, value in os.environ.items()
        if key.upper() in allowed
    }

    result = subprocess.run(

        ["node", "--input-type=module", "-"],

        input=JS_SOURCE,

        cwd=POLICY_DIR,

        env=child_env,

        text=True,

        capture_output=True,

        timeout=30,

    )

    if result.returncode != 0:

        raise RuntimeError(
            "JavaScript signing failed:\n"
            + result.stderr
        )

    return json.loads(result.stdout)


# ============================================================
# Cross-language compatibility checks
# ============================================================

async def run_checks(backend_dir):

    backend_dir = backend_dir.resolve()

    require(
        (backend_dir / "app" / "integrations" / "cardano").is_dir(),
        "Backend Cardano adapter not found",
    )

    # Import the adapter from the explicitly selected backend.

    sys.path.insert(0, str(backend_dir))

    import httpx

    from app.integrations.cardano import (
        CardanoClient,
        CardanoConfig,
        CardanoError,
        EscrowAuthorizationEnvelope,
        EscrowLockRequest,
        EscrowLockReceipt,
    )


    # CHECK 1: JavaScript signed authorization.

    request = generate_request()

    require(

        set(request) == {
            "authorization",
            "rule_tx",
            "frozen_tx",
        },

        "Unexpected request fields",

    )

    print("PASS 1: JavaScript signed request generated")


    # CHECK 2: Python authorization validation.

    authorization = (
        EscrowAuthorizationEnvelope.model_validate(
            request["authorization"]
        )
    )

    signature = base64.b64decode(
        authorization.signature,
        validate=True,
    )

    require(
        len(signature) == 64,
        "Incorrect signature length",
    )

    require(
        authorization.payload.mode == "DEMO",
        "Unexpected authorization mode",
    )

    print("PASS 2: Python authorization schema accepted")


    # CHECK 3: Complete JSON contract.

    lock_request = EscrowLockRequest.model_validate(
        request
    )

    require(
        lock_request.model_dump(mode="json") == request,
        "JavaScript/Python request mismatch",
    )

    print("PASS 3: Exact JSON contract compatibility")


    # CHECK 4: Fixed amount and authorization timing.

    terms = request["authorization"]["payload"]

    require(
        terms["amount_lovelace"] == 5000000,
        "Incorrect DEMO amount",
    )

    require(
        terms["expires_ms"] == NOW + 300000,
        "Incorrect authorization expiry",
    )

    require(
        terms["expires_ms"] <= terms["deadline_ms"],
        "Authorization expiry exceeds deadline",
    )

    require(
        terms["proof_ref"]
        == "demo:00000000-0000-4000-8000-000000000005",
        "Unexpected DEMO verification reference",
    )

    print("PASS 4: Payment policy and timing preserved")


    # CHECK 5: Synthetic escrow receipt.

    receipt = {

        "network": "preprod",

        "status": "LOCKED",

        "authorization_mode": "DEMO",

        "escrow_tx_id": LOCK_TX,

        "escrow_output_index": 0,

        "datum_hash": DATUM_HASH,

        "script_address":
            "addr_test1" + "r" * 50,

        "amount_lovelace": 5000000,

        "terms": terms,

        "escrow_explorer":
            "https://preprod.cardanoscan.io/transaction/"
            + LOCK_TX,

        "confirmations": 3,

    }

    expected = EscrowLockReceipt.model_validate(
        receipt
    )

    print("PASS 5: Compatible escrow receipt validated")


    # CHECK 6: Mocked HTTP transport.

    calls = []

    def handler(http_request):

        calls.append(http_request)

        require(
            http_request.method == "POST",
            "Incorrect HTTP method",
        )

        require(
            http_request.url.path == "/v1/escrow/lock",
            "Incorrect endpoint",
        )

        require(
            http_request.headers["Authorization"]
            == "Bearer " + TOKEN,
            "Incorrect mock authorization",
        )

        require(
            json.loads(http_request.content) == request,
            "Request changed during serialization",
        )

        require(
            http_request.extensions["timeout"]["read"]
            == 600.0,
            "Unexpected mutation timeout",
        )

        return httpx.Response(
            200,
            json=receipt,
        )

    config = CardanoConfig(api_token=TOKEN)

    async with CardanoClient(

        config,

        transport=httpx.MockTransport(handler),

    ) as cardano:

        result = await cardano.lock_escrow(

            authorization,

            request["rule_tx"],

            request["frozen_tx"],

        )

    require(
        len(calls) == 1,
        "Unexpected number of HTTP calls",
    )

    require(
        result == expected,
        "Returned escrow receipt mismatch",
    )

    print("PASS 6: Python lock transport compatible")


    # CHECK 7: Reject mismatched payment terms.

    altered_receipt = {

        **receipt,

        "amount_lovelace": 6000000,

        "terms": {

            **terms,

            "amount_lovelace": 6000000,

        },

    }

    bad_calls = []

    def altered_handler(http_request):

        bad_calls.append(http_request)

        return httpx.Response(
            200,
            json=altered_receipt,
        )

    async with CardanoClient(

        config,

        transport=httpx.MockTransport(
            altered_handler
        ),

    ) as cardano:

        try:

            await cardano.lock_escrow(

                authorization,

                request["rule_tx"],

                request["frozen_tx"],

            )

        except CardanoError as error:

            require(
                error.outcome == "UNCERTAIN",
                "Incorrect error classification",
            )

            require(
                error.requires_reconciliation,
                "Reconciliation should be required",
            )

        else:

            raise RuntimeError(
                "Mismatched payment terms accepted"
            )

    require(
        len(bad_calls) == 1,
        "Unexpected automatic mutation retry",
    )

    print("PASS 7: Mismatched payment terms rejected")

    print()

    print("SUCCESS: 7/7 cross-language compatibility checks")

    print("No real HTTP requests or blockchain transactions")


def main():

    parser = argparse.ArgumentParser(
        description=__doc__
    )

    parser.add_argument(

        "--backend-dir",

        type=Path,

        required=True,

        help="Path to the backend containing the Cardano adapter",

    )

    args = parser.parse_args()

    asyncio.run(
        run_checks(args.backend_dir)
    )


if __name__ == "__main__":

    main()
