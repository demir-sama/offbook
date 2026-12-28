"use client";

import { useState } from "react";
import { isAddress, type Address, type Hex } from "viem";
import { useConnection, usePublicClient } from "wagmi";
import { useProtocolData, useContractWriter, useWalletState } from "@/lib/use-offbook";
import { getZamaReadOnlySdk, publicDecryptFlag } from "@/lib/zama";
import { addresses, BSC_TESTNET_CHAIN_ID } from "@/lib/deployments";
import { offBookVaultAbi } from "@/lib/abi/OffBookVault";
import { testnetDemoOracleAbi } from "@/lib/abi/TestnetDemoOracle";
import { formatUsdPrice, shortHex } from "@/lib/math";
import { describeError } from "@/lib/errors";
import { playTxError } from "@/lib/sound";
import { Badge, Button, Field, Notice, Panel, Stepper, TxLink, type Step } from "./ui";
import { FastRpcAction } from "./FastRpcButton";

type Phase = "idle" | "compute" | "reveal" | "settle" | "done" | "error";

export function Liquidation() {
  const { address } = useConnection();
  const { ready, isConnected, wrongChain } = useWalletState();
  const [targetInput, setTargetInputRaw] = useState("");
  const target: Address | undefined = isAddress(targetInput.trim()) ? (targetInput.trim() as Address) : address;
  const data = useProtocolData(target);
  const d = data.data;
  const { write } = useContractWriter();
  const publicClient = usePublicClient({ chainId: BSC_TESTNET_CHAIN_ID });

  const [phase, setPhase] = useState<Phase>("idle");
  const [oracleBusy, setOracleBusy] = useState<string | null>(null);
  const [revealed, setRevealed] = useState<{ value: boolean; handle: Hex } | null>(null);
  const [hashes, setHashes] = useState<{ label: string; hash: Hex }[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [outcome, setOutcome] = useState<string | null>(null);

  const pending = !!d?.pending;

  function setTargetInput(v: string) {
    setTargetInputRaw(v);
    setPhase("idle");
    setRevealed(null);
    setHashes([]);
    setError(null);
    setOutcome(null);
  }

  async function oracleCall(fn: "dropPriceBps" | "resetPrice", arg: number | null, label: string) {
    setOracleBusy(label);
    setError(null);
    try {
      const { hash } = await write({
        address: addresses.oracle,
        abi: testnetDemoOracleAbi,
        functionName: fn,
        args: arg === null ? [] : [arg],
        label,
      });
      setHashes((h) => [{ label, hash }, ...h]);
      await data.refetch();
    } catch (e) {
      // Covers failures before the wallet tx (e.g. encryption / signature); deduped if the writer already played it.
      playTxError();
      setError(describeError(e));
    } finally {
      setOracleBusy(null);
    }
  }

  /** Steps 2 and 3: reveal the boolean via the relayer, then settle with the KMS proof. */
  async function revealAndSettle(borrower: Address) {
    if (!publicClient) throw new Error("RPC unavailable");
    const fresh = await data.refetch();
    const state = fresh.data;
    if (!state?.pending) throw new Error("No pending liquidation check to settle.");
    const requestId = state.requestId;
    const flag = state.pendingFlag;
    if (!flag) throw new Error("Pending flag handle unavailable.");

    setPhase("reveal");
    const sdk = await getZamaReadOnlySdk(publicClient);
    const pub = await publicDecryptFlag(sdk, flag);
    setRevealed({ value: pub.value, handle: flag });

    setPhase("settle");
    const { hash } = await write({
      address: addresses.vault,
      abi: offBookVaultAbi,
      functionName: "settleLiquidation",
      args: [borrower, requestId, pub.value, pub.proof],
      label: `Settle liquidation check #${requestId}`,
    });
    setHashes((h) => [{ label: `Settle #${requestId}`, hash }, ...h]);
    setOutcome(
      pub.value
        ? `Revealed boolean: true. Position liquidated onchain — collateral seized to the settler, borrower position reset.`
        : `Revealed boolean: false. Position is healthy; the check closed with no liquidation.`,
    );
    setPhase("done");
    await data.refetch();
  }

  async function runCheck() {
    if (!target) return;
    setError(null);
    setOutcome(null);
    setRevealed(null);
    try {
      setPhase("compute");
      const { hash } = await write({
        address: addresses.vault,
        abi: offBookVaultAbi,
        functionName: "checkLiquidation",
        args: [target],
        label: "Blind liquidation check",
      });
      setHashes((h) => [{ label: "checkLiquidation", hash }, ...h]);
      await revealAndSettle(target);
    } catch (e) {
      // Covers failures before the wallet tx (e.g. encryption / signature); deduped if the writer already played it.
      playTxError();
      setPhase("error");
      setError(describeError(e));
    }
  }

  async function resume() {
    if (!target) return;
    setError(null);
    try {
      await revealAndSettle(target);
    } catch (e) {
      // Covers failures before the wallet tx (e.g. encryption / signature); deduped if the writer already played it.
      playTxError();
      setPhase("error");
      setError(describeError(e));
    }
  }

  const running = phase === "compute" || phase === "reveal" || phase === "settle";
  const steps: Step[] = [
    { label: "Compute solvency on ciphertext", state: stepState(phase, 0, pending) },
    { label: "Reveal boolean only via Zama Relayer", state: stepState(phase, 1, pending) },
    { label: "Settle onchain with KMS proof", state: stepState(phase, 2, pending) },
  ];

  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <Panel
        eyebrow="Price feed"
        title="BNB/USD oracle"
        subtitle="Simulate a BNB price drop on testnet to test blind liquidations."
        right={<Badge tone="amber">TESTNET DEMO ORACLE — NOT FOR MAINNET</Badge>}
      >
        <div className="space-y-4">
          <div>
            <div className="text-[11px] uppercase tracking-[0.12em] text-faint">Current price</div>
            <div className="num mt-1 text-3xl text-fg">{formatUsdPrice(d?.price)}</div>
            <div className="num text-[11px] text-faint">6 decimals · raw {d?.price?.toString() ?? "—"}</div>
          </div>
          <div className="rounded-2xl border border-amber/30 bg-amber/[0.07] p-3.5 shadow-[inset_0_1px_0_rgba(255,255,255,0.08)]">
            <div className="text-xs text-amber">Demo controls are permissionless on testnet so judges can simulate a crash. Never use this oracle on mainnet; swap in a Chainlink/Pyth adapter.</div>
            <div className="mt-3 grid grid-cols-2 gap-2 sm:flex sm:flex-wrap [&>*]:w-full sm:[&>*]:w-auto">
              <Button variant="amber" disabled={!ready || !!oracleBusy} loading={oracleBusy === "Oracle −10%"} onClick={() => oracleCall("dropPriceBps", 1000, "Oracle −10%")}>−10%</Button>
              <Button variant="amber" disabled={!ready || !!oracleBusy} loading={oracleBusy === "Oracle −25%"} onClick={() => oracleCall("dropPriceBps", 2500, "Oracle −25%")}>−25%</Button>
              <Button variant="amber" disabled={!ready || !!oracleBusy} loading={oracleBusy === "Oracle −40%"} onClick={() => oracleCall("dropPriceBps", 4000, "Oracle −40%")}>−40%</Button>
              <Button disabled={!ready || !!oracleBusy} loading={oracleBusy === "Oracle reset ($600)"} onClick={() => oracleCall("resetPrice", null, "Oracle reset ($600)")}>Reset ($600)</Button>
            </div>
          </div>
          <Notice>Drops compound on the current price. A position borrowed at the 75% max reaches ~83.3% LTV after a −10% drop and becomes liquidatable (threshold 80%).</Notice>
        </div>
      </Panel>

      <Panel eyebrow="F2" title="Blind liquidation check"
        subtitle="Checks solvency on ciphertext and reveals only a single true/false flag via Zama KMS." right={pending ? <Badge tone="amber">pending · locked</Badge> : <Badge tone="emerald">idle</Badge>}>
        <div className="space-y-4">
          <Field
            label="Target borrower"
            placeholder={address ?? "0x…"}
            value={targetInput}
            onChange={(e) => setTargetInput(e.target.value)}
            hint="defaults to connected wallet"
            inputMode="text"
          />
          {targetInput.trim() !== "" && !isAddress(targetInput.trim()) && <Notice tone="crimson">Enter a valid address.</Notice>}
          <div className="grid grid-cols-2 gap-2 text-xs text-muted">
            <div>Target: <span className="num text-fg">{target ? shortHex(target, 6, 4) : "—"}</span></div>
            <div>Pending request: <span className="num text-fg">{pending ? `#${d?.requestId}` : "none"}</span></div>
            <div>Flag handle: <span className="num text-fg">{pending && d?.pendingFlag ? shortHex(d.pendingFlag, 8, 6) : "—"}</span></div>
            <div>Price at check: <span className="num text-fg">{pending ? formatUsdPrice(d?.checkPrice) : "—"}</span></div>
          </div>
          <Stepper steps={steps} />
          <div className="flex flex-wrap gap-2">
            <Button variant="primary" disabled={!ready || !target || pending || running} loading={running && !pending} onClick={runCheck}>
              Run Blind Liquidation Check
            </Button>
            <Button disabled={!isConnected || wrongChain || running} onClick={() => data.refetch()}>Refresh Status</Button>
            {pending && (
              <Button variant="amber" disabled={!ready || running} loading={running} onClick={resume}>Resume Settlement</Button>
            )}
          </div>
          {pending && !running && <Notice tone="amber">A check is pending for this borrower. Position changes are locked until it is settled. Anyone can resume settlement.</Notice>}
          {revealed && (
            <div className="glass-inset rounded-2xl p-3.5">
              <div className="text-[11px] uppercase tracking-[0.12em] text-faint">Publicly revealed value</div>
              <div className={`num mt-1 text-2xl ${revealed.value ? "text-crimson" : "text-emerald"}`}>{String(revealed.value)}</div>
              <div className="mt-1 text-xs text-muted">One boolean. 0 bytes of collateral, debt, LTV or liquidation price were revealed.</div>
              <div className="num mt-1 break-all text-[11px] text-faint">flag handle {revealed.handle}</div>
            </div>
          )}
          {outcome && <Notice tone={revealed?.value ? "crimson" : "emerald"}>{outcome}</Notice>}
          {error && (
            <Notice tone="crimson">
              <div>{error}</div>
              <FastRpcAction message={error} />
            </Notice>
          )}
          {hashes.length > 0 && (
            <ul className="space-y-1 text-xs">
              {hashes.map((h) => (
                <li key={h.hash} className="text-muted">{h.label}: <TxLink hash={h.hash} /></li>
              ))}
            </ul>
          )}
        </div>
      </Panel>
    </div>
  );
}

function stepState(phase: Phase, order: number, pending: boolean): Step["state"] {
  const seq: Phase[] = ["compute", "reveal", "settle"];
  if (phase === "done") return "done";
  const idx = seq.indexOf(phase);
  if (idx === -1) return pending && order === 0 ? "done" : "idle";
  if (order < idx) return "done";
  if (order === idx) return "active";
  return "idle";
}
