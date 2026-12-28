/**
 * Zama SDK helpers for Node scripts on BNB Smart Chain testnet.
 * Uses @fhevm/sdk (installed with the Hardhat plugin) and the shared Zama testnet relayer
 * (https://relayer.testnet.zama.org, no API key). The Hardhat plugin's fhevm.helpers only work locally.
 *
 * BSC testnet (97) has no KMSGeneration contract: the FHE public key and CRS are verified against the
 * KMSGeneration contract on Sepolia, so every client gets keyVerification = { chain: sepolia, client }.
 */
import { createPublicClient, http, type PublicClient, type Hex } from 'viem';
import { sepolia as viemSepolia } from 'viem/chains';

const SEPOLIA_RPC_URL = process.env.SEPOLIA_RPC_URL_PUBLIC ?? 'https://ethereum-sepolia-rpc.publicnode.com';

async function loadSdk() {
  const sdk = await import('@fhevm/sdk/viem');
  const chains = await import('@fhevm/sdk/chains');
  if (!sdk.hasFhevmRuntimeConfig()) sdk.setFhevmRuntimeConfig({});
  const keyVerification = {
    chain: chains.sepolia,
    client: createPublicClient({ chain: viemSepolia, transport: http(SEPOLIA_RPC_URL) }),
  };
  return { sdk, bscTestnet: chains.bscTestnet, keyVerification };
}

export async function encryptUint64ForBscTestnet(parameters: {
  publicClient: PublicClient;
  contractAddress: Hex;
  userAddress: Hex;
  value: bigint;
}): Promise<{ handle: Hex; inputProof: Hex }> {
  const { sdk, bscTestnet, keyVerification } = await loadSdk();
  await sdk.initFhevmEncryptRuntime();
  const client = sdk.createFhevmEncryptClient({
    publicClient: parameters.publicClient,
    chain: bscTestnet,
    options: { keyVerification },
  });
  const encrypted = await client.encryptValue({
    value: { type: 'euint64', value: parameters.value },
    contractAddress: parameters.contractAddress,
    userAddress: parameters.userAddress,
  });
  return {
    handle: encrypted.encryptedValue as Hex,
    inputProof: encrypted.inputProof as Hex,
  };
}

async function decryptClient(publicClient: PublicClient) {
  const { sdk, bscTestnet, keyVerification } = await loadSdk();
  await sdk.initFhevmDecryptRuntime();
  return sdk.createFhevmDecryptClient({ publicClient, chain: bscTestnet, options: { keyVerification } });
}

/** User-decrypt handles (each tied to the contract that allowed `userAddress`) with an EIP-712 permit. */
export async function userDecrypt(parameters: {
  publicClient: PublicClient;
  /** viem account or wallet client that can sign typed data. */
  signer: unknown;
  userAddress: Hex;
  pairs: { handle: Hex; contractAddress: Hex }[];
}): Promise<bigint[]> {
  const client = await decryptClient(parameters.publicClient);
  const transportKeyPair = await client.generateTransportKeyPair();
  const signedPermit = await client.signDecryptionPermit({
    contractAddresses: [...new Set(parameters.pairs.map((p) => p.contractAddress))],
    startTimestamp: Math.floor(Date.now() / 1000) - 60,
    durationSeconds: 24 * 60 * 60,
    signerAddress: parameters.userAddress,
    signer: parameters.signer,
    transportKeyPair,
  });
  const clear = await client.decryptValuesFromPairs({
    pairs: parameters.pairs.map((p) => ({ encryptedValue: p.handle, contractAddress: p.contractAddress })),
    transportKeyPair,
    signedPermit,
  });
  return clear.map((v) => {
    const x = v as unknown;
    if (typeof x === "bigint") return x;
    if (x && typeof x === "object" && "value" in x) return BigInt((x as { value: bigint | string | number }).value);
    return BigInt(x as string | number);
  });
}

/** Public-decrypt handles marked publicly decryptable; returns cleartexts plus the KMS proof for checkSignatures. */
export async function publicDecryptWithProof(parameters: { publicClient: PublicClient; handles: Hex[] }) {
  const client = await decryptClient(parameters.publicClient);
  return client.decryptPublicValuesWithSignatures({ encryptedValues: parameters.handles });
}
