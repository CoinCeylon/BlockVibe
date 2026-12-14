import { readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import * as compactRuntime from "@midnight-ntwrk/compact-runtime";
import * as ledger from "@midnightntwrk/ledger-v9";
import * as zkir from "@midnightntwrk/zkir-v3";
import { nodeZkConfigProvider } from "@midnightntwrk/midnight-js-node-zk-config-provider";
import { httpClientProvingProvider } from "@midnightntwrk/midnight-js-http-client-proof-provider";
import {
  Contract,
  type BidSlot
} from "../../contracts/managed/fair_tender/contract/index.js";
import { deriveExternalFrozenBidSet, sha256Hex } from "../commitments/canonical.js";
import {
  buildFixedBidSlots,
  bytes32ToHex,
  computeZkFrozenBidSet,
  hexToBytes32,
  uuidToBytes16,
  zeroBytes16
} from "../commitments/zkCommitments.js";
import { validateTenderEvaluationInput } from "../selection/selection.js";
import type {
  FairTenderPublicInputs,
  MidnightProofArtifact,
  TenderEvaluationInput
} from "../types/tender.js";
import {
  createFairTenderWitnesses,
  type FairTenderPrivateState
} from "./witnesses.js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const MODULE_ROOT = path.resolve(__dirname, "../..");

export const DEFAULT_MANAGED_CONTRACT_DIR = path.join(
  MODULE_ROOT,
  "contracts/managed/fair_tender"
);

export const DEFAULT_ZK_PARAMS_DIR = path.join(MODULE_ROOT, ".cache/zk-params");
export const DEFAULT_CIRCUIT_ID = "proveTenderEvaluation" as const;
export const DEFAULT_CIRCUIT_VERSION = "fair_tender/0.28.0";

export interface ProverOptions {
  managedContractDir?: string;
  zkParamsDir?: string;
  proofServerUrl?: string;
  network?: string;
}

/**
 * Creates a KeyMaterialProvider backed by local compiled artifacts
 * (keys/ + zkir/) and cached Midnight BLS/KZG parameter files.
 */
export function createLocalKeyMaterialProvider(
  managedContractDir = DEFAULT_MANAGED_CONTRACT_DIR,
  zkParamsDir = DEFAULT_ZK_PARAMS_DIR
): zkir.KeyMaterialProvider {
  const zkConfig = nodeZkConfigProvider<"proveTenderEvaluation">({
    directory: managedContractDir
  });

  return {
    async lookupKey(keyLocation: string) {
      if (keyLocation !== DEFAULT_CIRCUIT_ID) {
        return undefined;
      }
      const [proverKey, verifierKey, ir] = await Promise.all([
        zkConfig.getProverKey(DEFAULT_CIRCUIT_ID),
        zkConfig.getVerifierKey(DEFAULT_CIRCUIT_ID),
        zkConfig.getZKIR(DEFAULT_CIRCUIT_ID)
      ]);
      return {
        proverKey,
        verifierKey,
        ir
      };
    },
    async getParams(k: number): Promise<Uint8Array> {
      const paramPath = path.join(zkParamsDir, `bls_midnight_2p${k}`);
      try {
        const bytes = await readFile(paramPath);
        return new Uint8Array(bytes);
      } catch (err) {
        throw new Error(
          `Missing Midnight ZK parameters file at ${paramPath}. ` +
            `Run 'npm run compile:compact' in WSL2 or copy ~/.cache/midnight/zk-params/bls_midnight_2p${k} to ${zkParamsDir}. ` +
            `Cause: ${err instanceof Error ? err.message : String(err)}`
        );
      }
    }
  };
}

export function createProvingProvider(options: ProverOptions = {}): {
  provingProvider: ledger.ProvingProvider;
  managedContractDir: string;
  network: string;
} {
  const managedContractDir =
    options.managedContractDir ?? DEFAULT_MANAGED_CONTRACT_DIR;
  const zkParamsDir = options.zkParamsDir ?? DEFAULT_ZK_PARAMS_DIR;
  const proofServerUrl =
    options.proofServerUrl ?? process.env.MIDNIGHT_PROOF_SERVER_URL;
  const network = options.network ?? process.env.MIDNIGHT_NETWORK ?? "preprod";

  if (proofServerUrl && proofServerUrl.trim().length > 0) {
    const zkConfig = nodeZkConfigProvider<"proveTenderEvaluation">({
      directory: managedContractDir
    });
    const httpProvider = httpClientProvingProvider(proofServerUrl, zkConfig);
    return {
      provingProvider: httpProvider as unknown as ledger.ProvingProvider,
      managedContractDir,
      network
    };
  }

  const kmProvider = createLocalKeyMaterialProvider(
    managedContractDir,
    zkParamsDir
  );
  const wasmProvider = zkir.provingProvider(kmProvider);

  return {
    provingProvider: wasmProvider as unknown as ledger.ProvingProvider,
    managedContractDir,
    network
  };
}

export async function generateTenderProof(
  input: TenderEvaluationInput,
  options: ProverOptions = {}
): Promise<MidnightProofArtifact> {
  const { selection, winnerIndex, sortedBids } =
    validateTenderEvaluationInput(input);

  const externalFrozenBidSet = deriveExternalFrozenBidSet(
    input.tenderId,
    sortedBids,
    input.frozenSalt
  );

  if (
    input.externalFrozenBidSet !== undefined &&
    input.externalFrozenBidSet !== externalFrozenBidSet
  ) {
    throw new Error(
      "Provided externalFrozenBidSet does not match committed bids"
    );
  }

  const bidSlots: BidSlot[] = buildFixedBidSlots(sortedBids);
  const zkFrozenBytes = computeZkFrozenBidSet({
    tenderId: input.tenderId,
    ruleVersion: input.ruleVersion,
    ruleCommitment: input.ruleCommitment,
    externalFrozenBidSet,
    bidCount: sortedBids.length,
    slots: bidSlots,
    frozenSalt: input.frozenSalt
  });
  const zkFrozenBidSet = bytes32ToHex(zkFrozenBytes);

  const hasWinner = selection.status === "WINNER_SELECTED";
  const winnerBidId =
    selection.status === "WINNER_SELECTED" ? selection.winner.bidId : null;
  const winnerBidIdBytes =
    winnerBidId !== null ? uuidToBytes16(winnerBidId) : zeroBytes16();

  const privateState: FairTenderPrivateState = {
  bids: bidSlots,
  frozenSalt: hexToBytes32(input.frozenSalt),
  // Uint<8> cannot represent -1.
  // When there is no winner, use index 0 as an unused placeholder.
  // The circuit uses hasWinner to distinguish this case.
  winnerIndex: BigInt(hasWinner ? winnerIndex : 0)
};

  const contract = new Contract<FairTenderPrivateState>(
    createFairTenderWitnesses()
  );

  const coinPublicKey = ledger.sampleCoinPublicKey();
  const constructorResult = await contract.initialState({
    initialPrivateState: privateState,
    initialZswapLocalState: compactRuntime.emptyZswapLocalState(coinPublicKey)
  });

  const contractAddress = compactRuntime.sampleContractAddress();
  const initialCircuitContext = compactRuntime.createCircuitContext({
    circuitId: DEFAULT_CIRCUIT_ID,
    contractAddress,
    coinPublicKeyOrZswapState: constructorResult.currentZswapLocalState,
    contractState: constructorResult.currentContractState,
    privateState: constructorResult.currentPrivateState
  });

  const circuitResults = await contract.impureCircuits.proveTenderEvaluation(
    initialCircuitContext,
    uuidToBytes16(input.tenderId),
    BigInt(input.ruleVersion),
    hexToBytes32(input.ruleCommitment),
    hexToBytes32(externalFrozenBidSet),
    zkFrozenBytes,
    winnerBidIdBytes,
    hasWinner,
    BigInt(sortedBids.length)
  );

  const callData =
    circuitResults.context.callProofDataTrace[
      circuitResults.context.callProofDataTrace.length - 1
    ];
  if (!callData) {
    throw new Error("Circuit execution produced no callProofDataTrace");
  }

  const { provingProvider, managedContractDir, network } =
    createProvingProvider(options);

  const zkConfig = nodeZkConfigProvider<"proveTenderEvaluation">({
    directory: managedContractDir
  });
  const verifierKey = await zkConfig.getVerifierKey(DEFAULT_CIRCUIT_ID);

  const initialLedgerContractState = ledger.ContractState.deserialize(
    constructorResult.currentContractState.serialize()
  );
  const contractOp = new ledger.ContractOperation();
  contractOp.verifierKey = verifierKey;
  initialLedgerContractState.setOperation(DEFAULT_CIRCUIT_ID, contractOp);

  const queryContext = new ledger.QueryContext(
    initialLedgerContractState.data,
    contractAddress
  );
  const preTranscript = new ledger.PreTranscript(
    queryContext,
    callData.publicTranscript as unknown as ledger.Op<ledger.AlignedValue>[]
  );

  const preCall = new ledger.PrePartitionContractCall(
    contractAddress,
    DEFAULT_CIRCUIT_ID,
    contractOp,
    preTranscript,
    callData.privateTranscriptOutputs as unknown as ledger.AlignedValue[],
    callData.input as unknown as ledger.AlignedValue,
    callData.output as unknown as ledger.AlignedValue,
    compactRuntime.communicationCommitmentRandomness(),
    DEFAULT_CIRCUIT_ID
  );

  const ttl = new Date(Date.now() + 10 * 60 * 1000);
  const unprovenTx = ledger.Transaction.fromParts(network).addCalls(
    { tag: "guaranteedOnly" },
    [preCall],
    ledger.LedgerParameters.initialParameters(),
    ttl
  );

  const provenTx = await unprovenTx.prove(
    provingProvider,
    ledger.CostModel.initialCostModel()
  );

  const provenTransactionBytes = provenTx.serialize();
  const provenTransactionHex = Buffer.from(provenTransactionBytes).toString(
    "hex"
  );
  const proofDigest = sha256Hex(provenTransactionBytes);
  const proofRef = `midnight:v1:${proofDigest}`;

  const publicInputs: FairTenderPublicInputs = {
    tenderId: input.tenderId,
    ruleVersion: input.ruleVersion,
    ruleCommitment: input.ruleCommitment,
    externalFrozenBidSet,
    zkFrozenBidSet,
    winnerBidId,
    hasWinner,
    bidCount: sortedBids.length
  };

  return {
    proofVersion: "midnight-ledger-v9-zkir-v3",
    circuitId: DEFAULT_CIRCUIT_ID,
    circuitVersion: DEFAULT_CIRCUIT_VERSION,
    network,
    proofRef,
    contractAddress,
    initialContractStateHex: Buffer.from(
      initialLedgerContractState.serialize()
    ).toString("hex"),
    provenTransactionHex,
    publicInputs,
    generatedAt: new Date().toISOString()
  };
}
