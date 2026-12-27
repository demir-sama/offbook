import { getAddress, isAddress, zeroAddress, type Address } from "viem";

/**
 * OffBook contract addresses on BNB Smart Chain Testnet (chain id 97).
 *
 * Resolution order for each address:
 *   1. NEXT_PUBLIC_* env var (set in Vercel or web/.env.local)
 *   2. fallbackDeployments below (paste addresses from contracts/deployments/bscTestnet.json after deploy)
 *
 * cUSDCMock and USDCMock are Zama's live BSC testnet tokens (verified Day 1), so they have real fallbacks.
 * CWBNB, TestnetDemoOracle and OffBookVault are deployed by us; until then they are the zero address and
 * the UI shows a "contracts not deployed yet" state instead of sending calls to 0x0.
 */
export const BSC_TESTNET_CHAIN_ID = 97 as const;

export type DeploymentAddresses = {
  cwbnb: Address;
  oracle: Address;
  vault: Address;
  cUSDCMock: Address;
  usdcMock: Address;
};

/** Paste deployed addresses here after running contracts/scripts/deploy-bsc-testnet.ts. */
export const fallbackDeployments: DeploymentAddresses = {
  cwbnb: zeroAddress,
  oracle: zeroAddress,
  vault: zeroAddress,
  cUSDCMock: "0xbD875FBC6048461f703691793049Da082CeF9e78",
  usdcMock: "0xF468c93b4F9c5Fc72698d0674B7C5c61ceD124DC",
};

function pick(envValue: string | undefined, fallback: Address): Address {
  const v = envValue?.trim();
  if (v && isAddress(v)) return getAddress(v);
  return fallback;
}

// NEXT_PUBLIC_* must be referenced statically so Next.js inlines them at build time.
export const addresses: DeploymentAddresses = {
  cwbnb: pick(process.env.NEXT_PUBLIC_CWBNB_ADDRESS, fallbackDeployments.cwbnb),
  oracle: pick(process.env.NEXT_PUBLIC_ORACLE_ADDRESS, fallbackDeployments.oracle),
  vault: pick(process.env.NEXT_PUBLIC_VAULT_ADDRESS, fallbackDeployments.vault),
  cUSDCMock: pick(process.env.NEXT_PUBLIC_CUSDC_MOCK_ADDRESS, fallbackDeployments.cUSDCMock),
  usdcMock: pick(process.env.NEXT_PUBLIC_USDC_MOCK_ADDRESS, fallbackDeployments.usdcMock),
};

export const isDeployed = (a: Address) => a !== zeroAddress;

/** True once our three contracts have addresses. */
export const contractsDeployed =
  isDeployed(addresses.cwbnb) && isDeployed(addresses.oracle) && isDeployed(addresses.vault);

export const EXPLORER = "https://testnet.bscscan.com";
export const txUrl = (hash: string) => `${EXPLORER}/tx/${hash}`;
export const addressUrl = (address: string) => `${EXPLORER}/address/${address}`;
export const BNB_TESTNET_FAUCET = "https://www.bnbchain.org/en/testnet-faucet";

export const RPC_URL = process.env.NEXT_PUBLIC_BSC_TESTNET_RPC_URL?.trim() || "https://bsc-testnet-rpc.publicnode.com";
