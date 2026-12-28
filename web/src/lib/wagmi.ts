import { createConfig, fallback, http } from "wagmi";
import { bscTestnet } from "wagmi/chains";
import { injected } from "wagmi/connectors";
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

export const wagmiConfig = createConfig({
  chains: [bscTestnet],
  connectors: [injected({ shimDisconnect: true })],
  transports: { [bscTestnet.id]: readTransport() },
  ssr: true,
});

declare module "wagmi" {
  interface Register {
    config: typeof wagmiConfig;
  }
}
