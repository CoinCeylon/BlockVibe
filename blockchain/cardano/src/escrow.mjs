
import { readFileSync } from 'node:fs';

import {
  applyParamsToScript,
  resolvePlutusScriptAddress,
  resolvePaymentKeyHash,
  conStr,
  byteString,
  integer,
  unixTimeToEnclosingSlot,
  SLOT_CONFIG_NETWORK
} from '@meshsdk/core';

import { sha256 } from './commitments.mjs';
import { verifyAuthorization } from './authorization.mjs';

import {
  builder,
  ada,
  submit,
  ensureSettlementFunds
} from './wallet.mjs';

import { transactionQueue } from './transactionQueue.mjs';

import {
  getLatestSlot,
  waitForSlot
} from './chainTime.mjs';


function script() {
  const blueprint = JSON.parse(
    readFileSync('escrow/plutus.json', 'utf8')
  );

  const v = blueprint.validators.find(
    x => x.title === 'escrow.escrow.spend'
  );

  if (!v) {
    throw Error(
      'Escrow validator not found; run aiken build and inspect blueprint'
    );
  }

  const code = applyParamsToScript(
    v.compiledCode,
    []
  );

  return {
    code,
    address: resolvePlutusScriptAddress(
      { code, version: 'V3' },
      0
    )
  };
}


const keyHash = address =>
  resolvePaymentKeyHash(address);


function datum(t) {
  return conStr(
    0,
    [
      sha256(t.tender_id),
      sha256(t.winner_id),
      t.rule_commitment,
      t.frozen_bid_set,
      sha256(t.proof_ref),
      keyHash(t.buyer_address),
      keyHash(t.supplier_address),
      keyHash(t.coordinator_address)
    ]
      .map(byteString)
      .concat([
        integer(t.amount_lovelace),
        integer(t.deadline_ms)
      ])
  );
}


// Create an escrow lock transaction
async function lockInternal(
  w,
  p,
  envelope,
  publicKey,
  options = {}
) {
  const t = verifyAuthorization(
    envelope,
    publicKey,
    options
  );

  const address = await w.getChangeAddressBech32();

  if (address !== t.buyer_address) {
    throw Error('Wrong buyer wallet');
  }

  const { address: scriptAddress } = script();

  const tx = await builder(p)
    .txOut(
      scriptAddress,
      ada(t.amount_lovelace)
    )
    .txOutInlineDatumValue(
      datum(t),
      'JSON'
    )
    .changeAddress(address)
    .selectUtxosFrom(
      await w.getUtxosMesh()
    )
    .complete();

  return submit(w, p, tx);
}


// Release or refund an escrow transaction
async function settleInternal(
  w,
  p,
  t,
  txHash,
  index,
  action
) {
  if (!['release', 'refund'].includes(action)) {
    throw Error('Unknown action');
  }

  const {
    address: scriptAddress,
    code
  } = script();

  const u = (
    await p.fetchAddressUTxOs(scriptAddress)
  ).find(
    x =>
      x.input.txHash === txHash &&
      x.input.outputIndex === index
  );

  if (!u) {
    throw Error(
      'Escrow UTxO missing or already spent; check confirmation and index'
    );
  }

  const address = await w.getChangeAddressBech32();


  // Reject premature requests before spending fees
  // on collateral preparation.

  if (
    action === 'refund' &&
    Date.now() < t.deadline_ms + 3000
  ) {
    throw Error('Refund deadline not reached');
  }

  if (
    action === 'release' &&
    Date.now() + 12000 >= t.deadline_ms
  ) {
    throw Error(
      'Not enough time before release deadline'
    );
  }


  // Prepare collateral and separate funding UTxOs.

  const {
    collateral: coll,
    funds,
    prepared
  } = await ensureSettlementFunds(w, p);

  console.log(
    JSON.stringify(
      {
        collateral_tx: coll.input.txHash,
        collateral_index: coll.input.outputIndex,
        collateral_lovelace:
          coll.output.amount[0].quantity,
        available_fee_utxos: funds.length,
        automatically_prepared: prepared
      },
      null,
      2
    )
  );


  // Build the settlement transaction.

  const slot = ms =>
    unixTimeToEnclosingSlot(
      ms,
      SLOT_CONFIG_NETWORK.preprod
    );

  const b = builder(p)
    .spendingPlutusScriptV3()
    .txIn(
      txHash,
      index,
      u.output.amount,
      u.output.address
    )
    .txInInlineDatumPresent()
    .txInRedeemerValue(
      conStr(
        action === 'release' ? 0 : 1,
        []
      ),
      'JSON'
    )
    .txInScript(code)
    .txOut(
      action === 'release'
        ? t.supplier_address
        : t.buyer_address,
      ada(t.amount_lovelace)
    )
    .requiredSignerHash(keyHash(address))
    .txInCollateral(
      coll.input.txHash,
      coll.input.outputIndex,
      coll.output.amount,
      coll.output.address
    )
    .changeAddress(address)
    .selectUtxosFrom(funds);


  // RELEASE: Validate the upper transaction validity slot.

  if (action === 'release') {
    const latestSlot = await getLatestSlot();

    const now = Date.now();

    const end = Math.min(
      now + 180000,
      t.deadline_ms - 2000
    );

    const endSlot = slot(end);

    if (
      end <= now + 10000 ||
      endSlot <= latestSlot + 10
    ) {
      throw new Error(
        'Not enough time before release deadline'
      );
    }

    b.invalidHereafter(endSlot);

  } else {

    // REFUND: Wait until the blockchain reaches
    // the required refund validity slot.

    if (Date.now() < t.deadline_ms + 3000) {
      throw Error('Refund deadline not reached');
    }

    const requiredSlot =
      slot(t.deadline_ms) + 1;

    console.log(
      `Checking refund slot readiness: ${requiredSlot}`
    );

    const latestSlot = await waitForSlot(
      requiredSlot
    );

    console.log(
      `Blockchain ready at slot ${latestSlot}`
    );


    // Calculate expiry after the readiness check.

    const endSlot = slot(
      Date.now() + 180000
    );

    if (
      endSlot <= Math.max(
        latestSlot,
        requiredSlot
      ) + 10
    ) {
      throw new Error(
        'Invalid refund transaction validity window'
      );
    }

    b.invalidBefore(requiredSlot)
      .invalidHereafter(endSlot);
  }


  // Complete, sign and submit the transaction.

  const tx = await b.complete();

  return submit(w, p, tx);
}


// Public lock function.
// All transactions use the shared FIFO queue.

export function lock(
  w,
  p,
  envelope,
  publicKey,
  options = {}
) {
  return transactionQueue.enqueue(
    () =>
      lockInternal(
        w,
        p,
        envelope,
        publicKey,
        options
      )
  );
}


// Public settlement function.
// Prevents concurrent transaction execution.

export function settle(
  w,
  p,
  t,
  txHash,
  index,
  action
) {
  return transactionQueue.enqueue(
    () =>
      settleInternal(
        w,
        p,
        t,
        txHash,
        index,
        action
      )
  );
}
