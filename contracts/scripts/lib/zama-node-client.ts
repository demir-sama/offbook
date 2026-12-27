/**
 * Encrypt a uint64 input for a contract on BNB Smart Chain testnet from a Node script.
 * Uses @fhevm/sdk (already installed with the Hardhat plugin) and the shared Zama testnet relayer.
 * The Hardhat plugin's fhevm.helpers only work on local development networks.
 */
import type { PublicClient, Hex } from 'viem';

export async function encryptUint64ForBscTestnet(parameters: {
  publicClient: PublicClient;
  contractAddress: Hex;
  userAddress: Hex;
  value: bigint;
}): Promise<{ handle: Hex; inputProof: Hex }> {
  const { createFhevmEncryptClient, initFhevmEncryptRuntime } = await import('@fhevm/sdk/viem');
  const { bscTestnet } = await import('@fhevm/sdk/chains');

  await initFhevmEncryptRuntime();
  const client = createFhevmEncryptClient({
    publicClient: parameters.publicClient,
    chain: bscTestnet,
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
