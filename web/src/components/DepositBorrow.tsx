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
import { formatBps, formatToken, formatUsdPrice, liquidationPrice, ltvBps, maxBorrow, parseTokenAmount } from "@/lib/math";
import { describeError } from "@/lib/errors";
import { playTxError } from "@/lib/sound";
import { Button, Field, LtvGauge, Notice, Panel, Stat, Stepper, TxLink, type Step } from "./ui";
import { FastRpcAction } from "./FastRpcButton";

type Mode = "deposit" | "borrow" | "both";

export function DepositBorrow() {
  const { address } = useConnection();
  const { ready } = useWalletState();
  const data = useProtocolData();
  const d = data.data;
  const { session, readFresh } = useSession();
  const { write } = useContractWriter();
  const publicClient = usePublicClient({ chainId: BSC_TESTNET_CHAIN_ID });
  const { data: walletClient } = useWalletClient();

  const [depositStr, setDepositStr] = useState("");
  const [borrowStr, setBorrowStr] = useState("");
  const [steps, setSteps] = useState<[StepState, StepState, StepState]>(["idle", "idle", "idle"]);
  const [busy, setBusy] = useState(false);
  const busyRef = useRef(false);
  const [hashes, setHashes] = useState<{ label: string; hash: Hex }[]>([]);
  const [result, setResult] = useState<{ tone: "emerald" | "amber" | "crimson"; text: string } | null>(null);

  const mine = session && address && session.owner.toLowerCase() === address.toLowerCase() ? session : null;
  const deposit = parseTokenAmount(depositStr) ?? 0n;
  const borrow = parseTokenAmount(borrowStr) ?? 0n;
  const price = d?.price ?? 0n;

  const baseCollateral = mine?.collateral ?? 0n;
  const baseDebt = mine?.debt ?? 0n;
  const projCollateral = baseCollateral + deposit;
  const projDebt = baseDebt + borrow;
  const projLtv = price > 0n ? ltvBps(projCollateral, projDebt, price) : null;
  const projLiq = liquidationPrice(projCollateral, projDebt);
  const overLimit = projDebt > 0n && (projLtv === null || projLtv > 75);
  const available = mine && price > 0n ? maxBorrow(projCollateral, baseDebt, price, MAX_LTV_BPS) : null;

  const operatorsOk = !!d?.operatorCwbnb && !!d?.operatorCusdc;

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

  async function submit(mode: Mode) {
    if (busyRef.current) return;
    busyRef.current = true;
    setBusy(true);
    setResult(null);
    setHashes([]);
    setSteps(["idle", "idle", "idle"]);
    const out: { label: string; hash: Hex }[] = [];
    try {
      if ((mode === "deposit" || mode === "both") && deposit > 0n) {
        setSteps(["active", "idle", "idle"]);
        const enc = await encryptFor(deposit);
        const { hash } = await write(
          { address: addresses.vault, abi: offBookVaultAbi, functionName: "deposit", args: [enc.handle, enc.proof], label: `Deposit ${formatToken(deposit)} cWBNB` },
          (s) => setSteps(s === "wallet" ? ["done", "active", "idle"] : ["done", "done", "active"]),
        );
        out.push({ label: "Deposit", hash });
        setSteps(["done", "done", "done"]);
      }

      if ((mode === "borrow" || mode === "both") && borrow > 0n) {
        // Snapshot decrypted debt before borrowing so we can detect a branchless no-op.
        const before = mine ?? (await readFresh({
          collateralHandle: d?.collateralHandle,
          debtHandle: d?.debtHandle,
          cwbnbBalanceHandle: d?.cwbnbBalanceHandle,
          cusdcBalanceHandle: d?.cusdcBalanceHandle,
        }));
        setSteps(["active", "idle", "idle"]);
        const enc = await encryptFor(borrow);
        const { hash } = await write(
          { address: addresses.vault, abi: offBookVaultAbi, functionName: "borrow", args: [enc.handle, enc.proof], label: `Borrow ${formatToken(borrow)} cUSDCMock` },
          (s) => setSteps(s === "wallet" ? ["done", "active", "idle"] : ["done", "done", "active"]),
        );
        out.push({ label: "Borrow", hash });
        setSteps(["done", "done", "done"]);

        const fresh = await data.refetch();
        const after = await readFresh({
          collateralHandle: fresh.data?.collateralHandle,
          debtHandle: fresh.data?.debtHandle,
          cwbnbBalanceHandle: fresh.data?.cwbnbBalanceHandle,
          cusdcBalanceHandle: fresh.data?.cusdcBalanceHandle,
        });
        if (before && after) {
          const delta = after.debt - before.debt;
          if (delta === 0n) {
            setResult({
              tone: "amber",
              text: "Borrow confirmed, but your decrypted debt did not increase. The branchless FHE.select 75% max-LTV guard executed a 0 no-op (or the vault had no cUSDCMock liquidity). The transaction did not revert, so no LTV information leaked onchain.",
            });
          } else if (delta < borrow) {
            setResult({
              tone: "amber",
              text: `Borrow confirmed. Debt increased by ${formatToken(delta)} cUSDCMock, less than requested — payout was capped by available vault liquidity.`,
            });
          } else {
            setResult({ tone: "emerald", text: `Borrow confirmed. Debt increased by ${formatToken(delta)} cUSDCMock.` });
          }
        } else {
          setResult({
            tone: overLimit ? "amber" : "emerald",
            text: overLimit
              ? "Borrow confirmed. Your preview showed LTV above 75%, so the branchless guard likely executed a 0 no-op. Decrypt your position to verify your debt."
              : "Borrow confirmed. Decrypt your position to see the updated debt.",
          });
        }
      } else if (out.length > 0) {
        setResult({ tone: "emerald", text: "Deposit confirmed on BSC Testnet." });
        await data.refetch();
      }
    } catch (e) {
      // Covers failures before the wallet tx (e.g. encryption / signature); deduped if the writer already played it.
      playTxError();
      setSteps((s) => s.map((x) => (x === "active" ? "error" : x)) as [StepState, StepState, StepState]);
      setResult({ tone: "crimson", text: describeError(e) });
    } finally {
      setHashes(out);
      setBusy(false);
    }
  }

  const stepList: Step[] = [
    { label: "Encrypt input", state: steps[0] },
    { label: "Submit tx", state: steps[1] },
    { label: "Confirmed on BSC Testnet", state: steps[2] },
  ];

  const invalidDeposit = depositStr.trim() !== "" && parseTokenAmount(depositStr) === null;
  const invalidBorrow = borrowStr.trim() !== "" && parseTokenAmount(borrowStr) === null;

  return (
    <div className="grid gap-4 lg:grid-cols-[1.1fr_1fr]">
      <Panel eyebrow="F1" title="Deposit cWBNB & borrow cUSDCMock">
        <div className="space-y-4">
          <Field label="Deposit amount" suffix="cWBNB" placeholder="0.00" value={depositStr} onChange={(e) => setDepositStr(e.target.value)} hint={mine ? `Wallet: ${formatToken(mine.cwbnbBalance)}` : undefined} />
          <Field label="Borrow amount" suffix="cUSDCMock" placeholder="0.00" value={borrowStr} onChange={(e) => setBorrowStr(e.target.value)} hint={available !== null ? `Max at 75%: ${formatToken(available)}` : undefined} />
          {(invalidDeposit || invalidBorrow) && <Notice tone="crimson">Enter a valid amount with up to 6 decimals (max uint64).</Notice>}
          {!mine && <Notice>Decrypt your position on the dashboard to include existing collateral and debt in the preview. Without it, the preview assumes a fresh position.</Notice>}
          {!operatorsOk && ready && <Notice tone="amber">Approve the vault as operator on cWBNB (and cUSDCMock) in the faucet bar, otherwise the vault pulls an encrypted zero.</Notice>}
          {d?.pending && <Notice tone="amber">A liquidation check is pending for your position; position changes are locked until it settles.</Notice>}
          <div className="flex flex-wrap gap-2">
            <Button variant="primary" disabled={!ready || busy || deposit === 0n || !!d?.pending} loading={busy} onClick={() => submit(deposit > 0n && borrow > 0n ? "both" : "deposit")}>
              {deposit > 0n && borrow > 0n ? "Deposit & Borrow" : "Deposit"}
            </Button>
            <Button disabled={!ready || busy || borrow === 0n || !!d?.pending} onClick={() => submit("borrow")}>Borrow only</Button>
          </div>
          <Stepper steps={stepList} />
          {result && (
            <Notice tone={result.tone}>
              <div>{result.text}</div>
              {result.tone === "crimson" && <FastRpcAction message={result.text} />}
            </Notice>
          )}
          {hashes.length > 0 && (
            <div className="flex flex-wrap gap-3 text-xs">
              {hashes.map((h) => (
                <span key={h.hash} className="text-muted">{h.label}: <TxLink hash={h.hash} /></span>
              ))}
            </div>
          )}
        </div>
      </Panel>

      <Panel eyebrow="Local preview" title="Before encrypting (computed in your browser)">
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-2">
            <Stat label="Projected collateral" value={`${formatToken(projCollateral)} cWBNB`} />
            <Stat label="Projected debt" value={`${formatToken(projDebt)} cUSDCMock`} />
            <Stat label="Projected LTV" value={formatBps(projLtv)} tone={overLimit ? "crimson" : "emerald"} />
            <Stat label="Projected liq. price" value={projDebt === 0n ? "No debt" : formatUsdPrice(projLiq)} sub={`Oracle ${formatUsdPrice(price)}`} />
          </div>
          <LtvGauge ltv={projLtv} />
          {overLimit ? (
            <Notice tone="crimson">
              Projected LTV exceeds the 75% max. The transaction will still succeed, but the branchless FHE.select guard borrows an encrypted 0 — your debt stays unchanged and nothing about your LTV is revealed.
            </Notice>
          ) : (
            <Notice>Preview uses plaintext values held only in your browser. Amounts are encrypted client-side with the Zama SDK before they are sent.</Notice>
          )}
        </div>
      </Panel>
    </div>
  );
}
