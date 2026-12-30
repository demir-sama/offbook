"use client";

import { useRef, useState } from "react";
import { formatEther, maxUint256 } from "viem";
import { Droplets, ExternalLink } from "lucide-react";
import { useConnection, usePublicClient } from "wagmi";
import { useProtocolData, useContractWriter, useWalletState } from "@/lib/use-offbook";
import { addresses, BNB_TESTNET_FAUCET, BSC_TESTNET_CHAIN_ID, contractsDeployed } from "@/lib/deployments";
import { cwbnbAbi } from "@/lib/abi/CWBNB";
import { cUSDCMockAbi, usdcMockAbi } from "@/lib/abi/tokens";
import { FAUCET_MINT_AMOUNT, OPERATOR_DURATION_SECONDS } from "@/lib/constants";
import { classifyError, formatClassifiedError, type ClassifiedError } from "@/lib/errors";
import { APP_I18N } from "@/lib/app-i18n";
import { useLanguage } from "./LanguageProvider";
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
  const busyRef = useRef(false);
  const { lang } = useLanguage();
  const f = APP_I18N[lang].faucet;
  const [msg, setMsg] = useState<
    | { tone: "emerald"; key: "minted" | "operatorsDone" | "shielded"; hash?: string }
    | { tone: "crimson"; error: ClassifiedError; hash?: string }
    | null
  >(null);

  const d = data.data;
  const zeroGas = d?.tnbnb !== undefined && d.tnbnb === 0n;
  const disabled = !isConnected || wrongChain || !contractsDeployed || busy !== null;

  async function run(kind: Busy, fn: () => Promise<void>) {
    if (busyRef.current) return;
    busyRef.current = true;
    setBusy(kind);
    setMsg(null);
    try {
      await fn();
    } catch (e) {
      // Covers failures before the wallet tx (e.g. encryption / signature); deduped if the writer already played it.
      playTxError();
      setMsg({ tone: "crimson", error: classifyError(e) });
    } finally {
      busyRef.current = false;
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
      setMsg({ tone: "emerald", key: "minted", hash });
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
      setMsg({ tone: "emerald", key: "operatorsDone", hash: last || undefined });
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
      setMsg({ tone: "emerald", key: "shielded", hash });
    });

  const bothOperators = !!d?.operatorCwbnb && !!d?.operatorCusdc;

  return (
    <Panel
      eyebrow={f.eyebrow}
      title={f.title}
      subtitle={f.subtitle}
      right={<Badge tone="amber">{f.testnetOnly}</Badge>}
    >
      <div className="grid gap-3 lg:grid-cols-[1fr_auto] lg:items-center">
        <div className="grid grid-cols-1 gap-2 text-xs text-muted min-[400px]:grid-cols-2 sm:flex sm:flex-wrap sm:items-center sm:gap-x-5 sm:gap-y-2">
          <a href={BNB_TESTNET_FAUCET} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-sky hover:underline min-[400px]:col-span-2 sm:col-span-1">
            <Droplets className="h-3.5 w-3.5" /> {f.getTbnb} <ExternalLink className="h-3 w-3" />
          </a>
          <span>
            {f.tbnbBalance}{" "}
            <span className="num text-fg">{d?.tnbnb !== undefined ? Number(formatEther(d.tnbnb)).toFixed(4) : "—"}</span>
          </span>
          <span className="flex items-center gap-1.5">
            {f.cwbnbOperator}{" "}
            {!isConnected || !d ? <Badge>{f.na}</Badge> : d.operatorCwbnb ? <Badge tone="emerald">{f.active}</Badge> : <Badge tone="amber">{f.notSet}</Badge>}
          </span>
          <span className="flex items-center gap-1.5">
            {f.cusdcOperator}{" "}
            {!isConnected || !d ? <Badge>{f.na}</Badge> : d.operatorCusdc ? <Badge tone="emerald">{f.active}</Badge> : <Badge tone="amber">{f.notSet}</Badge>}
          </span>
        </div>
        <div className="grid grid-cols-1 gap-2 min-[400px]:grid-cols-2 sm:flex sm:flex-wrap [&>*]:w-full sm:[&>*]:w-auto">
          <Button variant="primary" disabled={disabled} loading={busy === "mint"} onClick={mint}>{f.mint}</Button>
          <Button disabled={disabled || bothOperators} loading={busy === "operator"} onClick={approveOperators}>
            {bothOperators ? f.operatorApproved : f.approveOperator}
          </Button>
          <Button disabled={disabled} loading={busy === "shield"} onClick={shield} title={f.getCusdcTitle}>
            {f.getCusdc}
          </Button>
        </div>
      </div>
      <div className="mt-3 space-y-2">
        {!contractsDeployed && (
          <Notice tone="amber">{f.notDeployed}</Notice>
        )}
        {!isConnected && <Notice>{f.connectNotice}</Notice>}
        {wrongChain && <Notice tone="amber">{f.wrongChain}</Notice>}
        {zeroGas && <Notice tone="crimson">{f.zeroGas}</Notice>}
        {msg && (
          <Notice tone={msg.tone}>
            <div>
              {msg.tone === "crimson" ? formatClassifiedError(msg.error, lang) : f[msg.key]} {msg.hash && <TxLink hash={msg.hash} />}
            </div>
            {msg.tone === "crimson" && <FastRpcAction rateLimited={msg.error.rateLimited} />}
          </Notice>
        )}
        {data.error && contractsDeployed && <Notice tone="crimson">{f.couldNotRead} {formatClassifiedError(classifyError(data.error), lang)}</Notice>}
      </div>
    </Panel>
  );
}
