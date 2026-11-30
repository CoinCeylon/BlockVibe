
import { builder, ada, submit } from './wallet.mjs';
import { isHash } from './commitments.mjs';
import { transactionQueue } from './transactionQueue.mjs';

async function anchorInternal(w, p, kind, digest) {
  if (
    !['rule', 'bid', 'frozen'].includes(kind) ||
    !isHash(digest)
  ) {
    throw Error(
      'Expected rule/bid/frozen and a 64-character lowercase hex digest'
    );
  }

  const address = await w.getChangeAddressBech32();

  const tx = await builder(p)
    .txOut(address, ada(2000000))
    .metadataValue(674, {
      msg: ['FairTender/v1', kind, digest]
    })
    .changeAddress(address)
    .selectUtxosFrom(await w.getUtxosMesh())
    .complete();

  return submit(w, p, tx);
}

export function anchor(w, p, kind, digest) {
  return transactionQueue.enqueue(
    () => anchorInternal(w, p, kind, digest)
  );
}
