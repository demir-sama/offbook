"use client";

import { useCallback, useMemo } from "react";
import { useConnection, usePublicClient, useWalletClient } from "wagmi";
import { useQuery, useQueryClient, keepPreviousData } from "@tanstack/react-query";
import type { Address, Hex, TransactionReceipt } from "viem";
import { offBookVaultAbi } from "./abi/OffBookVault";
import { cwbnbAbi } from "./abi/CWBNB";
import { testnetDemoOracleAbi } from "./abi/TestnetDemoOracle";
import { cUSDCMockAbi, usdcMockAbi } from "./abi/tokens";
import { addresses, contractsDeployed, BSC_TESTNET_CHAIN_ID } from "./deployments";
import { describeError } from "./errors";
import { useTxLog } from "./tx-log";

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

/** Reads all public protocol state + the connected user's operator status. */
export function useProtocolData(target?: Address) {
  const { address } = useConnection();
  const user = target ?? address;
  const enabled = contractsDeployed;

  const client = usePublicClient({ chainId: BSC_TESTNET_CHAIN_ID });

  return useQuery({
    queryKey: ["offbook", "state", user ?? "none", address ?? "none"],
    enabled: enabled && !!client,
    refetchInterval: 10_000,
    placeholderData: keepPreviousData,
    queryFn: async () => {
      if (!client) throw new Error("No RPC client");
      const vault = { address: addresses.vault, abi: offBookVaultAbi } as const;
      const [priceRes, handles, pending, requestId, pendingFlag, checkPrice] = await Promise.all([
        client.readContract({ address: addresses.oracle, abi: testnetDemoOracleAbi, functionName: "getPrice" }),
        user
          ? client.readContract({ ...vault, functionName: "getPositionHandles", args: [user] })
          : Promise.resolve([undefined, undefined] as const),
        user
          ? client.readContract({ ...vault, functionName: "pendingLiquidationCheck", args: [user] })
          : Promise.resolve(false),
        user
          ? client.readContract({ ...vault, functionName: "pendingRequestId", args: [user] })
          : Promise.resolve(0n),
        user
          ? client.readContract({ ...vault, functionName: "pendingLiquidationFlag", args: [user] })
          : Promise.resolve(undefined),
        user
          ? client.readContract({ ...vault, functionName: "pendingCheckPrice", args: [user] })
          : Promise.resolve(0n),
      ]);

      let operatorCwbnb = false;
      let operatorCusdc = false;
      let cwbnbBalanceHandle: Hex | undefined;
      let cusdcBalanceHandle: Hex | undefined;
      let usdcBalance: bigint | undefined;
      let tnbnb: bigint | undefined;
      if (address) {
        const [opA, opB, balA, balB, usdc, native] = await Promise.all([
          client.readContract({ address: addresses.cwbnb, abi: cwbnbAbi, functionName: "isOperator", args: [address, addresses.vault] }),
          client.readContract({ address: addresses.cUSDCMock, abi: cUSDCMockAbi, functionName: "isOperator", args: [address, addresses.vault] }),
          client.readContract({ address: addresses.cwbnb, abi: cwbnbAbi, functionName: "confidentialBalanceOf", args: [address] }),
          client.readContract({ address: addresses.cUSDCMock, abi: cUSDCMockAbi, functionName: "confidentialBalanceOf", args: [address] }),
          client.readContract({ address: addresses.usdcMock, abi: usdcMockAbi, functionName: "balanceOf", args: [address] }),
          client.getBalance({ address }),
        ]);
        operatorCwbnb = opA;
        operatorCusdc = opB;
        cwbnbBalanceHandle = balA;
        cusdcBalanceHandle = balB;
        usdcBalance = usdc;
        tnbnb = native;
      }

      return {
        price: priceRes[0],
        priceDecimals: priceRes[1],
        collateralHandle: handles[0] as Hex | undefined,
        debtHandle: handles[1] as Hex | undefined,
        pending,
        requestId,
        pendingFlag: pendingFlag as Hex | undefined,
        checkPrice,
        operatorCwbnb,
        operatorCusdc,
        cwbnbBalanceHandle,
        cusdcBalanceHandle,
        usdcBalance,
        tnbnb,
      };
    },
  });
}

export function useRefreshProtocol() {
  const qc = useQueryClient();
  return useCallback(() => qc.invalidateQueries({ queryKey: ["offbook"] }), [qc]);
}

export type WriteRequest = {
  address: Address;
  abi: readonly unknown[];
  functionName: string;
  args?: readonly unknown[];
  label: string;
};

/** Sends a contract tx with simulation first, logs it, waits for the receipt. */
export function useContractWriter() {
  const client = usePublicClient({ chainId: BSC_TESTNET_CHAIN_ID });
  const { data: walletClient } = useWalletClient();
  const { address } = useConnection();
  const log = useTxLog();
  const refresh = useRefreshProtocol();

  const write = useCallback(
    async (req: WriteRequest, onStep?: (s: StepId) => void): Promise<{ hash: Hex; receipt: TransactionReceipt }> => {
      if (!client) throw new Error("RPC client unavailable");
      if (!walletClient || !address) throw new Error("Connect your wallet first");
      // Simulate to surface revert reasons before the wallet prompt.
      await client.simulateContract({
        address: req.address,
        abi: req.abi as never,
        functionName: req.functionName as never,
        args: req.args as never,
        account: address,
      });
      onStep?.("wallet");
      const hash = await walletClient.writeContract({
        address: req.address,
        abi: req.abi as never,
        functionName: req.functionName as never,
        args: req.args as never,
        chain: walletClient.chain,
        account: address,
      });
      log.add({ hash, label: req.label, from: address });
      onStep?.("confirm");
      const receipt = await client.waitForTransactionReceipt({ hash });
      log.update(hash, receipt.status === "success" ? "confirmed" : "reverted");
      await refresh();
      if (receipt.status !== "success") throw new Error(`${req.label} reverted onchain (${hash})`);
      return { hash, receipt };
    },
    [client, walletClient, address, log, refresh],
  );

  return useMemo(() => ({ write, errorText: describeError }), [write]);
}

export type VaultActivity = { hash: Hex; label: string; block: bigint; borrower?: string };

const vaultEventsAbi = offBookVaultAbi;

/** Recent OffBookVault events from BSC Testnet (last ~20k blocks), newest first. */
export function useVaultActivity() {
  const client = usePublicClient({ chainId: BSC_TESTNET_CHAIN_ID });
  return useQuery({
    queryKey: ["offbook", "activity"],
    enabled: contractsDeployed && !!client,
    refetchInterval: 15_000,
    queryFn: async (): Promise<VaultActivity[]> => {
      if (!client) return [];
      const latest = await client.getBlockNumber();
      const fromBlock = latest > 20_000n ? latest - 20_000n : 0n;
      const logs = await client.getContractEvents({
        address: addresses.vault,
        abi: vaultEventsAbi,
        fromBlock,
        toBlock: latest,
      });
      const labels: Record<string, string> = {
        CollateralDeposited: "Deposit",
        Borrowed: "Borrow",
        Repaid: "Repay",
        CollateralWithdrawn: "Withdraw",
        LiquidityFunded: "Liquidity funded",
        LiquidationCheckRequested: "Blind liquidation check",
        LiquidationCheckHealthy: "Check settled: healthy",
        VaultLiquidated: "Vault liquidated",
      };
      return logs
        .filter((l) => l.eventName && labels[l.eventName])
        .map((l) => ({
          hash: l.transactionHash as Hex,
          label: labels[l.eventName as string],
          block: l.blockNumber ?? 0n,
          borrower: (l.args as { borrower?: string } | undefined)?.borrower,
        }))
        .sort((a, b) => (a.block === b.block ? 0 : a.block > b.block ? -1 : 1))
        .slice(0, 12);
    },
  });
}
