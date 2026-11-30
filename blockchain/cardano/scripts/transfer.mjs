import {
  provider,
  wallet,
  builder,
  submit,
  ada
} from '../src/wallet.mjs';

const p = provider();

const buyer = await wallet('buyer', p);
const coordinator = await wallet('coordinator', p);

const buyerAddress = await buyer.getChangeAddressBech32();
const coordinatorAddress =
  await coordinator.getChangeAddressBech32();

const tx = await builder(p)
  .txOut(coordinatorAddress, ada(20000000))
  .changeAddress(buyerAddress)
  .selectUtxosFrom(await buyer.getUtxosMesh())
  .complete();

await submit(buyer, p, tx);