import { getAddress, isAddress, zeroAddress, type Address } from "viem";

/**
 * OffBook contract addresses on BNB Smart Chain Testnet (chain id 97).
 *
 * Resolution order for each address:
 *   1. NEXT_PUBLIC_* env var (set in Vercel or web/.env.local)
 *   2. fallbackDeployments below (from contracts/deployments/bscTestnet.json)
 *
 * Live deployment (Dec 28, 2026): see contracts/deployments/bscTestnet.json and bscTestnet.smoke.json.
 */
export const BSC_TESTNET_CHAIN_ID = 97 as const;

export type DeploymentAddresses = {
  cwbnb: Address;
  oracle: Address;
  vault: Address;
  cUSDCMock: Address;
  usdcMock: Address;
};

/** Live BSC Testnet (97) deployment. */
export const fallbackDeployments: DeploymentAddresses = {
  cwbnb: "0x65a3C90B68255BF1027830B0b0d492381751b688",
  oracle: "0xc92bd02c2DB249B701ABB842f6E797263EDB587c",
  vault: "0x9C535B153a64d3F815F67b6C04a6BC5fa112cEB5",
  cUSDCMock: "0xbD875FBC6048461f703691793049Da082CeF9e78",
  usdcMock: "0xF468c93b4F9c5Fc72698d0674B7C5c61ceD124DC",
};

/** Block in which OffBookVault was deployed (tx 0xfc7bb1fc…cffdf). Activity scans start here. */
export const VAULT_DEPLOY_BLOCK = 151_139_333n;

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
  cUSDCMock: pick(
    process.env.NEXT_PUBLIC_CUSDC_MOCK_ADDRESS ?? process.env.NEXT_PUBLIC_CUSDC_ADDRESS,
    fallbackDeployments.cUSDCMock,
  ),
  usdcMock: pick(
    process.env.NEXT_PUBLIC_USDC_MOCK_ADDRESS ?? process.env.NEXT_PUBLIC_USDC_ADDRESS,
    fallbackDeployments.usdcMock,
  ),
};

export const isDeployed = (a: Address) => a !== zeroAddress;

/** True once our three contracts have addresses. */
export const contractsDeployed =
  isDeployed(addresses.cwbnb) && isDeployed(addresses.oracle) && isDeployed(addresses.vault);

export const EXPLORER = "https://testnet.bscscan.com";
export const txUrl = (hash: string) => `${EXPLORER}/tx/${hash}`;
export const addressUrl = (address: string) => `${EXPLORER}/address/${address}`;
export const BNB_TESTNET_FAUCET = "https://www.bnbchain.org/en/testnet-faucet";

/** Direct public RPC used as fallback when the /api/rpc failover proxy is unavailable. */
export const RPC_URL = process.env.NEXT_PUBLIC_BSC_TESTNET_RPC_URL?.trim() || "https://bsc-testnet-rpc.publicnode.com";

/**
 * Server-side RPC pool for failover (ranked by live latency & burst reliability on Chain 97).
 * Every default endpoint is verified for eth_chainId (0x61), eth_call, batch arrays, and 10/10 burst tests.
 */
export const SERVER_RPC_URLS = Array.from(
  new Set(
    [
      process.env.BSC_TESTNET_RPC_URL?.trim(),
      "https://bsc-testnet-rpc.publicnode.com",
      "https://data-seed-prebsc-2-s2.bnbchain.org:8545",
      "https://data-seed-prebsc-1-s1.bnbchain.org:8545",
      "https://data-seed-prebsc-2-s1.bnbchain.org:8545",
      "https://data-seed-prebsc-1-s2.bnbchain.org:8545",
      "https://bsc-testnet.drpc.org",
      "https://97.rpc.thirdweb.com",
      "https://bsc-testnet.bnbchain.org",
    ].filter((u): u is string => !!u),
  ),
);
