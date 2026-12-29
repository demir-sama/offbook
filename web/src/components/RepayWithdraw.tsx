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
import { describeError } from "@/lib/errors";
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
  const [result, setResult] = useState<{ tone: "emerald" | "amber" | "crimson"; text: string } | null>(null);

  const mine = session && address && session.owner.toLowerCase() === address.toLowerCase() ? session : null;
  const price = d?.price ?? 0n;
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
            setResult({ tone: "amber", text: "Repay confirmed, but decrypted debt did not decrease. The vault pulled an encrypted zero — check that you hold cUSDCMock and approved the vault as operator." });
          } else if (repay > before.debt) {
            setResult({ tone: "emerald", text: `Repay confirmed. You requested ${formatToken(repay)} but only ${formatToken(paid)} was owed; the over-repay was capped onchain by FHE.min(repay, debt). Remaining debt: ${formatToken(after.debt)} cUSDCMock.` });
          } else {
            setResult({ tone: "emerald", text: `Repay confirmed. Debt decreased by ${formatToken(paid)} to ${formatToken(after.debt)} cUSDCMock.` });
          }
        } else {
          setResult({ tone: "emerald", text: "Repay confirmed. Decrypt your position to verify the new debt." });
        }
      } else if (before && after) {
        const moved = before.collateral - after.collateral;
        if (moved === 0n) {
          setResult({ tone: "amber", text: "Withdraw confirmed, but your decrypted collateral did not change. The branchless guard (insufficient collateral or remaining LTV above 75%) executed a 0 no-op without reverting or leaking your LTV." });
        } else {
          setResult({ tone: "emerald", text: `Withdraw confirmed. ${formatToken(moved)} cWBNB returned. Remaining collateral: ${formatToken(after.collateral)} cWBNB.` });
        }
      } else {
        setResult({
          tone: withdrawUnsafe ? "amber" : "emerald",
          text: withdrawUnsafe
            ? "Withdraw confirmed. Your preview indicated this withdraw is unsafe, so it was likely converted to a 0 no-op. Decrypt your position to verify."
            : "Withdraw confirmed. Decrypt your position to verify the remaining collateral.",
        });
      }
    } catch (e) {
      // Covers failures before the wallet tx (e.g. encryption / signature); deduped if the writer already played it.
      playTxError();
      setSteps((s) => s.map((x) => (x === "active" ? "error" : x)) as [StepState, StepState, StepState]);
      setResult({ tone: "crimson", text: describeError(e) });
    } finally {
      busyRef.current = false;
      setBusy(null);
    }
  }

  const stepList: Step[] = [
    { label: "Encrypt input", state: steps[0] },
    { label: "Submit tx", state: steps[1] },
    { label: "Confirmed on BSC Testnet", state: steps[2] },
  ];
  const locked = !!d?.pending;

  return (
    <div className="space-y-4">
      {!mine && <Notice>Decrypt your position on the dashboard for exact previews and post-transaction verification.</Notice>}
      {locked && <Notice tone="amber">A liquidation check is pending for your position; repay and withdraw are locked until it settles.</Notice>}
      <div className="grid gap-4 lg:grid-cols-2">
        <Panel eyebrow="F3" title="Repay cUSDCMock"
          subtitle="Reduce your encrypted debt balance privately.">
          <div className="space-y-4">
            <Field
              label="Repay amount"
              suffix="cUSDCMock"
              placeholder="0.00"
              value={repayStr}
              onChange={(e) => setRepayStr(e.target.value)}
              hint={mine ? `Debt: ${formatToken(mine.debt)}` : undefined}
            />
            {repayStr.trim() !== "" && parseTokenAmount(repayStr) === null && (
              <Notice tone="crimson">Enter a valid amount with up to 6 decimals (max uint64).</Notice>
            )}
            {mine && mine.debt > 0n && (
              <button className="num text-xs text-sky hover:underline" onClick={() => setRepayStr(formatUnitsPlain(mine.debt))}>
                Repay full debt ({formatToken(mine.debt)})
              </button>
            )}
            <Notice>Over-repayment is safely capped onchain with FHE.min(repay, debt); you never pay more than you owe. Requires cUSDCMock balance and vault operator approval.</Notice>
            {mine && repay > mine.debt && <Notice tone="amber">Requested more than your debt. Only {formatToken(repayCapped)} cUSDCMock will be pulled.</Notice>}
            {mine && afterRepayDebt !== null && repay > 0n && (
              <Stat label="Projected debt after repay" value={`${formatToken(afterRepayDebt)} cUSDCMock`} />
            )}
            <Button variant="primary" disabled={!ready || busy !== null || repay === 0n || locked} loading={busy === "repay"} onClick={() => run("repay")}>
              Repay
            </Button>
          </div>
        </Panel>

        <Panel eyebrow="F3" title="Withdraw cWBNB"
          subtitle="Withdraw collateral while keeping your encrypted LTV at or below 75%.">
          <div className="space-y-4">
            <Field
              label="Withdraw amount"
              suffix="cWBNB"
              placeholder="0.00"
              value={withdrawStr}
              onChange={(e) => setWithdrawStr(e.target.value)}
              hint={withdrawable !== null ? `Safe max: ${formatToken(withdrawable)}` : undefined}
            />
            {withdrawStr.trim() !== "" && parseTokenAmount(withdrawStr) === null && (
              <Notice tone="crimson">Enter a valid amount with up to 6 decimals (max uint64).</Notice>
            )}
            {mine && (
              <div className="grid grid-cols-2 gap-2">
                <Stat label="Collateral after" value={`${formatToken(afterWithdrawCollateral)} cWBNB`} />
                <Stat label="LTV after" value={formatBps(withdrawLtv)} tone={withdrawUnsafe ? "crimson" : "emerald"} sub={`Liq. price ${formatUsdPrice(afterWithdrawCollateral !== null ? liquidationPrice(afterWithdrawCollateral, mine.debt) : null)}`} />
              </div>
            )}
            {mine && <LtvGauge ltv={withdrawLtv} />}
            {withdrawUnsafe && (
              <Notice tone="crimson">Unsafe withdraw: it exceeds your collateral or would push LTV above 75%. The transaction succeeds, but FHE.select withdraws an encrypted 0.</Notice>
            )}
            <Button variant="primary" disabled={!ready || busy !== null || withdraw === 0n || locked} loading={busy === "withdraw"} onClick={() => run("withdraw")}>
              Withdraw
            </Button>
          </div>
        </Panel>
      </div>
      <Panel>
        <div className="space-y-3">
          <Stepper steps={stepList} />
          {result && (
            <Notice tone={result.tone}>
              <div>{result.text}</div>
              {result.tone === "crimson" && <FastRpcAction message={result.text} />}
            </Notice>
          )}
          {hash && <div className="text-xs text-muted">Transaction: <TxLink hash={hash} /></div>}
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
