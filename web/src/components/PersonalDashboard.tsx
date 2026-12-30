"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { motion } from "motion/react";
import {
  Activity,
  ArrowDownToLine,
  ArrowRight,
  ArrowUpFromLine,
  Check,
  CheckCircle2,
  Circle,
  Download,
  Lock,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  Unlock,
  Wallet,
} from "lucide-react";
import { useConnection } from "wagmi";
import { Header } from "./Header";
import { Footer } from "./Footer";
import { useLanguage } from "./LanguageProvider";
import { useWalletModal } from "./WalletModal";
import { FastRpcAction } from "./FastRpcButton";
import { Badge, Button, LtvGauge, Notice, Panel, Scramble, Stat, TxLink, cx } from "./ui";
import { useProtocolData, useWalletState } from "@/lib/use-offbook";
import { useSession } from "@/lib/session";
import { useSwitchToBscTestnet } from "@/lib/use-switch-bsc";
import { addresses, contractsDeployed, txUrl } from "@/lib/deployments";
import { MAX_LTV_BPS, ZERO_HANDLE } from "@/lib/constants";
import {
  formatBps,
  formatToken,
  formatUsdPrice,
  liquidationPrice,
  ltvBps,
  maxBorrow,
  shortHex,
} from "@/lib/math";
import { classifyError, describeErrorLocalized } from "@/lib/errors";
import { APP_I18N, translateTxLabel } from "@/lib/app-i18n";
import { APPLE_EASE, APPLE_SPRING, usePrefersReducedMotion } from "@/lib/motion";

type ActivityItem = {
  event: string;
  label: string;
  txHash: string;
  blockNumber: string;
  logIndex: number;
  borrower: string | null;
  requestId: string | null;
  url: string;
};

type ActivityResponse = {
  events: ActivityItem[];
  source?: string;
  latestBlock?: string;
};

type StatsResponse = {
  ok: boolean;
  totalEncryptedOps?: number;
  uniqueBorrowers?: number;
  oracle?: { priceUsd: number | null; raw: string | null };
  breakdown?: {
    deposits?: number;
    borrows?: number;
    repays?: number;
    withdrawals?: number;
    liquidationChecks?: number;
    healthyChecks?: number;
    liquidations?: number;
  };
};

type HistoryFilter = "all" | "deposit" | "borrow" | "repay" | "withdraw" | "check";

function matchesFilter(eventName: string, filter: HistoryFilter): boolean {
  if (filter === "all") return true;
  if (filter === "deposit") return eventName === "CollateralDeposited";
  if (filter === "borrow") return eventName === "Borrowed";
  if (filter === "repay") return eventName === "Repaid";
  if (filter === "withdraw") return eventName === "CollateralWithdrawn";
  if (filter === "check") {
    return (
      eventName === "LiquidationCheckRequested" ||
      eventName === "LiquidationCheckHealthy" ||
      eventName === "VaultLiquidated"
    );
  }
  return true;
}

function escapeCsvCell(v: string): string {
  if (/[",\n\r]/.test(v)) return '"' + v.replace(/"/g, '""') + '"';
  return v;
}

function exportActivityCsv(events: ActivityItem[], address: string) {
  const header = ["event", "label", "blockNumber", "txHash", "explorerUrl"];
  const rows = events.map((e) =>
    [e.event, e.label, e.blockNumber, e.txHash, e.url || txUrl(e.txHash)].map(escapeCsvCell).join(","),
  );
  const csv = [header.join(","), ...rows].join("\n") + "\n";
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `offbook-activity-${address.slice(0, 8).toLowerCase()}.csv`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

function SkeletonBlock({ className }: { className?: string }) {
  return <div className={cx("animate-pulse rounded-xl bg-line/60", className)} />;
}

export function PersonalDashboard() {
  const { t, lang } = useLanguage();
  const dCopy = t.dashboard;
  const reduce = usePrefersReducedMotion();
  const { address } = useConnection();
  const { isConnected, wrongChain, ready } = useWalletState();
  const walletModal = useWalletModal();
  const { switchToBscTestnet, isPending: switching } = useSwitchToBscTestnet();

  const protocol = useProtocolData();
  const p = protocol.data;
  const { session, phase, error, errorRejected, decrypt, clearSession } = useSession();

  const [filter, setFilter] = useState<HistoryFilter>("all");
  const [csvDone, setCsvDone] = useState(false);

  // Personal wallet-scoped activity history from indexed public events (never exposes amounts)
  const historyQuery = useQuery({
    queryKey: ["offbook", "dashboard-history", address?.toLowerCase() ?? "none"],
    enabled: Boolean(address && contractsDeployed),
    staleTime: 15_000,
    queryFn: async (): Promise<ActivityResponse> => {
      const res = await fetch(`/api/activity?borrower=${address}&limit=50`, { cache: "no-store" });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return (await res.json()) as ActivityResponse;
    },
  });

  // Live protocol telemetry (always visible, even when disconnected)
  const statsQuery = useQuery({
    queryKey: ["offbook", "dashboard-stats"],
    staleTime: 20_000,
    queryFn: async (): Promise<StatsResponse> => {
      const res = await fetch("/api/stats", { cache: "no-store" });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return (await res.json()) as StatsResponse;
    },
  });

  const mine = session && address && session.owner.toLowerCase() === address.toLowerCase() ? session : null;
  const price = p?.price ?? 0n;
  const busyDecrypt = phase === "permit" || phase === "relayer";

  const handles = {
    collateralHandle: p?.collateralHandle,
    debtHandle: p?.debtHandle,
    cwbnbBalanceHandle: p?.cwbnbBalanceHandle,
    cusdcBalanceHandle: p?.cusdcBalanceHandle,
  };

  const ltv = mine && price > 0n ? ltvBps(mine.collateral, mine.debt, price) : null;
  const liq = mine ? liquidationPrice(mine.collateral, mine.debt) : null;
  const availBorrow = mine && price > 0n ? maxBorrow(mine.collateral, mine.debt, price, MAX_LTV_BPS) : null;
  const collateralUsd =
    mine && price > 0n ? (mine.collateral * price) / 1_000_000n : null;

  const stale =
    Boolean(mine && p?.collateralHandle && p?.debtHandle) &&
    (mine!.collateralHandle.toLowerCase() !== p!.collateralHandle!.toLowerCase() ||
      mine!.debtHandle.toLowerCase() !== p!.debtHandle!.toLowerCase());

  const hasOnchainPosition =
    Boolean(p?.collateralHandle && p.collateralHandle.toLowerCase() !== ZERO_HANDLE) ||
    Boolean(p?.debtHandle && p.debtHandle.toLowerCase() !== ZERO_HANDLE);

  const isEmptyLoan = Boolean(mine && mine.collateral === 0n && mine.debt === 0n);

  const healthMeta = useMemo(() => {
    if (ltv === null || !mine || mine.debt === 0n) {
      return { tone: "emerald" as const, label: dCopy.healthSafe };
    }
    if (ltv > 75) return { tone: "crimson" as const, label: dCopy.healthRisk };
    if (ltv > 65) return { tone: "amber" as const, label: dCopy.healthCaution };
    return { tone: "emerald" as const, label: dCopy.healthSafe };
  }, [ltv, mine, dCopy.healthCaution, dCopy.healthRisk, dCopy.healthSafe]);

  const classifiedErr = error ? classifyError(error) : null;
  const errText = errorRejected
    ? APP_I18N[lang].errors.signatureRejected
    : error
      ? describeErrorLocalized(error, lang)
      : null;

  const allEvents = useMemo(() => historyQuery.data?.events ?? [], [historyQuery.data]);
  const filteredEvents = useMemo(
    () => allEvents.filter((e) => matchesFilter(e.event, filter)),
    [allEvents, filter],
  );

  const filterOptions: Array<{ id: HistoryFilter; label: string }> = [
    { id: "all", label: dCopy.filterAll },
    { id: "deposit", label: dCopy.filterDeposits },
    { id: "borrow", label: dCopy.filterBorrows },
    { id: "repay", label: dCopy.filterRepays },
    { id: "withdraw", label: dCopy.filterWithdraws },
    { id: "check", label: dCopy.filterChecks },
  ];

  const liveOracleDisplay =
    price > 0n
      ? formatUsdPrice(price)
      : statsQuery.data?.oracle?.priceUsd != null
        ? "$" + statsQuery.data.oracle.priceUsd.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })
        : "—";

  const bd = statsQuery.data?.breakdown;
  const breakdownItems = [
    { key: "CollateralDeposited", label: translateTxLabel("Encrypted deposit", lang), count: bd?.deposits ?? 0 },
    { key: "Borrowed", label: translateTxLabel("Encrypted borrow", lang), count: bd?.borrows ?? 0 },
    { key: "Repaid", label: translateTxLabel("Encrypted repay", lang), count: bd?.repays ?? 0 },
    { key: "CollateralWithdrawn", label: translateTxLabel("Encrypted withdraw", lang), count: bd?.withdrawals ?? 0 },
    { key: "LiquidationCheckRequested", label: translateTxLabel("Blind liquidation check", lang), count: bd?.liquidationChecks ?? 0 },
    { key: "LiquidationCheckHealthy", label: translateTxLabel("Check settled: healthy", lang), count: bd?.healthyChecks ?? 0 },
    { key: "VaultLiquidated", label: translateTxLabel("Vault liquidated", lang), count: bd?.liquidations ?? 0 },
  ];
  const maxBreakdown = Math.max(1, ...breakdownItems.map((b) => b.count));

  const checklistSteps = [
    { label: dCopy.stepGas, done: Boolean(p?.tnbnb && p.tnbnb > 0n) },
    { label: dCopy.stepOperators, done: Boolean(p?.operatorCwbnb && p?.operatorCusdc) },
    { label: dCopy.stepDeposit, done: Boolean(mine ? mine.collateral > 0n : p?.collateralHandle && p.collateralHandle.toLowerCase() !== ZERO_HANDLE) },
    { label: dCopy.stepBorrow, done: Boolean(mine ? mine.debt > 0n : p?.debtHandle && p.debtHandle.toLowerCase() !== ZERO_HANDLE) },
  ];

  function handleExportCsv() {
    if (!address || filteredEvents.length === 0) return;
    exportActivityCsv(filteredEvents, address);
    setCsvDone(true);
    window.setTimeout(() => setCsvDone(false), 2000);
  }

  return (
    <div className="flex min-h-screen flex-col">
      <Header />
      <main className="mx-auto w-full max-w-7xl flex-1 space-y-6 px-3 py-5 sm:space-y-8 sm:px-4 sm:py-8">
        {/* Top Hero Bar */}
        <motion.section
          initial={reduce ? { opacity: 0 } : { opacity: 0, y: 12 }}
          animate={reduce ? { opacity: 1 } : { opacity: 1, y: 0 }}
          transition={{ duration: 0.35, ease: APPLE_EASE }}
          className="glass relative overflow-hidden rounded-[26px] p-5 sm:rounded-[28px] sm:p-8"
        >
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div className="max-w-2xl space-y-2">
              <div className="num text-xs font-semibold uppercase tracking-[0.16em] text-emerald">
                {dCopy.eyebrow}
              </div>
              <h1 className="display text-3xl font-semibold tracking-tight text-fg sm:text-4xl">
                {dCopy.title}
              </h1>
              <p className="text-sm leading-relaxed text-muted sm:text-[15px]">
                {dCopy.subtitle}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <Link href="/app?tab=borrow">
                <Button variant="primary" size="sm">
                  <ArrowDownToLine className="h-4 w-4" />
                  {dCopy.depositBorrow}
                </Button>
              </Link>
              <Link href="/app?tab=repay">
                <Button variant="secondary" size="sm">
                  <ArrowUpFromLine className="h-4 w-4" />
                  {dCopy.repayWithdraw}
                </Button>
              </Link>
            </div>
          </div>
        </motion.section>

        {/* Section 1: My Loan */}
        <Panel
          eyebrow={dCopy.loanEyebrow}
          title={
            <span className="flex items-center gap-2">
              {mine ? <Unlock className="h-4 w-4 text-emerald" /> : <Lock className="h-4 w-4 text-amber" />}
              {dCopy.loanTitle}
            </span>
          }
          subtitle={dCopy.loanSubtitle}
          right={
            mine ? (
              <Badge tone={healthMeta.tone}>{healthMeta.label}</Badge>
            ) : isConnected ? (
              <Badge tone="amber">{APP_I18N[lang].dash.encryptedBadge}</Badge>
            ) : (
              <Badge tone="neutral">BSC · 97</Badge>
            )
          }
        >
          {!isConnected ? (
            <div className="flex flex-col items-start justify-between gap-4 rounded-2xl border border-line bg-panel/60 p-5 sm:flex-row sm:items-center">
              <div className="max-w-xl space-y-1.5">
                <div className="text-base font-semibold text-fg">{dCopy.disconnectedTitle}</div>
                <p className="text-sm leading-relaxed text-muted">{dCopy.disconnectedBody}</p>
              </div>
              <Button variant="primary" onClick={() => walletModal.open()}>
                <Wallet className="h-4 w-4" />
                {dCopy.connectCta}
              </Button>
            </div>
          ) : wrongChain ? (
            <div className="flex flex-col items-start justify-between gap-4 rounded-2xl border border-amber/35 bg-amber/[0.08] p-5 sm:flex-row sm:items-center">
              <div className="space-y-1">
                <div className="text-base font-semibold text-amber">{dCopy.wrongChainTitle}</div>
                <p className="text-sm text-muted">{dCopy.wrongChainBody}</p>
              </div>
              <Button variant="amber" loading={switching} onClick={() => void switchToBscTestnet()}>
                {dCopy.switchChainBtn}
              </Button>
            </div>
          ) : protocol.isLoading && !p ? (
            <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
              {Array.from({ length: 5 }).map((_, i) => (
                <SkeletonBlock key={i} className="h-24" />
              ))}
            </div>
          ) : !mine ? (
            <div className="space-y-5">
              {p?.pending && <Notice tone="amber">{dCopy.pendingAlert}</Notice>}

              <div className="flex flex-col items-start justify-between gap-4 rounded-2xl border border-line bg-panel/60 p-5 sm:flex-row sm:items-center">
                <div className="max-w-xl space-y-2">
                  <div className="text-base font-semibold text-fg">{dCopy.lockedTitle}</div>
                  <p className="text-sm leading-relaxed text-muted">{dCopy.lockedBody}</p>
                  <div className="num flex flex-wrap gap-x-4 gap-y-1 pt-1 text-xs text-faint">
                    <span>
                      cWBNB handle:{" "}
                      <span className="text-fg">
                        {p?.collateralHandle && p.collateralHandle !== ZERO_HANDLE
                          ? shortHex(p.collateralHandle, 8, 4)
                          : APP_I18N[lang].dash.noPosition}
                      </span>
                    </span>
                    <span>
                      cUSDCMock handle:{" "}
                      <span className="text-fg">
                        {p?.debtHandle && p.debtHandle !== ZERO_HANDLE
                          ? shortHex(p.debtHandle, 8, 4)
                          : APP_I18N[lang].dash.noPosition}
                      </span>
                    </span>
                  </div>
                </div>
                <Button
                  variant="primary"
                  loading={busyDecrypt}
                  disabled={!ready || !contractsDeployed}
                  onClick={() => void decrypt(handles)}
                >
                  <Unlock className="h-4 w-4" />
                  {phase === "permit"
                    ? dCopy.decryptingPermit
                    : phase === "relayer"
                      ? dCopy.decryptingRelayer
                      : dCopy.decryptBtn}
                </Button>
              </div>

              {errText && (
                <Notice tone={errorRejected ? "amber" : "crimson"}>
                  <div>
                    {errText}{" "}
                    <button
                      type="button"
                      className="underline"
                      onClick={() => void decrypt(handles)}
                    >
                      {dCopy.retryBtn}
                    </button>
                  </div>
                  {classifiedErr && !errorRejected && <FastRpcAction rateLimited={classifiedErr.rateLimited} />}
                </Notice>
              )}

              {/* Guided First-Loan Checklist when no onchain position exists yet */}
              {!hasOnchainPosition && (
                <div className="rounded-2xl border border-line bg-panel/50 p-4 sm:p-5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="text-sm font-semibold text-fg">{dCopy.checklistTitle}</div>
                    <Link href="/app?tab=borrow" className="inline-flex items-center gap-1 text-xs font-medium text-emerald hover:underline">
                      {dCopy.goToVault} <ArrowRight className="h-3.5 w-3.5" />
                    </Link>
                  </div>
                  <div className="mt-3 grid gap-2 sm:grid-cols-2">
                    {checklistSteps.map((s) => (
                      <div key={s.label} className="flex items-center justify-between rounded-xl border border-line/80 bg-bg/40 px-3 py-2.5 text-xs">
                        <span className="flex items-center gap-2 text-fg">
                          {s.done ? (
                            <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald" />
                          ) : (
                            <Circle className="h-4 w-4 shrink-0 text-faint" />
                          )}
                          {s.label}
                        </span>
                        <span className={cx("num text-[11px]", s.done ? "text-emerald" : "text-faint")}>
                          {s.done ? dCopy.stepDone : dCopy.stepTodo}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          ) : (
            <div className="space-y-5">
              {p?.pending && <Notice tone="amber">{dCopy.pendingAlert}</Notice>}
              {stale && <Notice tone="amber">{dCopy.staleAlert}</Notice>}

              {/* 5 Headline KPIs */}
              <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
                <Stat
                  label={dCopy.collateralLabel}
                  value={
                    <>
                      <Scramble text={formatToken(mine.collateral)} />{" "}
                      <span className="text-xs text-muted">cWBNB</span>
                    </>
                  }
                  sub={collateralUsd !== null ? `≈ ${formatUsdPrice(collateralUsd)}` : undefined}
                />
                <Stat
                  label={dCopy.debtLabel}
                  value={
                    <>
                      <Scramble text={formatToken(mine.debt)} />{" "}
                      <span className="text-xs text-muted">cUSDCMock</span>
                    </>
                  }
                />
                <Stat
                  label={dCopy.ltvLabel}
                  value={formatBps(ltv)}
                  tone={healthMeta.tone}
                  sub={healthMeta.label}
                />
                <Stat
                  label={dCopy.availableBorrowLabel}
                  value={
                    <>
                      <Scramble text={formatToken(availBorrow)} />{" "}
                      <span className="text-xs text-muted">cUSDCMock</span>
                    </>
                  }
                  sub="≤ 75% LTV"
                />
                <Stat
                  label={dCopy.liqPriceLabel}
                  value={mine.debt === 0n ? dCopy.noDebt : liq === null ? "—" : formatUsdPrice(liq)}
                  sub={`BNB ${liveOracleDisplay}`}
                />
              </div>

              <LtvGauge ltv={ltv} />

              {isEmptyLoan && (
                <div className="rounded-2xl border border-line bg-panel/50 p-4 sm:p-5">
                  <div className="text-sm font-semibold text-fg">{dCopy.emptyLoanTitle}</div>
                  <p className="mt-1 text-xs text-muted">{dCopy.emptyLoanBody}</p>
                  <div className="mt-3 grid gap-2 sm:grid-cols-2">
                    {checklistSteps.map((s) => (
                      <div key={s.label} className="flex items-center justify-between rounded-xl border border-line/80 bg-bg/40 px-3 py-2 text-xs">
                        <span className="flex items-center gap-2 text-fg">
                          {s.done ? (
                            <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald" />
                          ) : (
                            <Circle className="h-4 w-4 shrink-0 text-faint" />
                          )}
                          {s.label}
                        </span>
                        <span className={cx("num text-[11px]", s.done ? "text-emerald" : "text-faint")}>
                          {s.done ? dCopy.stepDone : dCopy.stepTodo}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line pt-4">
                <div className="flex flex-wrap gap-x-5 gap-y-1 text-xs text-muted">
                  <span>
                    {dCopy.walletCwbnb}: <span className="num text-fg">{formatToken(mine.cwbnbBalance)}</span>
                  </span>
                  <span>
                    {dCopy.walletCusdc}: <span className="num text-fg">{formatToken(mine.cusdcBalance)}</span>
                  </span>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <Button size="sm" loading={busyDecrypt} disabled={!ready} onClick={() => void decrypt(handles)}>
                    <RefreshCw className="h-3.5 w-3.5" />
                    {dCopy.refreshBtn}
                  </Button>
                  <Button size="sm" variant="ghost" onClick={() => void clearSession()}>
                    {dCopy.clearSessionBtn}
                  </Button>
                  <Link href="/app?tab=liquidation">
                    <Button size="sm" variant="secondary">
                      <ShieldAlert className="h-3.5 w-3.5" />
                      {dCopy.liquidationCheck}
                    </Button>
                  </Link>
                </div>
              </div>
            </div>
          )}
        </Panel>

        {/* Section 2 + 3: My Activity History & Live Protocol Stats */}
        <div className="grid gap-6 lg:grid-cols-[1.25fr_1fr]">
          {/* My Activity History */}
          <Panel
            eyebrow={dCopy.historyEyebrow}
            title={
              <span className="flex items-center gap-2">
                <Activity className="h-4 w-4 text-emerald" />
                {dCopy.historyTitle}
              </span>
            }
            subtitle={dCopy.historySubtitle}
            right={<Badge tone="emerald">{dCopy.amountsPrivateBadge}</Badge>}
          >
            {!isConnected ? (
              <div className="rounded-2xl border border-dashed border-line px-4 py-8 text-center text-sm text-muted">
                {dCopy.historyDisconnected}
              </div>
            ) : (
              <div className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap gap-1.5">
                    {filterOptions.map((opt) => {
                      const active = filter === opt.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => setFilter(opt.id)}
                          className={cx(
                            "relative cursor-pointer rounded-full border px-3 py-1.5 text-xs font-medium transition-colors",
                            active
                              ? "border-emerald/40 bg-emerald/15 text-fg"
                              : "border-line bg-panel/60 text-muted hover:text-fg",
                          )}
                        >
                          {opt.label}
                        </button>
                      );
                    })}
                  </div>
                  <Button
                    size="sm"
                    variant="secondary"
                    disabled={filteredEvents.length === 0}
                    onClick={handleExportCsv}
                  >
                    {csvDone ? <Check className="h-3.5 w-3.5 text-emerald" /> : <Download className="h-3.5 w-3.5" />}
                    {csvDone ? dCopy.exportedCsv : dCopy.exportCsv}
                  </Button>
                </div>

                {historyQuery.isLoading ? (
                  <div className="space-y-2">
                    {Array.from({ length: 4 }).map((_, i) => (
                      <SkeletonBlock key={i} className="h-12" />
                    ))}
                  </div>
                ) : historyQuery.isError ? (
                  <Notice tone="crimson">
                    {dCopy.historyError}{" "}
                    <button type="button" className="underline" onClick={() => void historyQuery.refetch()}>
                      {dCopy.retryBtn}
                    </button>
                  </Notice>
                ) : allEvents.length === 0 ? (
                  <div className="rounded-2xl border border-dashed border-line px-4 py-8 text-center">
                    <div className="text-sm text-muted">{dCopy.historyEmpty}</div>
                    <Link href="/app?tab=borrow" className="mt-3 inline-flex">
                      <Button size="sm" variant="primary">
                        {dCopy.openVault} <ArrowRight className="h-3.5 w-3.5" />
                      </Button>
                    </Link>
                  </div>
                ) : filteredEvents.length === 0 ? (
                  <div className="rounded-2xl border border-dashed border-line px-4 py-6 text-center text-sm text-muted">
                    {dCopy.historyFilteredEmpty}
                  </div>
                ) : (
                  <ul className="scanner-box divide-y divide-line rounded-2xl">
                    {filteredEvents.slice(0, 15).map((ev, idx) => (
                      <li
                        key={ev.txHash + "-" + ev.logIndex + "-" + idx}
                        className="flex flex-col gap-1 px-3.5 py-3 text-xs sm:flex-row sm:items-center sm:justify-between"
                      >
                        <div className="flex items-center gap-2">
                          <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-emerald" />
                          <span className="font-medium text-fg">{translateTxLabel(ev.label, lang)}</span>
                        </div>
                        <div className="flex items-center gap-3 whitespace-nowrap">
                          <span className="num text-faint">#{ev.blockNumber}</span>
                          <TxLink hash={ev.txHash} label={shortHex(ev.txHash, 8, 6)} />
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            )}
          </Panel>

          {/* Live Protocol Stats */}
          <Panel
            eyebrow={dCopy.protocolEyebrow}
            title={
              <span className="flex items-center gap-2">
                <ShieldCheck className="h-4 w-4 text-emerald" />
                {dCopy.protocolTitle}
              </span>
            }
            subtitle={dCopy.protocolSubtitle}
            right={
              <Link href="/analytics" className="inline-flex items-center gap-1 text-xs font-medium text-emerald hover:underline">
                {dCopy.viewAnalytics} <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            }
          >
            <div className="space-y-4">
              {statsQuery.isLoading ? (
                <div className="grid grid-cols-2 gap-2.5">
                  {Array.from({ length: 4 }).map((_, i) => (
                    <SkeletonBlock key={i} className="h-20" />
                  ))}
                </div>
              ) : (
                <>
                  <div className="grid grid-cols-2 gap-2.5">
                    <Stat label={dCopy.statOracle} value={liveOracleDisplay} sub="TestnetDemoOracle" />
                    <Stat label={dCopy.statCaps} value="75% / 80%" sub="FHE.select · euint128" />
                    <Stat
                      label={dCopy.statOps}
                      value={statsQuery.data?.totalEncryptedOps != null ? statsQuery.data.totalEncryptedOps.toLocaleString("en-US") : "—"}
                      sub="Neon Postgres"
                    />
                    <Stat
                      label={dCopy.statBorrowers}
                      value={statsQuery.data?.uniqueBorrowers != null ? statsQuery.data.uniqueBorrowers.toLocaleString("en-US") : "—"}
                      sub="BSC Testnet · 97"
                    />
                  </div>

                  {statsQuery.isError && <Notice tone="amber">{dCopy.statsError}</Notice>}

                  {bd && (
                    <div className="space-y-2.5 rounded-2xl border border-line bg-panel/50 p-3.5">
                      <div className="num text-[11px] font-semibold uppercase tracking-[0.14em] text-faint">
                        {dCopy.breakdownTitle}
                      </div>
                      <div className="space-y-2">
                        {breakdownItems.map((item) => {
                          const pct = Math.max(4, Math.round((item.count / maxBreakdown) * 100));
                          return (
                            <div key={item.key} className="space-y-1">
                              <div className="flex items-center justify-between text-xs">
                                <span className="text-muted">{item.label}</span>
                                <span className="num font-medium text-fg">{item.count}</span>
                              </div>
                              <div className="h-1.5 overflow-hidden rounded-full bg-line/70">
                                <motion.div
                                  initial={reduce ? false : { width: 0 }}
                                  animate={{ width: `${item.count === 0 ? 0 : pct}%` }}
                                  transition={APPLE_SPRING}
                                  className="h-full rounded-full bg-emerald/80"
                                />
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  <div className="num flex flex-wrap items-center justify-between gap-2 text-[11px] text-faint">
                    <span>OffBookVault</span>
                    <a
                      href={`https://testnet.bscscan.com/address/${addresses.vault}`}
                      target="_blank"
                      rel="noreferrer"
                      className="text-sky hover:underline"
                    >
                      {shortHex(addresses.vault, 8, 6)}
                    </a>
                  </div>
                </>
              )}
            </div>
          </Panel>
        </div>
      </main>
      <Footer />
    </div>
  );
}
