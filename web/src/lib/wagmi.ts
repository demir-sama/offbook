import { createConfig, fallback, http } from "wagmi";
import { bscTestnet } from "wagmi/chains";
import { coinbaseWallet, injected, walletConnect } from "wagmi/connectors";
import { RPC_URL } from "./deployments";

/**
 * Browser reads go through the same-origin /api/rpc failover proxy first (multi-RPC failover
 * across BSC testnet nodes), then fall back to the direct public RPC.
 * During SSR/prerender there is no origin for a relative URL, so use the direct RPC there.
 */
function readTransport() {
  if (typeof window === "undefined") return http(RPC_URL);
  return fallback([http("/api/rpc", { retryCount: 1 }), http(RPC_URL)], { rank: false });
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

/** Parameters for wallet_addEthereumChain when BSC Testnet (97) is not yet added to the wallet. */
export const BSC_TESTNET_ADD_CHAIN_PARAMS = {
  chainId: "0x61",
  chainName: "BNB Smart Chain Testnet",
  nativeCurrency: { name: "tBNB", symbol: "tBNB", decimals: 18 },
  rpcUrls: ["https://bsc-testnet-rpc.publicnode.com"],
  blockExplorerUrls: ["https://testnet.bscscan.com"],
} as const;
