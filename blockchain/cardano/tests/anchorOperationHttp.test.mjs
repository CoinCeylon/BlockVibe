import test from 'node:test';
import assert from 'node:assert/strict';

import {
  mkdtempSync,
  mkdirSync,
  copyFileSync,
  readFileSync,
  writeFileSync,
  rmSync
} from 'node:fs';

import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fork } from 'node:child_process';
import { once } from 'node:events';

import {
  canonical,
  sha256
} from '../src/commitments.mjs';


const TOKEN = 'c'.repeat(64);

const DIGEST = 'a'.repeat(64);

const TX_HASH = 'b'.repeat(64);

const STALE_DIGEST = 'd'.repeat(64);

const UNCERTAIN_DIGEST = 'e'.repeat(64);

const REPORTED_HASH = 'f'.repeat(64);

const MISSING_DIGEST = '0'.repeat(64);


// Prepare an isolated HTTP server.
//
// Only blockchain dependencies are simulated.
// Authentication, HTTP parsing, routing,
// busy guards and the journal remain real.

function prepareServer(directory) {

  const src = join(directory, 'src');

  mkdirSync(src);

  for (const filename of [
    'commitments.mjs',
    'operationJournal.mjs',
    'anchorRecovery.mjs',
    'anchorOperationRoute.mjs'
  ]) {

    copyFileSync(
      new URL(
        `../src/${filename}`,
        import.meta.url
      ),

      join(src, filename)
    );
  }


  let source = readFileSync(
    new URL(
      '../src/server.mjs',
      import.meta.url
    ),

    'utf8'
  ).replace(/\r\n/g, '\n');


  function replaceOnce(original, replacement) {

    assert.equal(
      source.split(original).length - 1,
      1
    );

    source = source.replace(
      original,
      replacement
    );
  }


  // Test-only changes:
  // Do not load real dotenv configuration.
  // Use an OS-assigned localhost port.

  replaceOnce(
    "import 'dotenv/config';",

    '// Test configuration provided explicitly.'
  );

  replaceOnce(
    'server.listen(PORT, HOST, () => {',

    `server.listen(0, HOST, () => {

  process.send({
    type: 'ready',
    port: server.address().port
  });`
  );


  writeFileSync(
    join(src, 'server.mjs'),
    source
  );


  const modules = {

    'wallet.mjs': `
      export function provider() {
        return {};
      }

      export async function wallet(name) {
        return {
          async getChangeAddressBech32() {
            return 'simulated-' + name;
          }
        };
      }
    `,

    'anchor.mjs': `
      export async function anchor(
        wallet,
        provider,
        kind,
        digest
      ) {

        await new Promise(resolve => {

          process.once('message', message => {

            if (message.type !== 'release') {
              throw new Error(
                'Unexpected test command'
              );
            }

            resolve();
          });

          process.send({
            type: 'anchor-started',
            kind,
            digest
          });
        });

        return '${TX_HASH}';
      }
    `,

    'chainQueries.mjs': `
      export async function chainGet() {
        throw new Error(
          'Unexpected blockchain request'
        );
      }

      export async function verifyAnchor(
        txHash,
        kind,
        digest
      ) {

        return {
          status: 'CONFIRMED',
          network: 'preprod',
          cardano_tx_id: txHash,
          kind,
          commitment: digest,
          confirmations: 3,
          block_height: 5488215,
          explorer:
            'https://preprod.cardanoscan.io/transaction/' +
            txHash
        };
      }
    `,

    'escrow.mjs': `
      export async function lock() {
        throw new Error(
          'Unexpected escrow lock'
        );
      }

      export async function settle() {
        throw new Error(
          'Unexpected escrow settlement'
        );
      }

      export function getEscrowScriptAddress() {
        return 'simulated-script';
      }
    `,

    'authorization.mjs': `
      export function verifyAuthorization() {
        throw new Error(
          'Unexpected authorization verification'
        );
      }
    `,

    'escrowStatus.mjs': `
      export async function getEscrowStatus() {
        throw new Error(
          'Unexpected escrow status lookup'
        );
      }
    `,

    'settlementVerification.mjs': `
      export async function waitForSettlementVerification() {
        throw new Error(
          'Unexpected settlement verification'
        );
      }
    `
  };


  for (const [filename, content] of
    Object.entries(modules)) {

    writeFileSync(
      join(src, filename),
      content
    );
  }


  // The simulated server only reads this file.
  // It contains no actual signing material.

  writeFileSync(
    join(directory, 'public-key.pem'),
    'test-public-key'
  );

  return join(src, 'server.mjs');
}


function journalFile(directory, digest) {

  const key = `anchor:rule:${digest}`;

  return join(
    directory,
    '.local',
    'api-journal',
    `${sha256(key)}.json`
  );
}


function seedJournal(
  directory,
  digest,
  state,
  overrides = {}
) {

  const key = `anchor:rule:${digest}`;

  const request = {
    kind: 'rule',
    digest
  };

  const now = new Date().toISOString();

  const record = {
    key,

    fingerprint: sha256(
      canonical(request)
    ),

    request,
    state,

    cardano_tx_id: null,

    created_at: now,

    updated_at: now,

    ...overrides
  };


  mkdirSync(
    join(
      directory,
      '.local',
      'api-journal'
    ),

    { recursive: true }
  );


  writeFileSync(
    journalFile(directory, digest),

    JSON.stringify(record, null, 2),

    { flag: 'wx' }
  );
}


test(
  'real HTTP server supports authenticated recovery during active anchor execution',

  { timeout: 45000 },

  async () => {

    const directory = mkdtempSync(
      join(
        tmpdir(),
        'cardano-anchor-http-'
      )
    );

    let child;

    let pending;


    try {

      const serverFile =
        prepareServer(directory);


      seedJournal(
        directory,
        STALE_DIGEST,
        'PENDING'
      );

      seedJournal(
        directory,
        UNCERTAIN_DIGEST,
        'RECONCILIATION_REQUIRED',
        {
          reported_tx_id: REPORTED_HASH,

          error_code: 'SUBMISSION_UNKNOWN'
        }
      );


      const staleBefore = readFileSync(
        journalFile(
          directory,
          STALE_DIGEST
        )
      );

      const uncertainBefore = readFileSync(
        journalFile(
          directory,
          UNCERTAIN_DIGEST
        )
      );


      // Do not inherit real Cardano secrets.

      child = fork(
        serverFile,
        [],
        {
          cwd: directory,

          execArgv: [],

          env: {
            SystemRoot:
              process.env.SystemRoot || '',

            CARDANO_API_HOST: '127.0.0.1',

            CARDANO_API_PORT: '3005',

            CARDANO_API_TOKEN: TOKEN,

            CARDANO_AUTH_MODE: 'DEMO',

            CARDANO_AUTH_PUBLIC_KEY:
              join(
                directory,
                'public-key.pem'
              )
          },

          stdio: [
            'ignore',
            'ignore',
            'inherit',
            'ipc'
          ]
        }
      );


      const [ready] = await once(
        child,
        'message',
        {
          signal:
            AbortSignal.timeout(10000)
        }
      );

      assert.equal(
        ready.type,
        'ready'
      );

      const base =
        `http://127.0.0.1:${ready.port}`;


      async function post(
        path,
        body,
        token = TOKEN,
        timeout = 5000
      ) {

        const headers = {
          'Content-Type':
            'application/json'
        };

        if (token !== null) {

          headers.Authorization =
            `Bearer ${token}`;
        }

        const response = await fetch(
          base + path,
          {
            method: 'POST',

            headers,

            body:
              typeof body === 'string'
                ? body
                : JSON.stringify(body),

            signal:
              AbortSignal.timeout(timeout)
          }
        );

        return {
          status: response.status,

          body: await response.json()
        };
      }


      function lookup(
        digest,
        token = TOKEN
      ) {

        return post(
          '/v1/anchors/operation',
          {
            kind: 'rule',
            digest
          },
          token
        );
      }


      // 1. Actual HTTP authentication.

      for (const token of [
        null,
        'invalid'
      ]) {

        const response = await lookup(
          DIGEST,
          token
        );

        assert.equal(
          response.status,
          401
        );

        assert.equal(
          response.body.error,
          'UNAUTHORIZED'
        );
      }


      // 2. Invalid JSON and commitment.

      const invalidJson = await post(
        '/v1/anchors/operation',
        '{'
      );

      assert.equal(
        invalidJson.status,
        400
      );

      assert.equal(
        invalidJson.body.error,
        'INVALID_JSON'
      );


      const invalidCommitment =
        await lookup('invalid');

      assert.equal(
        invalidCommitment.status,
        400
      );

      assert.equal(
        invalidCommitment.body.error,
        'INVALID_COMMITMENT'
      );


      // 3. Missing operation.

      const missing = await lookup(
        MISSING_DIGEST
      );

      assert.equal(missing.status, 404);

      assert.equal(
        missing.body.error,
        'OPERATION_NOT_FOUND'
      );


      // 4. Incomplete inactive operation.

      const stale = await lookup(
        STALE_DIGEST
      );

      assert.equal(stale.status, 200);

      assert.equal(
        stale.body.state,
        'PENDING'
      );

      assert.equal(
        stale.body.in_progress,
        false
      );


      // 5. Unverified reported hash.

      const uncertain = await lookup(
        UNCERTAIN_DIGEST
      );

      assert.equal(
        uncertain.status,
        200
      );

      assert.equal(
        uncertain.body.state,
        'RECONCILIATION_REQUIRED'
      );

      assert.equal(
        uncertain.body.cardano_tx_id,
        null
      );

      assert.equal(
        uncertain.body.reported_tx_id,
        REPORTED_HASH
      );

      assert.equal(
        uncertain.body.in_progress,
        false
      );


      // 6. Begin a simulated anchor operation
      // and hold it open using IPC.

      const started = once(
        child,
        'message',
        {
          signal:
            AbortSignal.timeout(10000)
        }
      );


      pending = post(
        '/v1/anchors',
        {
          kind: 'rule',
          digest: DIGEST
        },
        TOKEN,
        25000
      );

      pending.catch(() => {});


      const [event] = await started;

      assert.equal(
        event.type,
        'anchor-started'
      );

      assert.equal(
        event.digest,
        DIGEST
      );


      // 7. Health confirms the server is busy.

      const healthResponse = await fetch(
        base + '/health',
        {
          signal:
            AbortSignal.timeout(5000)
        }
      );

      const health =
        await healthResponse.json();

      assert.equal(
        health.busy,
        true
      );


      // 8. Lookup remains available while busy.

      const activeBefore = readFileSync(
        journalFile(directory, DIGEST)
      );

      const active = await lookup(
        DIGEST
      );

      assert.equal(active.status, 200);

      assert.equal(
        active.body.state,
        'PENDING'
      );

      assert.equal(
        active.body.in_progress,
        true
      );

      assert.deepEqual(
        readFileSync(
          journalFile(directory, DIGEST)
        ),

        activeBefore
      );


      // 9. Another pending record is not active.

      const unrelated = await lookup(
        STALE_DIGEST
      );

      assert.equal(
        unrelated.body.in_progress,
        false
      );


      // 10. Authentication still applies
      // while a transaction is executing.

      const unauthorized =
        await lookup(DIGEST, null);

      assert.equal(
        unauthorized.status,
        401
      );


      // 11. Transaction execution remains blocked.

      for (const [path, body] of [
        [
          '/v1/anchors',
          {
            kind: 'rule',
            digest: MISSING_DIGEST
          }
        ],

        [
          '/v1/escrow/lock',
          {}
        ]
      ]) {

        const blocked = await post(
          path,
          body
        );

        assert.equal(
          blocked.status,
          409
        );

        assert.equal(
          blocked.body.error,
          'SERVICE_BUSY'
        );
      }


      // 12. Finish the simulated operation.

      child.send({
        type: 'release'
      });

      const created = await pending;

      assert.equal(
        created.status,
        200
      );

      assert.equal(
        created.body.cardano_tx_id,
        TX_HASH
      );


      // 13. Completed operation evidence.

      const completedBefore = readFileSync(
        journalFile(directory, DIGEST)
      );

      const completed =
        await lookup(DIGEST);

      assert.equal(
        completed.status,
        200
      );

      assert.equal(
        completed.body.state,
        'COMPLETED'
      );

      assert.equal(
        completed.body.cardano_tx_id,
        TX_HASH
      );

      assert.equal(
        completed.body.in_progress,
        false
      );


      // 14. Cached replay without execution.

      const replay = await post(
        '/v1/anchors',
        {
          kind: 'rule',
          digest: DIGEST
        }
      );

      assert.deepEqual(
        replay,
        created
      );


      // 15. Lookup and replay preserve
      // all original journal bytes.

      assert.deepEqual(
        readFileSync(
          journalFile(directory, DIGEST)
        ),

        completedBefore
      );

      assert.deepEqual(
        readFileSync(
          journalFile(
            directory,
            STALE_DIGEST
          )
        ),

        staleBefore
      );

      assert.deepEqual(
        readFileSync(
          journalFile(
            directory,
            UNCERTAIN_DIGEST
          )
        ),

        uncertainBefore
      );


      const stillMissing =
        await lookup(MISSING_DIGEST);

      assert.equal(
        stillMissing.status,
        404
      );


      const finalHealthResponse =
        await fetch(
          base + '/health',
          {
            signal:
              AbortSignal.timeout(5000)
          }
        );

      const finalHealth =
        await finalHealthResponse.json();

      assert.equal(
        finalHealth.busy,
        false
      );


      console.log(
        'PASS: All 15 HTTP integration scenarios'
      );

    } finally {

      if (
        child &&
        child.exitCode === null &&
        child.signalCode === null
      ) {

        const exited = once(
          child,
          'exit'
        );

        child.kill();

        await exited;
      }

      if (pending) {

        await pending.catch(
          () => {}
        );
      }

      rmSync(directory, {
        recursive: true,
        force: true
      });
    }
  }
);
