"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useConnection, usePublicClient, useWalletClient } from "wagmi";
import { useQuery, useQueryClient, keepPreviousData } from "@tanstack/react-query";
import { BaseError, ContractFunctionExecutionError, ContractFunctionRevertedError, type Address, type Hex, type TransactionReceipt } from "viem";
import { offBookVaultAbi } from "./abi/OffBookVault";
import { cwbnbAbi } from "./abi/CWBNB";
import { testnetDemoOracleAbi } from "./abi/TestnetDemoOracle";
import { cUSDCMockAbi, usdcMockAbi } from "./abi/tokens";
import { addresses, contractsDeployed, BSC_TESTNET_CHAIN_ID } from "./deployments";
import { describeError, errorChainText, isRpcRateLimitError, isUserRejection } from "./errors";
import { useTxLog } from "./tx-log";
import { playTxError, playTxSuccess } from "./sound";

export type StepId = "encrypt" | "wallet" | "confirm";
export type StepState = "idle" | "active" | "done" | "error";

export function useWalletState() {
  const conn = useConnection();
  const wrongChain = conn.isConnected && conn.chainId !== BSC_TESTNET_CHAIN_ID;
  return {
    address: conn.address,
    chainId: conn.chainId,
    isConnected: conn.isConnected,
    wrongChain,
    ready: conn.isConnected && !wrongChain && contractsDeployed,
  };
}

type MulticallOutcome = { status: "success"; result: unknown } | { status: "failure"; error: Error };

function unwrap<T>(r: MulticallOutcome | undefined, label: string): T {
  if (!r || r.status !== "success") {
    throw new Error(`Could not read ${label} from BSC Testnet${r && r.status === "failure" ? `: ${r.error.message}` : ""}`);
  }
  return r.result as T;
}

/** Reads all public protocol state + the connected user's operator status. */
export function useProtocolData(target?: Address) {
  const { address } = useConnection();
  const user = target ?? address;
  const enabled = contractsDeployed;

  const client = usePublicClient({ chainId: BSC_TESTNET_CHAIN_ID });

  return useQuery({
    queryKey: ["offbook", "state", user ?? "none", address ?? "none"],
    enabled: enabled && !!client,
    // One multicall (+ one getBalance when connected) every 30s; never hammer RPC on focus.
    staleTime: 20_000,
    refetchInterval: 30_000,
    refetchOnWindowFocus: false,
    retry: 1,
    placeholderData: keepPreviousData,
    queryFn: async () => {
      if (!client) throw new Error("No RPC client");
      const vault = { address: addresses.vault, abi: offBookVaultAbi } as const;

      // Batch every contract read into a single Multicall3 eth_call (BSC Testnet 97: 0xcA11...CA11).
      const calls: { key: string; call: Record<string, unknown> }[] = [
        { key: "price", call: { address: addresses.oracle, abi: testnetDemoOracleAbi, functionName: "getPrice" } },
      ];
      if (user) {
        calls.push(
          { key: "handles", call: { ...vault, functionName: "getPositionHandles", args: [user] } },
          { key: "pending", call: { ...vault, functionName: "pendingLiquidationCheck", args: [user] } },
          { key: "requestId", call: { ...vault, functionName: "pendingRequestId", args: [user] } },
          { key: "pendingFlag", call: { ...vault, functionName: "pendingLiquidationFlag", args: [user] } },
          { key: "checkPrice", call: { ...vault, functionName: "pendingCheckPrice", args: [user] } },
        );
      }
      if (address) {
        calls.push(
          { key: "opA", call: { address: addresses.cwbnb, abi: cwbnbAbi, functionName: "isOperator", args: [address, addresses.vault] } },
          { key: "opB", call: { address: addresses.cUSDCMock, abi: cUSDCMockAbi, functionName: "isOperator", args: [address, addresses.vault] } },
          { key: "balA", call: { address: addresses.cwbnb, abi: cwbnbAbi, functionName: "confidentialBalanceOf", args: [address] } },
          { key: "balB", call: { address: addresses.cUSDCMock, abi: cUSDCMockAbi, functionName: "confidentialBalanceOf", args: [address] } },
          { key: "usdc", call: { address: addresses.usdcMock, abi: usdcMockAbi, functionName: "balanceOf", args: [address] } },
        );
      }

      const [results, native] = await Promise.all([
        client.multicall({ contracts: calls.map((c) => c.call) as never, allowFailure: true }) as Promise<MulticallOutcome[]>,
        address ? client.getBalance({ address }) : Promise.resolve(undefined),
      ]);
      const byKey = new Map<string, MulticallOutcome>();
      calls.forEach((c, i) => byKey.set(c.key, results[i]));

      const priceRes = unwrap<readonly [bigint, number]>(byKey.get("price"), "oracle price");
      const handles = user
        ? unwrap<readonly [Hex, Hex]>(byKey.get("handles"), "position handles")
        : ([undefined, undefined] as const);

      return {
        price: priceRes[0],
        priceDecimals: priceRes[1],
        collateralHandle: handles[0] as Hex | undefined,
        debtHandle: handles[1] as Hex | undefined,
        pending: user ? unwrap<boolean>(byKey.get("pending"), "pending liquidation check") : false,
        requestId: user ? unwrap<bigint>(byKey.get("requestId"), "pending request id") : 0n,
        pendingFlag: user ? unwrap<Hex>(byKey.get("pendingFlag"), "pending liquidation flag") : undefined,
        checkPrice: user ? unwrap<bigint>(byKey.get("checkPrice"), "pending check price") : 0n,
        operatorCwbnb: address ? unwrap<boolean>(byKey.get("opA"), "cWBNB operator") : false,
        operatorCusdc: address ? unwrap<boolean>(byKey.get("opB"), "cUSDCMock operator") : false,
        cwbnbBalanceHandle: address ? unwrap<Hex>(byKey.get("balA"), "cWBNB balance handle") : undefined,
        cusdcBalanceHandle: address ? unwrap<Hex>(byKey.get("balB"), "cUSDCMock balance handle") : undefined,
        usdcBalance: address ? unwrap<bigint>(byKey.get("usdc"), "USDCMock balance") : undefined,
        tnbnb: native,
      };
    },
  });
}

export function useRefreshProtocol() {
  const qc = useQueryClient();
  return useCallback(() => qc.invalidateQueries({ queryKey: ["offbook"] }), [qc]);
}

/** Light (non-FHE) calls observed at ~30k-60k gas on BSC Testnet. */
const LIGHT_GAS_FUNCTIONS = new Set(["setOperator", "mint", "approve", "setPrice", "dropPriceBps", "resetPrice"]);
/** Tracks the next expected nonce per wallet address so rapid sequential txs never reuse a stale nonce across RPC nodes. */
const nextNonceByAddress = new Map<string, number>();
const LIGHT_FALLBACK_GAS = 250_000n;
/**
 * FHE calls (faucetMint/deposit/borrow/repay/withdraw/wrap/checkLiquidation/settleLiquidation).
 * Live smoke tests used up to ~923k gas (withdraw), so the fallback sits comfortably above that;
 * unused gas is refunded.
 */
const FHE_FALLBACK_GAS = 1_500_000n;
const MIN_BSC_TESTNET_GAS_PRICE = 1_000_000_000n; // 1 gwei
const FALLBACK_BSC_TESTNET_GAS_PRICE = 3_000_000_000n; // 3 gwei

function fallbackGasLimit(functionName: string): bigint {
  return LIGHT_GAS_FUNCTIONS.has(functionName) ? LIGHT_FALLBACK_GAS : FHE_FALLBACK_GAS;
}

/** True for RPC rate limits / transient transport failures (not contract reverts). */
export function isTransientRpcError(err: unknown): boolean {
  if (isRpcRateLimitError(err)) return true;
  if (isContractRevert(err)) return false;
  const text = errorChainText(err).toLowerCase();
  return /timed? ?out|timeout|unavailable|http request failed|fetch failed|network error|socket hang up|econnreset|502|503|504/.test(
    text,
  );
}

function isContractRevert(err: unknown): boolean {
  if (isRpcRateLimitError(err)) return false;
  if (err instanceof BaseError) {
    return Boolean(
      err.walk(
        (e) =>
          e instanceof ContractFunctionRevertedError ||
          e instanceof ContractFunctionExecutionError ||
          (e as { name?: string }).name === "ExecutionRevertedError" ||
          (e as { name?: string }).name === "RawContractError",
      ),
    );
  }
  return /execution reverted/i.test(errorChainText(err));
}

function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export type WriteRequest = {
  address: Address;
  abi: readonly unknown[];
  functionName: string;
  args?: readonly unknown[];
  label: string;
};

/**
 * Sends a contract tx with pre-fetched { gas, gasPrice, nonce } from our failover /api/rpc
 * so MetaMask Mobile skips redundant pre-flight RPC bursts, retries once on wallet rate-limit
 * errors, and waits for confirmation strictly on our failover publicClient.
 */
export function useContractWriter() {
  const client = usePublicClient({ chainId: BSC_TESTNET_CHAIN_ID });
  const { data: walletClient } = useWalletClient();
  const { address } = useConnection();
  const log = useTxLog();
  const refresh = useRefreshProtocol();

  const writeInner = useCallback(
    async (req: WriteRequest, onStep?: (s: StepId) => void): Promise<{ hash: Hex; receipt: TransactionReceipt }> => {
      if (!client) throw new Error("RPC client unavailable");
      if (!walletClient || !address) throw new Error("Connect your wallet first");
      if (walletClient.chain?.id !== BSC_TESTNET_CHAIN_ID) {
        throw new Error("Switch your wallet to BNB Smart Chain Testnet (Chain 97) first");
      }
      if (walletClient.account?.address.toLowerCase() !== address.toLowerCase()) {
        throw new Error("Wallet account changed during request. Please try again.");
      }
      const call = {
        address: req.address,
        abi: req.abi as never,
        functionName: req.functionName as never,
        args: req.args as never,
        account: address,
      };

      // Pre-fetch gas, gasPrice, and nonce in parallel through our failover /api/rpc.
      // Passing all three explicitly prevents MetaMask Mobile from firing 3-4 pre-flight
      // calls against its own throttled BSC Testnet seed RPC.
      const [gasRes, gasPriceRes, nonceRes] = await Promise.allSettled([
        client.estimateContractGas(call),
        client.getGasPrice(),
        client.getTransactionCount({ address, blockTag: "pending" }),
      ]);

      let gas: bigint;
      if (gasRes.status === "fulfilled") {
        gas = (gasRes.value * 125n) / 100n;
      } else {
        if (!isTransientRpcError(gasRes.reason) && isContractRevert(gasRes.reason)) {
          // Run simulateContract only to extract the clean custom error revert reason
          try {
            await client.simulateContract(call);
          } catch (simErr) {
            if (!isTransientRpcError(simErr)) throw simErr;
          }
          throw gasRes.reason;
        }
        gas = fallbackGasLimit(req.functionName);
        console.warn(`[offbook] estimateContractGas for ${req.functionName} fell back to ${gas}`, gasRes.reason);
      }

      let gasPrice = FALLBACK_BSC_TESTNET_GAS_PRICE;
      if (gasPriceRes.status === "fulfilled" && gasPriceRes.value > 0n) {
        const bumped = (gasPriceRes.value * 110n) / 100n;
        gasPrice = bumped > MIN_BSC_TESTNET_GAS_PRICE ? bumped : MIN_BSC_TESTNET_GAS_PRICE;
      }

      const addrKey = address.toLowerCase();
      const trackedNonce = nextNonceByAddress.get(addrKey);
      const nonce =
        nonceRes.status === "fulfilled"
          ? trackedNonce !== undefined
            ? Math.max(nonceRes.value, trackedNonce)
            : nonceRes.value
          : trackedNonce;

      onStep?.("wallet");
      const sendTxWithRetry = async (): Promise<Hex> => {
        const txParams = {
          address: req.address,
          abi: req.abi as never,
          functionName: req.functionName as never,
          args: req.args as never,
          chain: walletClient.chain,
          account: address,
          gas,
          gasPrice,
          ...(nonce !== undefined ? { nonce } : {}),
        };
        try {
          return await walletClient.writeContract(txParams);
        } catch (err) {
          // Auto-retry once after 1.5s only when an explicit nonce is pinned (preventing duplicate txs)
          // and the error is a transient wallet RPC rate limit (never retry user rejection or already-known/nonce errors).
          const errText = errorChainText(err).toLowerCase();
          const alreadySubmitted = /already known|nonce too low|replacement transaction underpriced|nonce has already been used/.test(errText);
          if (alreadySubmitted) {
            nextNonceByAddress.delete(addrKey);
          }
          if (nonce !== undefined && !alreadySubmitted && !isUserRejection(err) && isRpcRateLimitError(err)) {
            console.warn(`[offbook] wallet RPC rate-limited on ${req.functionName}; retrying once after 1.5s`, err);
            await sleep(1_500);
            return await walletClient.writeContract(txParams);
          }
          throw err;
        }
      };

      const hash = await sendTxWithRetry();
      if (nonce !== undefined) nextNonceByAddress.set(addrKey, nonce + 1);
      log.add({ hash, label: req.label, from: address });
      onStep?.("confirm");
      let receipt: TransactionReceipt;
      try {
        receipt = await client.waitForTransactionReceipt({
          hash,
          pollingInterval: 3_000,
          retryCount: 6,
        });
      } catch (waitErr) {
        nextNonceByAddress.delete(addrKey);
        throw waitErr;
      }
      log.update(hash, receipt.status === "success" ? "confirmed" : "reverted");
      await refresh();
      if (receipt.status !== "success") throw new Error(`${req.label} reverted onchain (${hash})`);
      return { hash, receipt };
    },
    [client, walletClient, address, log, refresh],
  );

  // Signature outcome sounds: chime once the receipt is confirmed, muted tone on revert / rejection / failure.
  const write = useCallback(
    async (req: WriteRequest, onStep?: (s: StepId) => void): Promise<{ hash: Hex; receipt: TransactionReceipt }> => {
      try {
        const result = await writeInner(req, onStep);
        playTxSuccess();
        return result;
      } catch (e) {
        playTxError();
        throw e;
      }
    },
    [writeInner],
  );

  return useMemo(() => ({ write, errorText: describeError }), [write]);
}

export type VaultActivity = { hash: Hex; label: string; block: bigint; borrower?: string };

type StreamEventPayload = { event: string; label: string; txHash: Hex; blockNumber: string; borrower: string | null };

function mapActivity(events: StreamEventPayload[]): VaultActivity[] {
  return events.map((e) => ({
    hash: e.txHash,
    label: e.label,
    block: BigInt(e.blockNumber),
    borrower: e.borrower ?? undefined,
  }));
}

export type StreamStatus = "connecting" | "live" | "polling";

/**
 * Recent OffBookVault public events. Subscribes to the /api/stream Server-Sent Events feed
 * and falls back to /api/activity polling whenever the stream is unavailable.
 */
export function useVaultActivity() {
  const qc = useQueryClient();
  const [streamStatus, setStreamStatus] = useState<StreamStatus>("connecting");

  useEffect(() => {
    if (!contractsDeployed || typeof window === "undefined" || typeof EventSource === "undefined") {
      return;
    }
    let es: EventSource | null = null;
    let closed = false;
    let retry: ReturnType<typeof setTimeout> | null = null;

    const apply = (events: StreamEventPayload[] | undefined) => {
      if (Array.isArray(events)) qc.setQueryData(["offbook", "activity"], mapActivity(events));
    };

    const open = () => {
      if (closed) return;
      es = new EventSource("/api/stream");
      es.addEventListener("snapshot", (ev) => {
        try {
          apply((JSON.parse((ev as MessageEvent).data) as { events?: StreamEventPayload[] }).events);
          setStreamStatus("live");
        } catch {
          // ignore malformed frame
        }
      });
      es.addEventListener("activity", (ev) => {
        try {
          apply((JSON.parse((ev as MessageEvent).data) as { events?: StreamEventPayload[] }).events);
          setStreamStatus("live");
        } catch {
          // ignore
        }
      });
      es.addEventListener("oracle", () => {
        void qc.invalidateQueries({ queryKey: ["offbook", "state"] });
      });
      es.onerror = () => {
        // EventSource auto-reconnects; meanwhile polling keeps the feed fresh.
        setStreamStatus("polling");
        if (es && es.readyState === EventSource.CLOSED) {
          es.close();
          retry = setTimeout(open, 5000);
        }
      };
    };
    open();

    return () => {
      closed = true;
      if (retry) clearTimeout(retry);
      es?.close();
    };
  }, [qc]);

  const query = useQuery({
    queryKey: ["offbook", "activity"],
    enabled: contractsDeployed,
    // Poll only as a fallback while the live stream is not connected.
    refetchInterval: streamStatus === "live" ? false : 20_000,
    refetchOnWindowFocus: false,
    queryFn: async (): Promise<VaultActivity[]> => {
      const res = await fetch("/api/activity", { cache: "no-store" });
      if (!res.ok) throw new Error("Activity feed unavailable (HTTP " + res.status + ")");
      const body = (await res.json()) as { events: StreamEventPayload[] };
      return mapActivity(body.events);
    },
  });

  return { ...query, streamStatus, isLive: streamStatus === "live" };
}
