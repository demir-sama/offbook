"use client";

import { useState } from "react";
import { formatEther, maxUint256 } from "viem";
import { Droplets, ExternalLink } from "lucide-react";
import { useConnection, usePublicClient } from "wagmi";
import { useProtocolData, useContractWriter, useWalletState } from "@/lib/use-offbook";
import { addresses, BNB_TESTNET_FAUCET, BSC_TESTNET_CHAIN_ID, contractsDeployed } from "@/lib/deployments";
import { cwbnbAbi } from "@/lib/abi/CWBNB";
import { cUSDCMockAbi, usdcMockAbi } from "@/lib/abi/tokens";
import { FAUCET_MINT_AMOUNT, OPERATOR_DURATION_SECONDS } from "@/lib/constants";
import { describeError } from "@/lib/errors";
import { playTxError } from "@/lib/sound";
import { Badge, Button, Notice, Panel, TxLink } from "./ui";
import { FastRpcAction } from "./FastRpcButton";

type Busy = null | "mint" | "operator" | "shield";

export function FaucetBar() {
  const { address } = useConnection();
  const { isConnected, wrongChain } = useWalletState();
  const data = useProtocolData();
  const { write } = useContractWriter();
  const client = usePublicClient({ chainId: BSC_TESTNET_CHAIN_ID });
  const [busy, setBusy] = useState<Busy>(null);
  const [msg, setMsg] = useState<{ tone: "emerald" | "crimson"; text: string; hash?: string } | null>(null);

  const d = data.data;
  const zeroGas = d?.tnbnb !== undefined && d.tnbnb === 0n;
  const disabled = !isConnected || wrongChain || !contractsDeployed || busy !== null;

  async function run(kind: Busy, fn: () => Promise<void>) {
    setBusy(kind);
    setMsg(null);
    try {
      await fn();
    } catch (e) {
      // Covers failures before the wallet tx (e.g. encryption / signature); deduped if the writer already played it.
      playTxError();
      setMsg({ tone: "crimson", text: describeError(e) });
    } finally {
      setBusy(null);
    }
  }

  const mint = () =>
    run("mint", async () => {
      const { hash } = await write({
        address: addresses.cwbnb,
        abi: cwbnbAbi,
        functionName: "faucetMint",
        args: [address!, FAUCET_MINT_AMOUNT],
        label: "Mint 10 cWBNB",
      });
      setMsg({ tone: "emerald", text: "Minted 10 test cWBNB (encrypted balance).", hash });
    });

  const approveOperators = () =>
    run("operator", async () => {
      const until = BigInt(Math.floor(Date.now() / 1000) + OPERATOR_DURATION_SECONDS);
      let last = "";
      if (!d?.operatorCwbnb) {
        const r = await write({ address: addresses.cwbnb, abi: cwbnbAbi, functionName: "setOperator", args: [addresses.vault, until], label: "Approve vault operator (cWBNB)" });
        last = r.hash;
      }
      if (!d?.operatorCusdc) {
        const r = await write({ address: addresses.cUSDCMock, abi: cUSDCMockAbi, functionName: "setOperator", args: [addresses.vault, until], label: "Approve vault operator (cUSDCMock)" });
        last = r.hash;
      }
      setMsg({ tone: "emerald", text: "Vault approved as operator on cWBNB and cUSDCMock for 30 days.", hash: last || undefined });
    });

  // Test helper: mint 1,000 USDCMock, approve wrapper, wrap into cUSDCMock (needed to repay from a fresh wallet).
  const shield = () =>
    run("shield", async () => {
      if (!client || !address) throw new Error("Connect your wallet first");
      const amount = 1_000_000_000n; // 1,000 USDCMock
      await write({ address: addresses.usdcMock, abi: usdcMockAbi, functionName: "mint", args: [address, amount], label: "Mint 1,000 USDCMock" });
      const allowance = await client.readContract({ address: addresses.usdcMock, abi: usdcMockAbi, functionName: "allowance", args: [address, addresses.cUSDCMock] });
      if (allowance < amount) {
        await write({ address: addresses.usdcMock, abi: usdcMockAbi, functionName: "approve", args: [addresses.cUSDCMock, maxUint256], label: "Approve USDCMock → cUSDCMock wrapper" });
      }
      const { hash } = await write({ address: addresses.cUSDCMock, abi: cUSDCMockAbi, functionName: "wrap", args: [address, amount], label: "Shield 1,000 USDCMock → cUSDCMock" });
      setMsg({ tone: "emerald", text: "Shielded 1,000 USDCMock into cUSDCMock.", hash });
    });

  const bothOperators = !!d?.operatorCwbnb && !!d?.operatorCusdc;

  return (
    <Panel
      eyebrow="Onboarding"
      title="Testnet faucet & approvals"
      subtitle="Mint free test tokens and grant the vault operator permission in one click."
      right={<Badge tone="amber">Testnet only</Badge>}
    >
      <div className="grid gap-3 lg:grid-cols-[1fr_auto] lg:items-center">
        <div className="grid grid-cols-1 gap-2 text-xs text-muted min-[400px]:grid-cols-2 sm:flex sm:flex-wrap sm:items-center sm:gap-x-5 sm:gap-y-2">
          <a href={BNB_TESTNET_FAUCET} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-sky hover:underline min-[400px]:col-span-2 sm:col-span-1">
            <Droplets className="h-3.5 w-3.5" /> Get tBNB gas (BNB Chain faucet) <ExternalLink className="h-3 w-3" />
          </a>
          <span>
            tBNB balance:{" "}
            <span className="num text-fg">{d?.tnbnb !== undefined ? Number(formatEther(d.tnbnb)).toFixed(4) : "—"}</span>
          </span>
          <span className="flex items-center gap-1.5">
            cWBNB operator:{" "}
            {!isConnected || !d ? <Badge>n/a</Badge> : d.operatorCwbnb ? <Badge tone="emerald">active</Badge> : <Badge tone="amber">not set / expired</Badge>}
          </span>
          <span className="flex items-center gap-1.5">
            cUSDCMock operator:{" "}
            {!isConnected || !d ? <Badge>n/a</Badge> : d.operatorCusdc ? <Badge tone="emerald">active</Badge> : <Badge tone="amber">not set / expired</Badge>}
          </span>
        </div>
        <div className="grid grid-cols-1 gap-2 min-[400px]:grid-cols-2 sm:flex sm:flex-wrap [&>*]:w-full sm:[&>*]:w-auto">
          <Button variant="primary" disabled={disabled} loading={busy === "mint"} onClick={mint}>Mint 10 cWBNB</Button>
          <Button disabled={disabled || bothOperators} loading={busy === "operator"} onClick={approveOperators}>
            {bothOperators ? "Vault operator approved" : "Approve Vault Operator"}
          </Button>
          <Button disabled={disabled} loading={busy === "shield"} onClick={shield} title="Mint USDCMock and wrap it into cUSDCMock">
            Get 1,000 cUSDCMock
          </Button>
        </div>
      </div>
      <div className="mt-3 space-y-2">
        {!contractsDeployed && (
          <Notice tone="amber">Contracts are not deployed to BSC Testnet yet. Set NEXT_PUBLIC_CWBNB_ADDRESS, NEXT_PUBLIC_ORACLE_ADDRESS and NEXT_PUBLIC_VAULT_ADDRESS (or edit src/lib/deployments.ts) after deployment.</Notice>
        )}
        {!isConnected && <Notice>Connect a browser wallet (MetaMask or another injected wallet) to mint test collateral and open a confidential position.</Notice>}
        {wrongChain && <Notice tone="amber">Your wallet is on the wrong network. Switch to BSC Testnet (chain id 97) to continue.</Notice>}
        {zeroGas && <Notice tone="crimson">Your wallet has 0 tBNB. You need testnet BNB for gas — use the BNB Chain faucet link above.</Notice>}
        {msg && (
          <Notice tone={msg.tone}>
            <div>
              {msg.text} {msg.hash && <TxLink hash={msg.hash} />}
            </div>
            {msg.tone === "crimson" && <FastRpcAction message={msg.text} />}
          </Notice>
        )}
        {data.error && contractsDeployed && <Notice tone="crimson">Could not read BSC Testnet: {describeError(data.error)}</Notice>}
      </div>
    </Panel>
  );
}
