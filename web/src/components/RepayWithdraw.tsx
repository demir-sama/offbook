"use client";

import { useRef, useState } from "react";
import type { Hex } from "viem";
import { useConnection, usePublicClient, useWalletClient } from "wagmi";
import { useProtocolData, useContractWriter, useWalletState, type StepState } from "@/lib/use-offbook";
import { useSession } from "@/lib/session";
import { getZamaSdk } from "@/lib/zama";
import { addresses, BSC_TESTNET_CHAIN_ID } from "@/lib/deployments";
import { offBookVaultAbi } from "@/lib/abi/OffBookVault";
import { MAX_LTV_BPS } from "@/lib/constants";
import { formatBps, formatToken, formatUsdPrice, liquidationPrice, ltvBps, maxWithdraw, parseTokenAmount } from "@/lib/math";
import { classifyError, formatClassifiedError, type ClassifiedError } from "@/lib/errors";
import { APP_I18N } from "@/lib/app-i18n";
import { useLanguage } from "./LanguageProvider";
import { playTxError } from "@/lib/sound";
import { Button, Field, LtvGauge, Notice, Panel, Stat, Stepper, TxLink, type Step } from "./ui";
import { FastRpcAction } from "./FastRpcButton";

export function RepayWithdraw() {
  const { address } = useConnection();
  const { ready } = useWalletState();
  const data = useProtocolData();
  const d = data.data;
  const { session, readFresh } = useSession();
  const { write } = useContractWriter();
  const publicClient = usePublicClient({ chainId: BSC_TESTNET_CHAIN_ID });
  const { data: walletClient } = useWalletClient();

  const [repayStr, setRepayStr] = useState("");
  const [withdrawStr, setWithdrawStr] = useState("");
  const [steps, setSteps] = useState<[StepState, StepState, StepState]>(["idle", "idle", "idle"]);
  const [busy, setBusy] = useState<"repay" | "withdraw" | null>(null);
  const busyRef = useRef(false);
  const [hash, setHash] = useState<Hex | null>(null);
  const { lang } = useLanguage();
  const x = APP_I18N[lang].repay;
  const c = APP_I18N[lang].common;
  type ResultKey =
    | "repayZero" | "repayCapped" | "repayOk" | "repayUnverified"
    | "withdrawZero" | "withdrawOk" | "withdrawUnverifiedUnsafe" | "withdrawUnverified";
  const [result, setResult] = useState<
    | { tone: "emerald" | "amber"; key: ResultKey; a?: string; b?: string; d?: string }
    | { tone: "crimson"; error: ClassifiedError }
    | null
  >(null);
  const resultText = !result
    ? ""
    : result.tone === "crimson"
      ? formatClassifiedError(result.error, lang)
      : result.key === "repayCapped"
        ? x.repayCapped(result.a ?? "", result.b ?? "", result.d ?? "")
        : result.key === "repayOk" || result.key === "withdrawOk"
          ? x[result.key](result.a ?? "", result.b ?? "")
          : x[result.key];

  const mine = session && address && session.owner.toLowerCase() === address.toLowerCase() ? session : null;
  const price = d?.price ?? 0n;
  const invalidRepay = repayStr.trim() !== "" && parseTokenAmount(repayStr) === null;
  const invalidWithdraw = withdrawStr.trim() !== "" && parseTokenAmount(withdrawStr) === null;
  const repay = parseTokenAmount(repayStr) ?? 0n;
  const withdraw = parseTokenAmount(withdrawStr) ?? 0n;

  const repayCapped = mine ? (repay > mine.debt ? mine.debt : repay) : repay;
  const afterRepayDebt = mine ? mine.debt - repayCapped : null;
  const afterWithdrawCollateral = mine ? (withdraw <= mine.collateral ? mine.collateral - withdraw : mine.collateral) : null;
  const withdrawLtv = mine && afterWithdrawCollateral !== null && price > 0n ? ltvBps(afterWithdrawCollateral, mine.debt, price) : null;
  const withdrawUnsafe = !!mine && withdraw > 0n && (withdraw > mine.collateral || (mine.debt > 0n && (withdrawLtv === null || withdrawLtv > 75)));
  const withdrawable = mine && price > 0n ? maxWithdraw(mine.collateral, mine.debt, price, MAX_LTV_BPS) : null;

  async function snapshot() {
    if (mine) return mine;
    return readFresh({
      collateralHandle: d?.collateralHandle,
      debtHandle: d?.debtHandle,
      cwbnbBalanceHandle: d?.cwbnbBalanceHandle,
      cusdcBalanceHandle: d?.cusdcBalanceHandle,
    });
  }

  async function encryptFor(value: bigint) {
    if (!publicClient || !walletClient || !address) throw new Error("Connect your wallet first");
    const sdk = await getZamaSdk(publicClient, walletClient);
    const enc = await sdk.encrypt({
      values: [{ type: "euint64", value }],
      contractAddress: addresses.vault,
      userAddress: address,
    });
    return { handle: enc.encryptedValues[0] as Hex, proof: enc.inputProof };
  }

  async function run(kind: "repay" | "withdraw") {
    if (busyRef.current) return;
    const amount = kind === "repay" ? repay : withdraw;
    if (amount === 0n) return;
    busyRef.current = true;
    setBusy(kind);
    setResult(null);
    setHash(null);
    setSteps(["idle", "idle", "idle"]);
    try {
      const before = await snapshot();
      setSteps(["active", "idle", "idle"]);
      const enc = await encryptFor(amount);
      const { hash: h } = await write(
        {
          address: addresses.vault,
          abi: offBookVaultAbi,
          functionName: kind,
          args: [enc.handle, enc.proof],
          label: kind === "repay" ? `Repay ${formatToken(amount)} cUSDCMock` : `Withdraw ${formatToken(amount)} cWBNB`,
        },
        (s) => setSteps(s === "wallet" ? ["done", "active", "idle"] : ["done", "done", "active"]),
      );
      setHash(h);
      setSteps(["done", "done", "done"]);
      const fresh = await data.refetch();
      const after = await readFresh({
        collateralHandle: fresh.data?.collateralHandle,
        debtHandle: fresh.data?.debtHandle,
        cwbnbBalanceHandle: fresh.data?.cwbnbBalanceHandle,
        cusdcBalanceHandle: fresh.data?.cusdcBalanceHandle,
      });

      if (kind === "repay") {
        if (before && after) {
          const paid = before.debt - after.debt;
          if (paid === 0n && before.debt > 0n) {
            setResult({ tone: "amber", key: "repayZero" });
          } else if (repay > before.debt) {
            setResult({ tone: "emerald", key: "repayCapped", a: formatToken(repay), b: formatToken(paid), d: formatToken(after.debt) });
          } else {
            setResult({ tone: "emerald", key: "repayOk", a: formatToken(paid), b: formatToken(after.debt) });
          }
        } else {
          setResult({ tone: "emerald", key: "repayUnverified" });
        }
      } else if (before && after) {
        const moved = before.collateral - after.collateral;
        if (moved === 0n) {
          setResult({ tone: "amber", key: "withdrawZero" });
        } else {
          setResult({ tone: "emerald", key: "withdrawOk", a: formatToken(moved), b: formatToken(after.collateral) });
        }
      } else {
        setResult({ tone: withdrawUnsafe ? "amber" : "emerald", key: withdrawUnsafe ? "withdrawUnverifiedUnsafe" : "withdrawUnverified" });
      }
    } catch (e) {
      // Covers failures before the wallet tx (e.g. encryption / signature); deduped if the writer already played it.
      playTxError();
      setSteps((s) => s.map((x) => (x === "active" ? "error" : x)) as [StepState, StepState, StepState]);
      setResult({ tone: "crimson", error: classifyError(e) });
    } finally {
      busyRef.current = false;
      setBusy(null);
    }
  }

  const stepList: Step[] = [
    { label: c.encryptInput, state: steps[0] },
    { label: c.submitTx, state: steps[1] },
    { label: c.confirmedOnBsc, state: steps[2] },
  ];
  const locked = !!d?.pending;

  return (
    <div className="space-y-4">
      {!mine && <Notice>{x.decryptHint}</Notice>}
      {locked && <Notice tone="amber">{x.pendingHint}</Notice>}
      <div className="grid gap-4 lg:grid-cols-2">
        <Panel eyebrow="F3" title={x.repayTitle}
          subtitle={x.repaySubtitle}>
          <div className="space-y-4">
            <Field
              label={x.repayAmount}
              suffix="cUSDCMock"
              placeholder="0.00"
              value={repayStr}
              onChange={(e) => setRepayStr(e.target.value)}
              hint={mine ? `${x.debtHint} ${formatToken(mine.debt)}` : undefined}
            />
            {repayStr.trim() !== "" && parseTokenAmount(repayStr) === null && (
              <Notice tone="crimson">{c.invalidAmount}</Notice>
            )}
            {mine && mine.debt > 0n && (
              <button className="num text-xs text-sky hover:underline" onClick={() => setRepayStr(formatUnitsPlain(mine.debt))}>
                {x.repayFull(formatToken(mine.debt))}
              </button>
            )}
            <Notice>{x.repayNote}</Notice>
            {mine && repay > mine.debt && <Notice tone="amber">{x.overRepay(formatToken(repayCapped))}</Notice>}
            {mine && afterRepayDebt !== null && repay > 0n && (
              <Stat label={x.projDebtAfter} value={`${formatToken(afterRepayDebt)} cUSDCMock`} />
            )}
            <Button variant="primary" disabled={!ready || busy !== null || repay === 0n || invalidRepay || locked} loading={busy === "repay"} onClick={() => run("repay")}>
              {x.repayBtn}
            </Button>
          </div>
        </Panel>

        <Panel eyebrow="F3" title={x.withdrawTitle}
          subtitle={x.withdrawSubtitle}>
          <div className="space-y-4">
            <Field
              label={x.withdrawAmount}
              suffix="cWBNB"
              placeholder="0.00"
              value={withdrawStr}
              onChange={(e) => setWithdrawStr(e.target.value)}
              hint={withdrawable !== null ? `${x.safeMax} ${formatToken(withdrawable)}` : undefined}
            />
            {withdrawStr.trim() !== "" && parseTokenAmount(withdrawStr) === null && (
              <Notice tone="crimson">{c.invalidAmount}</Notice>
            )}
            {mine && (
              <div className="grid grid-cols-2 gap-2">
                <Stat label={x.collateralAfter} value={`${formatToken(afterWithdrawCollateral)} cWBNB`} />
                <Stat label={x.ltvAfter} value={formatBps(withdrawLtv)} tone={withdrawUnsafe ? "crimson" : "emerald"} sub={`${x.liqPrice} ${formatUsdPrice(afterWithdrawCollateral !== null ? liquidationPrice(afterWithdrawCollateral, mine.debt) : null)}`} />
              </div>
            )}
            {mine && <LtvGauge ltv={withdrawLtv} />}
            {withdrawUnsafe && (
              <Notice tone="crimson">{x.unsafeWithdraw}</Notice>
            )}
            <Button variant="primary" disabled={!ready || busy !== null || withdraw === 0n || invalidWithdraw || locked} loading={busy === "withdraw"} onClick={() => run("withdraw")}>
              {x.withdrawBtn}
            </Button>
          </div>
        </Panel>
      </div>
      <Panel>
        <div className="space-y-3">
          <Stepper steps={stepList} />
          {result && (
            <Notice tone={result.tone}>
              <div>{resultText}</div>
              {result.tone === "crimson" && <FastRpcAction rateLimited={result.error.rateLimited} />}
            </Notice>
          )}
          {hash && <div className="text-xs text-muted">{x.transaction} <TxLink hash={hash} /></div>}
        </div>
      </Panel>
    </div>
  );
}

function formatUnitsPlain(v: bigint): string {
  const whole = v / 1_000_000n;
  const frac = (v % 1_000_000n).toString().padStart(6, "0").replace(/0+$/, "");
  return frac ? `${whole}.${frac}` : whole.toString();
}
