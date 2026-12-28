"use client";

import { useCallback, useState } from "react";
import { useSwitchChain } from "wagmi";
import { BSC_TESTNET_CHAIN_ID } from "./deployments";
import { BSC_TESTNET_ADD_CHAIN_PARAMS } from "./wagmi";

type Eip1193 = { request: (args: { method: string; params?: unknown }) => Promise<unknown> };

function errorCode(err: unknown): number | undefined {
  let cur: unknown = err;
  for (let i = 0; i < 5 && cur && typeof cur === "object"; i++) {
    const c = (cur as { code?: unknown }).code;
    if (typeof c === "number") return c;
    cur = (cur as { cause?: unknown }).cause;
  }
  return undefined;
}

function looksUnrecognized(err: unknown): boolean {
  const code = errorCode(err);
  if (code === 4902) return true;
  const msg = err instanceof Error ? err.message.toLowerCase() : String(err).toLowerCase();
  return msg.includes("4902") || msg.includes("unrecognized chain") || msg.includes("not been added") || msg.includes("chain not added");
}

/**
 * Switch to BSC Testnet (97). If the wallet doesn't know the chain yet (error 4902,
 * common on a fresh MetaMask Mobile install), add it via wallet_addEthereumChain and retry.
 */
export function useSwitchToBscTestnet() {
  const { switchChainAsync, isPending } = useSwitchChain();
  const [adding, setAdding] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const switchToBscTestnet = useCallback(async () => {
    setError(null);
    try {
      await switchChainAsync({ chainId: BSC_TESTNET_CHAIN_ID });
      return true;
    } catch (err) {
      if (!looksUnrecognized(err)) {
        setError(err instanceof Error ? err.message.split("\n")[0] : "Could not switch network");
        return false;
      }
    }
    setAdding(true);
    try {
      const eth = typeof window !== "undefined" ? (window as unknown as { ethereum?: Eip1193 }).ethereum : undefined;
      if (!eth) throw new Error("No wallet provider found");
      await eth.request({ method: "wallet_addEthereumChain", params: [BSC_TESTNET_ADD_CHAIN_PARAMS] });
      try {
        await switchChainAsync({ chainId: BSC_TESTNET_CHAIN_ID });
      } catch {
        // wallet_addEthereumChain usually switches automatically
      }
      return true;
    } catch (err) {
      setError(err instanceof Error ? err.message.split("\n")[0] : "Could not add BNB Smart Chain Testnet");
      return false;
    } finally {
      setAdding(false);
    }
  }, [switchChainAsync]);

  return { switchToBscTestnet, isPending: isPending || adding, error };
}

/**
 * Prompts the connected wallet (e.g. MetaMask Mobile) to update Chain 0x61 (BSC Testnet)
 * to OffBook's multi-upstream failover RPC so it stops hitting throttled default seed nodes.
 */
export function useSwitchToFastBscRpc() {
  const [pending, setPending] = useState(false);
  const [status, setStatus] = useState<"idle" | "done" | "error">("idle");
  const [error, setError] = useState<string | null>(null);

  const switchToFastRpc = useCallback(async () => {
    setPending(true);
    setError(null);
    setStatus("idle");
    try {
      const eth = typeof window !== "undefined" ? (window as unknown as { ethereum?: Eip1193 }).ethereum : undefined;
      if (!eth) throw new Error("No injected wallet provider detected");
      await eth.request({
        method: "wallet_addEthereumChain",
        params: [BSC_TESTNET_ADD_CHAIN_PARAMS],
      });
      setStatus("done");
      return true;
    } catch (err) {
      setStatus("error");
      setError(err instanceof Error ? err.message.split("\n")[0] : "Could not update wallet RPC");
      return false;
    } finally {
      setPending(false);
    }
  }, []);

  return { switchToFastRpc, pending, status, error };
}
