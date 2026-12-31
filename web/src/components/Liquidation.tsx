"use client";

import { useRef, useState } from "react";
import { isAddress, zeroAddress, type Address, type Hex } from "viem";
import { useConnection, usePublicClient } from "wagmi";
import { useProtocolData, useContractWriter, useWalletState } from "@/lib/use-offbook";
import { getZamaReadOnlySdk, publicDecryptFlag } from "@/lib/zama";
import { addresses, BSC_TESTNET_CHAIN_ID } from "@/lib/deployments";
import { offBookVaultAbi } from "@/lib/abi/OffBookVault";
import { testnetDemoOracleAbi } from "@/lib/abi/TestnetDemoOracle";
import { formatUsdPrice, shortHex } from "@/lib/math";
import { classifyError, formatClassifiedError, type ClassifiedError } from "@/lib/errors";
import { APP_I18N, translateTxLabel } from "@/lib/app-i18n";
import { useLanguage } from "./LanguageProvider";
import { playTxError } from "@/lib/sound";
import { Badge, Button, Field, Notice, Panel, Stepper, TxLink, type Step } from "./ui";
import { FastRpcAction } from "./FastRpcButton";

type Phase = "idle" | "compute" | "reveal" | "settle" | "done" | "error";

export function Liquidation() {
  const { address } = useConnection();
  const { ready, isConnected, wrongChain } = useWalletState();
  const [targetInput, setTargetInputRaw] = useState("");
  const trimmedTarget = targetInput.trim();
  const targetInvalid = trimmedTarget !== "" && (!isAddress(trimmedTarget) || trimmedTarget.toLowerCase() === zeroAddress);
  const target: Address | undefined =
    trimmedTarget === "" ? address : targetInvalid ? undefined : (trimmedTarget as Address);
  const data = useProtocolData(target);
  const d = data.data;
  const { write } = useContractWriter();
  const publicClient = usePublicClient({ chainId: BSC_TESTNET_CHAIN_ID });

  const [phase, setPhase] = useState<Phase>("idle");
  const [oracleBusy, setOracleBusy] = useState<string | null>(null);
  const oracleBusyRef = useRef(false);
  const checkBusyRef = useRef(false);
  const [revealed, setRevealed] = useState<{ value: boolean; handle: Hex } | null>(null);
  const [hashes, setHashes] = useState<{ label: string; hash: Hex }[]>([]);
  const { lang } = useLanguage();
  const x = APP_I18N[lang].liq;
  const [error, setError] = useState<ClassifiedError | null>(null);
  const [outcome, setOutcome] = useState<"liquidated" | "healthy" | null>(null);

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
    if (oracleBusyRef.current) return;
    oracleBusyRef.current = true;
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
      setError(classifyError(e));
    } finally {
      oracleBusyRef.current = false;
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
    setOutcome(pub.value ? "liquidated" : "healthy");
    setPhase("done");
    await data.refetch();
  }

  async function runCheck() {
    if (!target || checkBusyRef.current) return;
    checkBusyRef.current = true;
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
      setError(classifyError(e));
    } finally {
      checkBusyRef.current = false;
    }
  }

  async function resume() {
    if (!target || checkBusyRef.current) return;
    checkBusyRef.current = true;
    setError(null);
    try {
      await revealAndSettle(target);
    } catch (e) {
      // Covers failures before the wallet tx (e.g. encryption / signature); deduped if the writer already played it.
      playTxError();
      setPhase("error");
      setError(classifyError(e));
    } finally {
      checkBusyRef.current = false;
    }
  }

  const running = phase === "compute" || phase === "reveal" || phase === "settle";
  const steps: Step[] = [
    { label: x.stepCompute, state: stepState(phase, 0, pending) },
    { label: x.stepReveal, state: stepState(phase, 1, pending) },
    { label: x.stepSettle, state: stepState(phase, 2, pending) },
  ];

  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <Panel
        eyebrow={x.priceFeed}
        title={x.oracleTitle}
        subtitle={x.oracleSubtitle}
        right={<Badge tone="amber">{x.demoBadge}</Badge>}
      >
        <div className="space-y-4">
          <div>
            <div className="text-[11px] uppercase tracking-[0.12em] text-faint">{x.currentPrice}</div>
            <div className="num mt-1 text-3xl text-fg">{formatUsdPrice(d?.price)}</div>
            <div className="num text-[11px] text-faint">{x.decimalsRaw} {d?.price?.toString() ?? "—"}</div>
          </div>
          <div className="rounded-2xl border border-amber/30 bg-amber/[0.07] p-3.5 shadow-[inset_0_1px_0_rgba(255,255,255,0.08)]">
            <div className="text-xs text-amber">{x.demoNote}</div>
            <div className="mt-3 grid grid-cols-2 gap-2 sm:flex sm:flex-wrap [&>*]:w-full sm:[&>*]:w-auto">
              <Button variant="amber" disabled={!ready || !!oracleBusy} loading={oracleBusy === "Oracle −10%"} onClick={() => oracleCall("dropPriceBps", 1000, "Oracle −10%")}>−10%</Button>
              <Button variant="amber" disabled={!ready || !!oracleBusy} loading={oracleBusy === "Oracle −25%"} onClick={() => oracleCall("dropPriceBps", 2500, "Oracle −25%")}>−25%</Button>
              <Button variant="amber" disabled={!ready || !!oracleBusy} loading={oracleBusy === "Oracle −40%"} onClick={() => oracleCall("dropPriceBps", 4000, "Oracle −40%")}>−40%</Button>
              <Button disabled={!ready || !!oracleBusy} loading={oracleBusy === "Oracle reset ($600)"} onClick={() => oracleCall("resetPrice", null, "Oracle reset ($600)")}>{x.reset}</Button>
            </div>
          </div>
          <Notice>{x.dropsNote}</Notice>
        </div>
      </Panel>

      <Panel eyebrow="F2" title={x.checkTitle}
        subtitle={x.checkSubtitle} right={pending ? <Badge tone="amber">{x.pendingLocked}</Badge> : <Badge tone="emerald">{x.idle}</Badge>}>
        <div className="space-y-4">
          <Field
            label={x.targetBorrower}
            placeholder={address ?? "0x…"}
            value={targetInput}
            onChange={(e) => setTargetInput(e.target.value)}
            hint={x.defaultsHint}
            inputMode="text"
          />
          {targetInvalid && <Notice tone="crimson">{x.invalidAddress}</Notice>}
          <div className="grid grid-cols-2 gap-2 text-xs text-muted">
            <div>{x.target} <span className="num text-fg">{target ? shortHex(target, 6, 4) : "—"}</span></div>
            <div>{x.pendingRequest} <span className="num text-fg">{pending ? `#${d?.requestId}` : x.none}</span></div>
            <div>{x.flagHandle} <span className="num text-fg">{pending && d?.pendingFlag ? shortHex(d.pendingFlag, 8, 6) : "—"}</span></div>
            <div>{x.priceAtCheck} <span className="num text-fg">{pending ? formatUsdPrice(d?.checkPrice) : "—"}</span></div>
          </div>
          <Stepper steps={steps} />
          <div className="flex flex-wrap gap-2">
            <Button variant="primary" disabled={!ready || !target || pending || running} loading={running && !pending} onClick={runCheck}>
              {x.runCheck}
            </Button>
            <Button disabled={!isConnected || wrongChain || running} onClick={() => data.refetch()}>{x.refreshStatus}</Button>
            {pending && (
              <Button variant="amber" disabled={!ready || running} loading={running} onClick={resume}>{x.resume}</Button>
            )}
          </div>
          {pending && !running && <Notice tone="amber">{x.pendingNotice}</Notice>}
          {revealed && (
            <div className="glass-inset rounded-2xl p-3.5">
              <div className="text-[11px] uppercase tracking-[0.12em] text-faint">{x.revealedValue}</div>
              <div className={`num mt-1 text-2xl ${revealed.value ? "text-crimson" : "text-emerald"}`}>{String(revealed.value)}</div>
              <div className="mt-1 text-xs text-muted">{x.revealedNote}</div>
              <div className="num mt-1 break-all text-[11px] text-faint">{x.flagHandlePrefix} {revealed.handle}</div>
            </div>
          )}
          {outcome && <Notice tone={revealed?.value ? "crimson" : "emerald"}>{outcome === "liquidated" ? x.outcomeLiquidated : x.outcomeHealthy}</Notice>}
          {error && (
            <Notice tone="crimson">
              <div>{formatClassifiedError(error, lang)}</div>
              <FastRpcAction rateLimited={error.rateLimited} />
            </Notice>
          )}
          {hashes.length > 0 && (
            <ul className="space-y-1 text-xs">
              {hashes.map((h) => (
                <li key={h.hash} className="text-muted">{translateTxLabel(h.label, lang)}: <TxLink hash={h.hash} /></li>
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
