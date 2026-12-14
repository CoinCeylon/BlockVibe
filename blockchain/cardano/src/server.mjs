
import 'dotenv/config';

import { createServer } from 'node:http';
import { timingSafeEqual } from 'node:crypto';
import { readFileSync } from 'node:fs';

import {
  provider,
  wallet
} from './wallet.mjs';

import { anchor } from './anchor.mjs';

import {
  createAnchorActivity,
  handleAnchorOperationLookup
} from './anchorOperationRoute.mjs';

import {
  isHash,
  sha256,
  canonical
} from './commitments.mjs';

import {
  lock,
  settle,
  getEscrowScriptAddress
} from './escrow.mjs';

import {
  verifyAuthorization
} from './authorization.mjs';

import {
  getEscrowStatus
} from './escrowStatus.mjs';

import {
  chainGet,
  verifyAnchor
} from './chainQueries.mjs';

import {
  runOperation,
  readOperation,
  reconcileVerifiedSettlement
} from './operationJournal.mjs';


import {
  waitForSettlementVerification
} from './settlementVerification.mjs';


// ============================================================
// 1. Server configuration
// ============================================================

const HOST =
  process.env.CARDANO_API_HOST || '127.0.0.1';

const PORT = Number(
  process.env.CARDANO_API_PORT || 3005
);

const TOKEN =
  process.env.CARDANO_API_TOKEN;

const MODE =
  process.env.CARDANO_AUTH_MODE;

if (HOST !== '127.0.0.1') {
  throw new Error(
    'Cardano MVP API must bind to localhost'
  );
}

if (
  !Number.isInteger(PORT) ||
  PORT < 1 ||
  PORT > 65535
) {
  throw new Error('Invalid API port');
}

if (!TOKEN || !/^[0-9a-f]{64}$/.test(TOKEN)) {
  throw new Error(
    'Configure a 32-byte hexadecimal CARDANO_API_TOKEN'
  );
}

// Enable VERIFIED mode only after the actual
// Midnight verification integration is ready.

if (MODE !== 'DEMO') {
  throw new Error(
    'Current MVP requires CARDANO_AUTH_MODE=DEMO'
  );
}

const publicKey = readFileSync(
  process.env.CARDANO_AUTH_PUBLIC_KEY
);


// ============================================================
// 2. Initialize Cardano wallets
// ============================================================

const p = provider();

const buyer = await wallet('buyer', p);

const supplier = await wallet('supplier', p);

const coordinator = await wallet(
  'coordinator',
  p
);

const addresses = {
  buyer: await buyer.getChangeAddressBech32(),

  supplier: await supplier.getChangeAddressBech32(),

  coordinator:
    await coordinator.getChangeAddressBech32()
};

if (
  new Set(Object.values(addresses)).size !== 3
) {
  throw new Error(
    'Buyer, supplier and coordinator must be distinct wallets'
  );
}

const scriptAddress =
  getEscrowScriptAddress();

let busy = false;

const anchorActivity =
  createAnchorActivity();


// ============================================================
// 3. HTTP utilities
// ============================================================

function apiError(
  message,
  code,
  status = 409
) {
  const error = new Error(message);

  error.code = code;
  error.httpStatus = status;

  return error;
}

function respond(res, status, data) {
  res.writeHead(status, {
    'Content-Type': 'application/json',
    'Cache-Control': 'no-store'
  });

  res.end(JSON.stringify(data));
}

function authorized(req) {
  const actual = Buffer.from(
    String(req.headers.authorization || '')
  );

  const expected = Buffer.from(
    `Bearer ${TOKEN}`
  );

  return (
    actual.length === expected.length &&
    timingSafeEqual(actual, expected)
  );
}

async function readBody(req) {
  const chunks = [];

  let size = 0;

  for await (const chunk of req) {
    size += chunk.length;

    if (size > 65536) {
      throw apiError(
        'Request body too large',
        'BODY_TOO_LARGE',
        413
      );
    }

    chunks.push(chunk);
  }

  let body;

  try {
    body = JSON.parse(
      Buffer.concat(chunks).toString('utf8') ||
      '{}'
    );

  } catch {
    throw apiError(
      'Invalid JSON request',
      'INVALID_JSON',
      400
    );
  }

  if (
    !body ||
    typeof body !== 'object' ||
    Array.isArray(body)
  ) {
    throw apiError(
      'Expected JSON object',
      'INVALID_BODY',
      400
    );
  }

  return body;
}


// ============================================================
// 4. Escrow journal utilities
// ============================================================

function lockKey(tenderId) {
  if (
    typeof tenderId !== 'string' ||
    !tenderId.trim() ||
    tenderId.length > 128
  ) {
    throw apiError(
      'Invalid tender ID',
      'INVALID_TENDER_ID',
      400
    );
  }

  return `lock:${tenderId}`;
}

function getLock(tenderId) {
  const record = readOperation(
    lockKey(tenderId)
  );

  if (!record) {
    throw apiError(
      'Escrow record not found',
      'ESCROW_NOT_FOUND',
      404
    );
  }

  if (record.state !== 'COMPLETED') {
    throw apiError(
      'Escrow requires reconciliation',
      'RECONCILIATION_REQUIRED'
    );
  }

  return record.result;
}

function expectedEscrow(record) {
  return {
    txHash: record.escrow_tx_id,

    index: record.escrow_output_index,

    scriptAddress: record.script_address,

    datumHash: record.datum_hash,

    buyerAddress:
      record.terms.buyer_address,

    supplierAddress:
      record.terms.supplier_address,

    amountLovelace:
      record.terms.amount_lovelace
  };
}


// ============================================================
// 5. Commitment anchoring
// ============================================================

async function createAnchor(body) {
  const { kind, digest } = body;

  if (
    !isHash(digest) ||
    !['rule', 'bid', 'frozen'].includes(kind)
  ) {
    throw apiError(
      'Invalid commitment',
      'INVALID_COMMITMENT',
      400
    );
  }

  return runOperation(
    `anchor:${kind}:${digest}`,

    { kind, digest },

    async recordTxHash =>
      anchorActivity.run(
        kind,
        digest,
        async () => {

          const txHash = await anchor(
            coordinator,
            p,
            kind,
            digest
          );

          recordTxHash(txHash);

          return verifyAnchor(
            txHash,
            kind,
            digest,
            addresses.coordinator
          );
        }
      )
  );
}


// ============================================================
// 6. Lock escrow payment
// ============================================================

async function lockEscrow(body) {
  const envelope = body.authorization;

  const tenderId =
    envelope?.payload?.tender_id;

  const key = lockKey(tenderId);

  if (
    !isHash(body.rule_tx) ||
    !isHash(body.frozen_tx)
  ) {
    throw apiError(
      'Invalid anchor transaction references',
      'INVALID_ANCHORS',
      400
    );
  }

  const request = {
    authorization: envelope,
    rule_tx: body.rule_tx,
    frozen_tx: body.frozen_tx
  };


  // Return an existing identical operation,
  // even if its original authorization has expired.

  const previous = readOperation(key);

  if (previous) {
    const fingerprint = sha256(
      canonical(request)
    );

    if (previous.fingerprint !== fingerprint) {
      throw apiError(
        'Existing escrow has different terms',
        'OPERATION_CONFLICT'
      );
    }

    if (previous.state === 'COMPLETED') {
      return previous.result;
    }

    throw apiError(
      'Existing lock requires reconciliation',
      'RECONCILIATION_REQUIRED'
    );
  }


  // Validate the signed authorization.

  const terms = verifyAuthorization(
    envelope,
    publicKey,
    { demo: true }
  );

  if (
    terms.buyer_address !== addresses.buyer ||
    terms.supplier_address !== addresses.supplier ||
    terms.coordinator_address !== addresses.coordinator
  ) {
    throw apiError(
      'Authorized wallet mismatch',
      'WALLET_MISMATCH',
      400
    );
  }


  // Verify rule and frozen-set commitments.

  await Promise.all([

    verifyAnchor(
      body.rule_tx,
      'rule',
      terms.rule_commitment,
      addresses.coordinator
    ),

    verifyAnchor(
      body.frozen_tx,
      'frozen',
      terms.frozen_bid_set,
      addresses.coordinator
    )
  ]);


  // Reserve the operation before submitting.

  return runOperation(
    key,
    request,

    async recordTxHash => {

      const txHash = await lock(
        buyer,
        p,
        envelope,
        publicKey,
        { demo: true }
      );

      recordTxHash(txHash);


      // Identify the escrow output.

      const utxos = await chainGet(
        `/txs/${txHash}/utxos`
      );

      const matches = utxos.outputs.filter(o =>
        o.address === scriptAddress &&
        o.collateral === false &&
        isHash(o.data_hash) &&
        Boolean(o.inline_datum) &&
        o.amount.length === 1 &&
        o.amount[0].unit === 'lovelace' &&
        o.amount[0].quantity ===
          String(terms.amount_lovelace)
      );

      if (matches.length !== 1) {
        throw apiError(
          'Unable to identify unique escrow output',
          'ESCROW_OUTPUT_UNVERIFIED'
        );
      }

      const output = matches[0];

      const result = {
        network: 'preprod',

        status: 'LOCKED',

        authorization_mode: MODE,

        escrow_tx_id: txHash,

        escrow_output_index:
          output.output_index,

        datum_hash:
          output.data_hash,

        script_address:
          scriptAddress,

        amount_lovelace:
          terms.amount_lovelace,

        terms,

        escrow_explorer:
          `https://preprod.cardanoscan.io/transaction/${txHash}`
      };


      // Independently verify the chain state.

      const verified = await getEscrowStatus(
        expectedEscrow(result)
      );

      if (verified.status !== 'LOCKED') {
        throw apiError(
          'Escrow confirmation unavailable',
          'ESCROW_UNVERIFIED'
        );
      }

      return {
        ...result,
        confirmations: verified.confirmations
      };
    }
  );
}


// ============================================================
// 7. Release or refund an escrow
// ============================================================

async function settleEscrow(body, action) {

  const record = getLock(
    body.tender_id
  );

  const terms = record.terms;

  const current = await getEscrowStatus(
    expectedEscrow(record)
  );

  const target = action === 'release'
    ? 'RELEASED'
    : 'REFUNDED';


  // Do not submit a duplicate settlement.

  if (current.status === target) {

    if (reconcileVerifiedSettlement(current)) {
      console.log(
        'Settlement journal reconciled:',
        current.settlement_tx_id
      );

    }

  return current;
  }

  if (current.status !== 'LOCKED') {
    throw apiError(
      'Escrow is not available for settlement',
      'ESCROW_NOT_LOCKED'
    );
  }


  // Validate deadline before reserving an operation.

  if (
    action === 'release' &&
    Date.now() + 12000 >= terms.deadline_ms
  ) {
    throw apiError(
      'Release deadline is too close or has passed',
      'RELEASE_DEADLINE'
    );
  }

  if (
    action === 'refund' &&
    Date.now() < terms.deadline_ms + 3000
  ) {
    throw apiError(
      'Refund deadline not reached',
      'REFUND_TOO_EARLY'
    );
  }


  const key =
    `settle:${record.escrow_tx_id}:${record.escrow_output_index}`;

  const previous = readOperation(key);

  if (previous) {
    throw apiError(
      'Previous settlement requires reconciliation',
      'RECONCILIATION_REQUIRED'
    );
  }


  // Payment terms are obtained from the trusted
  // journal, not from the HTTP request.

  return runOperation(
    key,

    { action },

    async recordTxHash => {

      const signer = action === 'release'
        ? coordinator
        : buyer;

      const txHash = await settle(
        signer,
        p,
        terms,
        record.escrow_tx_id,
        record.escrow_output_index,
        action
      );

      recordTxHash(txHash);


      // Confirm actual on-chain settlement.
      // Retry verification only; never resubmit payment.

      return waitForSettlementVerification({
        readStatus: () =>
          getEscrowStatus(expectedEscrow(record)),

        txHash,

        target,

        maxAttempts: 15,

        pollIntervalMs: 3000
      });
    }
  );
}


// ============================================================
// 8. API endpoint dispatcher
// ============================================================

async function handle(path, body) {

  switch (path) {

    case '/v1/anchors':

      return createAnchor(body);


    case '/v1/anchors/verify':

      return verifyAnchor(
        body.tx_hash,
        body.kind,
        body.digest,
        addresses.coordinator
      );


    case '/v1/escrow/lock':

      return lockEscrow(body);


    case '/v1/escrow/release':

      return settleEscrow(
        body,
        'release'
      );


    case '/v1/escrow/refund':

      return settleEscrow(
        body,
        'refund'
      );


    case '/v1/escrow/status': {

      const record = getLock(
        body.tender_id
      );

      const verified = await getEscrowStatus(
        expectedEscrow(record)
      );

      if (reconcileVerifiedSettlement(verified)) {
        console.log(
          'Settlement journal reconciled:',
        verified.settlement_tx_id
        );
      }


      return verified;
}


    case '/v1/escrow/operation': {

      const record = readOperation(
        lockKey(body.tender_id)
      );

      if (!record) {
        throw apiError(
          'Operation not found',
          'OPERATION_NOT_FOUND',
          404
        );
      }

      return {
        state: record.state,

        cardano_tx_id:
          record.cardano_tx_id,

        reported_tx_id:
          record.reported_tx_id ?? null,

        error_code:
          record.error_code ?? null,

        updated_at:
          record.updated_at
      };
    }


    default:

      throw apiError(
        'Endpoint not found',
        'NOT_FOUND',
        404
      );
  }
}


// ============================================================
// 9. HTTP server
// ============================================================

const server = createServer(
  async (req, res) => {

    const path =
      req.url?.split('?')[0];


    // Public health check.

    if (
      req.method === 'GET' &&
      path === '/health'
    ) {
      return respond(res, 200, {
        service: 'FairTender Cardano API',

        status: 'running',

        network: 'preprod',

        authorization_mode: MODE,

        busy
      });
    }


    // Authenticated read-only anchor lookup.
    // This route never acquires or clears busy.

    if (
      req.method === 'POST' &&
      path === '/v1/anchors/operation'
    ) {

      await handleAnchorOperationLookup(
        req,
        res,
        {
          authorized,
          readBody,
          respond,

          isInProgress: (kind, digest) =>
            anchorActivity.isInProgress(
              kind,
              digest
            )
        }
      );

      return;
    }


    // Protect all other endpoints.

    if (!authorized(req)) {
      return respond(res, 401, {
        error: 'UNAUTHORIZED'
      });
    }


    // Return public wallet addresses.

    if (
      req.method === 'GET' &&
      path === '/v1/addresses'
    ) {
      return respond(res, 200, {
        ...addresses,
        escrow: scriptAddress
      });
    }


    if (req.method !== 'POST') {
      return respond(res, 404, {
        error: 'NOT_FOUND'
      });
    }


    // Serialize internal API requests.

    if (busy) {
      return respond(res, 409, {
        error: 'SERVICE_BUSY',

        message:
          'Another Cardano operation is in progress'
      });
    }

    busy = true;

    try {

      const body = await readBody(req);

      const result = await handle(
        path,
        body
      );

      respond(res, 200, result);

    } catch (error) {

      console.error(
        'Cardano API error:',
        error.code || 'REQUEST_FAILED',
        error.message
      );

      const status =
        error.httpStatus ||
        (
          error.code === 'BLOCKFROST_HTTP_ERROR'
            ? 502
            : 409
        );

      respond(res, status, {
        error:
          error.code || 'REQUEST_FAILED',

        message: error.httpStatus
          ? error.message
          : 'Request failed; inspect service logs and journal before retrying'
      });

    } finally {

      busy = false;
    }
  }
);


// ============================================================
// 10. Start the API
// ============================================================

server.listen(PORT, HOST, () => {

  console.log(
    '\n========================================'
  );

  console.log(
    'FairTender Cardano REST API'
  );

  console.log(
    `URL: http://${HOST}:${PORT}`
  );

  console.log(
    'Network: Cardano Preprod'
  );

  console.log(
    `Authorization mode: ${MODE}`
  );

  console.log(
    `Escrow contract: ${scriptAddress}`
  );

  console.log(
    '========================================\n'
  );
});
