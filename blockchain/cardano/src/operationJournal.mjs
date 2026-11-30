
import {
  mkdirSync,
  readFileSync,
  writeFileSync,
  renameSync,
  rmSync
} from 'node:fs';

import { join } from 'node:path';

import { randomUUID } from 'node:crypto';

import {
  sha256,
  canonical,
  isHash
} from './commitments.mjs';


// ============================================================
// Persistent operation journal
// ============================================================

export function createOperationJournal({
  directory = '.local/api-journal'
} = {}) {

  function file(key) {
    if (
      typeof key !== 'string' ||
      !key.length
    ) {
      throw new Error('Invalid operation key');
    }

    return join(
      directory,
      `${sha256(key)}.json`
    );
  }


  // Read an existing operation.

  function readOperation(key) {
    try {
      return JSON.parse(
        readFileSync(file(key), 'utf8')
      );

    } catch (error) {

      if (error.code === 'ENOENT') {
        return null;
      }

      throw error;
    }
  }


  // Update the record using a temporary file
  // and rename to reduce partial-write risks.

  function saveOperation(key, record) {
    const path = file(key);

    const temporary =
      `${path}.${randomUUID()}.tmp`;

    try {
      writeFileSync(
        temporary,
        JSON.stringify(record, null, 2),
        {
          flag: 'wx',
          mode: 0o600
        }
      );

      renameSync(temporary, path);

    } finally {

      rmSync(temporary, {
        force: true
      });
    }
  }


  // Execute an operation only once.

  async function runOperation(
    key,
    request,
    execute
  ) {

    if (typeof execute !== 'function') {
      throw new Error(
        'Operation executor must be a function'
      );
    }

    const requestBytes = canonical(request);

    const fingerprint = sha256(requestBytes);

    const previous = readOperation(key);


    // Check whether this operation already exists.

    if (previous) {

      if (previous.fingerprint !== fingerprint) {

        const error = new Error(
          'Operation already exists with different terms'
        );

        error.code = 'OPERATION_CONFLICT';

        throw error;
      }


      // Replay the completed result.
      // Never execute the blockchain transaction again.

      if (previous.state === 'COMPLETED') {
        return previous.result;
      }


      // Prevent blind retries after uncertain operations.

      const error = new Error(
        'Existing operation requires reconciliation; do not retry automatically'
      );

      error.code = 'RECONCILIATION_REQUIRED';

      error.txHash =
        previous.cardano_tx_id ?? null;

      throw error;
    }


    mkdirSync(directory, {
      recursive: true
    });


    // Reserve the operation before blockchain execution.

    const pending = {
      key,

      fingerprint,

      request: JSON.parse(requestBytes),

      state: 'PENDING',

      cardano_tx_id: null,

      created_at: new Date().toISOString(),

      updated_at: new Date().toISOString()
    };


    // Exclusive creation prevents duplicate reservations.

    writeFileSync(
      file(key),
      JSON.stringify(pending, null, 2),
      {
        flag: 'wx',
        mode: 0o600
      }
    );


    let knownTxHash = null;


    // Preserve a known transaction hash for recovery.

    const recordTxHash = txHash => {

      if (!isHash(txHash)) {
        throw new Error(
          'Invalid operation transaction hash'
        );
      }

      knownTxHash = txHash;

      saveOperation(key, {
        ...pending,

        cardano_tx_id: txHash,

        updated_at: new Date().toISOString()
      });
    };


    try {

      const result = await execute(
        recordTxHash
      );

      saveOperation(key, {
        ...pending,

        state: 'COMPLETED',

        cardano_tx_id: knownTxHash,

        result,

        updated_at: new Date().toISOString()
      });

      return result;


    } catch (error) {

      // Keep uncertain operations blocked.
      // Preserve evidence for manual reconciliation.

      saveOperation(key, {
        ...pending,

        state: 'RECONCILIATION_REQUIRED',

        cardano_tx_id: knownTxHash,

        reported_tx_id: isHash(error?.txHash)
          ? error.txHash
          : null,

        error_code:
          error?.code ?? 'OPERATION_FAILED',

        updated_at: new Date().toISOString()
      });

      throw error;
    }
  }


  return {
    readOperation,
    runOperation
  };
}


// ============================================================
// Default journal used by the Cardano REST API
// ============================================================

const journal = createOperationJournal();

export const readOperation =
  journal.readOperation;

export const runOperation =
  journal.runOperation;
