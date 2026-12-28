import { createConfig, fallback, http } from "wagmi";
import { bscTestnet } from "wagmi/chains";
import { coinbaseWallet, injected, walletConnect } from "wagmi/connectors";
import { RPC_URL } from "./deployments";

/**
 * Browser reads go through the same-origin /api/rpc failover proxy first (8-upstream BSC Testnet failover),
 * then fall back to the direct public RPC.
 * During SSR/prerender there is no origin for a relative URL, so use the direct RPC there.
 */
function readTransport() {
  if (typeof window === "undefined") return http(RPC_URL);
  return fallback([http("/api/rpc", { retryCount: 2, retryDelay: 400 }), http(RPC_URL, { retryCount: 1 })], { rank: false });
}

/**
 * WalletConnect is only enabled when a project id is configured, so the app never
 * initializes a relay connection it cannot authenticate.
 */
const wcProjectId = process.env.NEXT_PUBLIC_WALLETCONNECT_PROJECT_ID?.trim();

export const walletConnectEnabled = Boolean(wcProjectId);

export const wagmiConfig = createConfig({
  chains: [bscTestnet],
  // EIP-6963 discovery surfaces every installed browser wallet (MetaMask, Rabby, OKX, Trust, Binance Web3...)
  multiInjectedProviderDiscovery: true,
  pollingInterval: 30_000,
  connectors: [
    injected({ shimDisconnect: true }),
    coinbaseWallet({ appName: "OffBook", preference: { options: "all" } }),
    ...(wcProjectId
      ? [
          walletConnect({
            projectId: wcProjectId,
            showQrModal: true,
            metadata: {
              name: "OffBook",
              description: "Confidential borrowing on BNB Chain",
              url: "https://offbook-eight.vercel.app",
              icons: ["https://offbook-eight.vercel.app/icon.svg"],
            },
          }),
        ]
      : []),
  ],
  transports: { [bscTestnet.id]: readTransport() },
  ssr: true,
});

declare module "wagmi" {
  interface Register {
    config: typeof wagmiConfig;
  }
}

/**
 * Parameters for wallet_addEthereumChain to add or switch BSC Testnet (97) to OffBook's
 * multi-upstream failover RPC so MetaMask Mobile doesn't hit throttled default seed nodes.
 */
export const BSC_TESTNET_ADD_CHAIN_PARAMS = {
  chainId: "0x61",
  chainName: "BNB Smart Chain Testnet",
  nativeCurrency: { name: "tBNB", symbol: "tBNB", decimals: 18 },
  rpcUrls: ["https://offbook-eight.vercel.app/api/rpc", "https://bsc-testnet-rpc.publicnode.com"],
  blockExplorerUrls: ["https://testnet.bscscan.com"],
} as const;
