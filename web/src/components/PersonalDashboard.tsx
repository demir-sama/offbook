"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { motion } from "motion/react";
import {
  Activity,
  AlertTriangle,
  ArrowDownToLine,
  ArrowRight,
  ArrowUpFromLine,
  ArrowUpRight,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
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
import { Badge, Button, LtvGauge, Notice, Panel, Scramble, TxLink, cx } from "./ui";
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
import { APP_I18N } from "@/lib/app-i18n";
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

const INITIAL_HISTORY_ROWS = 6;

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

function formatBlockNumber(raw: string): string {
  const n = Number(raw);
  if (!Number.isFinite(n)) return raw;
  return n.toLocaleString("en-US");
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
  const { switchToBscTestnet, isPending: switching } = useSwitchToBscTestnet();
  const walletModal = useWalletModal();
  const { data: p, isLoading: protocolLoading, isError: protocolError, refetch: refetchProtocol } = useProtocolData();
  const { session, phase, error, errorRejected, decrypt, clearSession } = useSession();

  const [filter, setFilter] = useState<HistoryFilter>("all");
  const [showAllHistory, setShowAllHistory] = useState(false);
  const [csvDone, setCsvDone] = useState(false);

  const activityQuery = useQuery<ActivityResponse>({
    queryKey: ["personal-activity", address?.toLowerCase() ?? "none"],
    enabled: Boolean(address),
    refetchInterval: 20_000,
    queryFn: async () => {
      const res = await fetch(`/api/activity?borrower=${encodeURIComponent(address!)}&limit=50`);
      if (!res.ok) throw new Error(`Activity HTTP ${res.status}`);
      return (await res.json()) as ActivityResponse;
    },
  });

  const statsQuery = useQuery<StatsResponse>({
    queryKey: ["protocol-stats-summary"],
    refetchInterval: 30_000,
    queryFn: async () => {
      const res = await fetch("/api/stats");
      if (!res.ok) throw new Error(`Stats HTTP ${res.status}`);
      return (await res.json()) as StatsResponse;
    },
  });

  const mine = session && address && session.owner.toLowerCase() === address.toLowerCase() ? session : null;
  const handles = {
    collateralHandle: p?.collateralHandle,
    debtHandle: p?.debtHandle,
    cwbnbBalanceHandle: p?.cwbnbBalanceHandle,
    cusdcBalanceHandle: p?.cusdcBalanceHandle,
  };
  const stale = Boolean(
    mine &&
      p &&
      (mine.collateralHandle !== p.collateralHandle || mine.debtHandle !== p.debtHandle),
  );
  const busyDecrypt = phase === "permit" || phase === "relayer";

  const price = p?.price ?? 0n;
  const ltv = mine && price > 0n ? ltvBps(mine.collateral, mine.debt, price) : null;
  const liq = mine ? liquidationPrice(mine.collateral, mine.debt) : null;
  const availBorrow = mine && price > 0n ? maxBorrow(mine.collateral, mine.debt, price, MAX_LTV_BPS) : null;
  const collateralUsd = mine && price > 0n ? (mine.collateral * price) / 1_000_000n : null;
  const isEmptyLoan = Boolean(mine && mine.collateral === 0n && mine.debt === 0n);
  const classifiedErr = error ? classifyError(error) : null;

  const maxLtvPct = Number(MAX_LTV_BPS) / 100;
  const borrowPowerPct =
    ltv === null || mine?.debt === 0n ? 0 : Math.min(100, Math.max(0, (ltv / maxLtvPct) * 100));

  const healthMeta = useMemo(() => {
    if (ltv === null) return { label: "—", tone: "neutral" as const };
    if (ltv >= 80) return { label: dCopy.healthRisk, tone: "crimson" as const };
    if (ltv >= 70) return { label: dCopy.healthCaution, tone: "amber" as const };
    return { label: dCopy.healthSafe, tone: "emerald" as const };
  }, [ltv, dCopy.healthCaution, dCopy.healthRisk, dCopy.healthSafe]);

  const allEvents = useMemo(() => activityQuery.data?.events ?? [], [activityQuery.data?.events]);
  const hasPastActivity = allEvents.length > 0;
  const filteredEvents = useMemo(
    () => allEvents.filter((e) => matchesFilter(e.event, filter)),
    [allEvents, filter],
  );
  const visibleEvents = showAllHistory ? filteredEvents : filteredEvents.slice(0, INITIAL_HISTORY_ROWS);
  const hiddenCount = Math.max(0, filteredEvents.length - INITIAL_HISTORY_ROWS);

  const filterOptions: { id: HistoryFilter; label: string }[] = [
    { id: "all", label: dCopy.filterAll },
    { id: "deposit", label: dCopy.filterDeposits },
    { id: "borrow", label: dCopy.filterBorrows },
    { id: "repay", label: dCopy.filterRepays },
    { id: "withdraw", label: dCopy.filterWithdraws },
    { id: "check", label: dCopy.filterChecks },
  ];

  const eventMeta = (eventName: string) => {
    switch (eventName) {
      case "CollateralDeposited":
        return {
          label: dCopy.eventDeposit,
          Icon: ArrowDownToLine,
          iconClass: "text-emerald",
          bgClass: "bg-emerald/12 border-emerald/25",
        };
      case "Borrowed":
        return {
          label: dCopy.eventBorrow,
          Icon: ArrowUpRight,
          iconClass: "text-sky",
          bgClass: "bg-sky/12 border-sky/25",
        };
      case "Repaid":
        return {
          label: dCopy.eventRepay,
          Icon: CheckCircle2,
          iconClass: "text-emerald",
          bgClass: "bg-emerald/12 border-emerald/25",
        };
      case "CollateralWithdrawn":
        return {
          label: dCopy.eventWithdraw,
          Icon: ArrowUpFromLine,
          iconClass: "text-gold",
          bgClass: "bg-gold/12 border-gold/25",
        };
      case "LiquidationCheckRequested":
        return {
          label: dCopy.eventLiqCheck,
          Icon: ShieldAlert,
          iconClass: "text-amber",
          bgClass: "bg-amber/12 border-amber/25",
        };
      case "LiquidationCheckHealthy":
        return {
          label: dCopy.eventLiqHealthy,
          Icon: ShieldCheck,
          iconClass: "text-emerald",
          bgClass: "bg-emerald/12 border-emerald/25",
        };
      case "VaultLiquidated":
        return {
          label: dCopy.eventLiquidated,
          Icon: AlertTriangle,
          iconClass: "text-crimson",
          bgClass: "bg-crimson/12 border-crimson/25",
        };
      default:
        return {
          label: eventName,
          Icon: Activity,
          iconClass: "text-muted",
          bgClass: "bg-panel border-line",
        };
    }
  };

  const liveOracleDisplay =
    p?.price !== undefined
      ? formatUsdPrice(p.price)
      : statsQuery.data?.oracle?.priceUsd != null
        ? `$${statsQuery.data.oracle.priceUsd.toFixed(2)}`
        : "—";

  const bd = statsQuery.data?.breakdown;
  const breakdownItems = [
    { key: "CollateralDeposited", label: dCopy.eventDeposit, count: bd?.deposits ?? 0, color: "var(--emerald)", dotClass: "bg-emerald" },
    { key: "Borrowed", label: dCopy.eventBorrow, count: bd?.borrows ?? 0, color: "var(--sky)", dotClass: "bg-sky" },
    { key: "Repaid", label: dCopy.eventRepay, count: bd?.repays ?? 0, color: "#14b8a6", dotClass: "bg-teal-500" },
    { key: "CollateralWithdrawn", label: dCopy.eventWithdraw, count: bd?.withdrawals ?? 0, color: "var(--gold)", dotClass: "bg-gold" },
    { key: "LiquidationCheckRequested", label: dCopy.eventLiqCheck, count: bd?.liquidationChecks ?? 0, color: "var(--amber)", dotClass: "bg-amber" },
    { key: "VaultLiquidated", label: dCopy.eventLiquidated, count: bd?.liquidations ?? 0, color: "var(--crimson)", dotClass: "bg-crimson" },
  ];
  const totalBreakdown = breakdownItems.reduce((acc, item) => acc + item.count, 0);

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
      <main className="mx-auto w-full max-w-7xl flex-1 space-y-6 px-3 py-5 sm:space-y-7 sm:px-4 sm:py-8">
        {/* Top Hero Bar */}
        <motion.section
          initial={reduce ? { opacity: 0 } : { opacity: 0, y: 10 }}
          animate={reduce ? { opacity: 1 } : { opacity: 1, y: 0 }}
          transition={reduce ? { duration: 0.14 } : APPLE_SPRING}
          className="glass rounded-[28px] p-5 sm:p-7"
        >
          <div className="flex flex-col gap-5 lg:flex-row lg:items-end lg:justify-between">
            <div className="max-w-2xl space-y-2">
              <div className="num text-xs font-semibold uppercase tracking-[0.16em] text-emerald">
                {dCopy.eyebrow}
              </div>
              <h1 className="display text-balance text-2xl font-semibold tracking-tight text-fg sm:text-4xl">
                {dCopy.title}
              </h1>
              <p className="text-pretty text-sm leading-relaxed text-muted sm:text-[15px]">
                {dCopy.subtitle}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2.5">
              <Link href="/app?tab=borrow">
                <Button variant="primary">
                  <ArrowDownToLine className="h-4 w-4" />
                  {dCopy.depositBorrow}
                </Button>
              </Link>
              <Link href="/app?tab=repay">
                <Button variant="secondary">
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
            ) : isConnected && !wrongChain ? (
              <Badge tone="amber">{dCopy.lockedPreviewNote}</Badge>
            ) : undefined
          }
        >
          {!contractsDeployed ? (
            <Notice tone="amber">
              {lang === "zh" ? "合约尚未在当前网络部署。" : "Vault contracts are not deployed on this network yet."}
            </Notice>
          ) : !isConnected ? (
            /* Disconnected state: intentional 2-column preview */
            <div className="grid gap-5 lg:grid-cols-[1.25fr_1fr] lg:items-center">
              <div className="space-y-4 py-1">
                <div className="inline-flex h-11 w-11 items-center justify-center rounded-2xl border border-emerald/25 bg-emerald/10 text-emerald">
                  <Wallet className="h-5 w-5" />
                </div>
                <div className="space-y-1.5">
                  <h3 className="text-lg font-semibold tracking-tight text-fg">{dCopy.disconnectedTitle}</h3>
                  <p className="max-w-lg text-sm leading-relaxed text-muted">{dCopy.disconnectedBody}</p>
                </div>
                <div className="pt-1">
                  <Button variant="primary" onClick={(e) => walletModal.open(e.currentTarget)}>
                    <Wallet className="h-4 w-4" />
                    {dCopy.connectCta}
                  </Button>
                </div>
              </div>

              <div className="glass-inset rounded-2xl p-4 sm:p-5">
                <div className="flex items-center justify-between text-xs text-faint">
                  <span className="font-medium text-muted">{dCopy.healthCardTitle}</span>
                  <span className="inline-flex items-center gap-1 text-emerald">
                    <Lock className="h-3 w-3" />
                    {dCopy.lockedPreviewNote}
                  </span>
                </div>
                <div className="mt-4 grid grid-cols-2 gap-3">
                  <div className="rounded-xl border border-line/70 bg-bg/40 p-3">
                    <div className="text-[11px] text-faint">{dCopy.collateralLabel}</div>
                    <div className="num mt-1.5 text-lg font-semibold tracking-wider text-muted/70">•••• cWBNB</div>
                  </div>
                  <div className="rounded-xl border border-line/70 bg-bg/40 p-3">
                    <div className="text-[11px] text-faint">{dCopy.debtLabel}</div>
                    <div className="num mt-1.5 text-lg font-semibold tracking-wider text-muted/70">•••• cUSDC</div>
                  </div>
                </div>
                <div className="mt-3 rounded-xl border border-line/70 bg-bg/40 p-3">
                  <div className="flex items-center justify-between text-[11px] text-faint">
                    <span>{dCopy.borrowPowerUsed}</span>
                    <span className="num">••% LTV</span>
                  </div>
                  <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-line/70">
                    <div className="h-full w-1/3 rounded-full bg-emerald/45" />
                  </div>
                </div>
              </div>
            </div>
          ) : wrongChain ? (
            /* Wrong-chain state */
            <div className="flex flex-col items-start justify-between gap-4 rounded-2xl border border-amber/35 bg-amber/8 p-5 sm:flex-row sm:items-center">
              <div className="space-y-1">
                <div className="flex items-center gap-2 text-base font-semibold text-amber">
                  <ShieldAlert className="h-4 w-4 shrink-0" />
                  {dCopy.wrongChainTitle}
                </div>
                <p className="text-sm text-muted">{dCopy.wrongChainBody}</p>
              </div>
              <Button variant="amber" loading={switching} onClick={() => void switchToBscTestnet()}>
                {dCopy.switchChainBtn}
              </Button>
            </div>
          ) : protocolError ? (
            <Notice tone="crimson">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <span>{lang === "zh" ? "暂时无法读取链上余额，请重试。" : "Could not read your onchain position right now."}</span>
                <Button size="sm" variant="secondary" onClick={() => void refetchProtocol()}>
                  <RefreshCw className="h-3.5 w-3.5" />
                  {dCopy.retryBtn}
                </Button>
              </div>
            </Notice>
          ) : protocolLoading && !p ? (
            /* Loading skeleton matching asymmetric hero */
            <div className="grid gap-4 lg:grid-cols-[1.4fr_0.95fr]">
              <div className="space-y-3">
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <SkeletonBlock className="h-28" />
                  <SkeletonBlock className="h-28" />
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <SkeletonBlock className="h-20" />
                  <SkeletonBlock className="h-20" />
                </div>
              </div>
              <SkeletonBlock className="h-52" />
            </div>
          ) : !mine ? (
            /* Locked state (connected, encrypted until gasless signature) */
            <div className="space-y-4">
              <div className="grid gap-5 lg:grid-cols-[1.25fr_1fr] lg:items-center">
                <div className="space-y-3.5 py-1">
                  <div className="inline-flex h-11 w-11 items-center justify-center rounded-2xl border border-amber/30 bg-amber/10 text-amber">
                    <Lock className="h-5 w-5" />
                  </div>
                  <div className="space-y-1.5">
                    <h3 className="text-lg font-semibold tracking-tight text-fg">{dCopy.lockedTitle}</h3>
                    <p className="max-w-lg text-sm leading-relaxed text-muted">{dCopy.lockedBody}</p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2.5 pt-1">
                    <Button
                      variant="primary"
                      loading={busyDecrypt}
                      disabled={!ready || !p}
                      onClick={() => void decrypt(handles)}
                    >
                      <Unlock className="h-4 w-4" />
                      {phase === "permit"
                        ? dCopy.decryptingPermit
                        : phase === "relayer"
                          ? dCopy.decryptingRelayer
                          : dCopy.decryptBtn}
                    </Button>
                    <Link href="/app">
                      <Button variant="secondary">{dCopy.openVault}</Button>
                    </Link>
                  </div>
                </div>

                <div className="glass-inset rounded-2xl p-4 sm:p-5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-medium text-muted">{dCopy.healthCardTitle}</span>
                    <span className="num text-faint">BNB {liveOracleDisplay}</span>
                  </div>
                  <div className="mt-4 grid grid-cols-2 gap-3">
                    <div className="rounded-xl border border-line/70 bg-bg/40 p-3">
                      <div className="text-[11px] text-faint">{dCopy.collateralLabel}</div>
                      <div className="num mt-1.5 text-lg font-semibold tracking-wider text-muted/75">•••• cWBNB</div>
                    </div>
                    <div className="rounded-xl border border-line/70 bg-bg/40 p-3">
                      <div className="text-[11px] text-faint">{dCopy.debtLabel}</div>
                      <div className="num mt-1.5 text-lg font-semibold tracking-wider text-muted/75">•••• cUSDC</div>
                    </div>
                  </div>
                  <div className="mt-3 flex items-center justify-between rounded-xl border border-line/70 bg-bg/40 px-3 py-2.5 text-xs text-muted">
                    <span>{dCopy.ltvLabel}</span>
                    <span className="num font-medium text-faint">••% / 75%</span>
                  </div>
                </div>
              </div>

              {error != null && (
                <Notice tone={errorRejected ? "amber" : "crimson"}>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span>
                      {errorRejected
                        ? APP_I18N[lang].errors.signatureRejected
                        : describeErrorLocalized(error, lang)}
                    </span>
                    <div className="flex items-center gap-2">
                      {classifiedErr && !errorRejected && <FastRpcAction rateLimited={classifiedErr.rateLimited} />}
                      <Button size="sm" variant="secondary" onClick={() => void decrypt(handles)}>
                        {dCopy.retryBtn}
                      </Button>
                    </div>
                  </div>
                </Notice>
              )}
            </div>
          ) : (
            /* Unlocked state: Flagship Asymmetric 2-Zone Hero */
            <div className="space-y-5">
              {p?.pending && <Notice tone="amber">{dCopy.pendingAlert}</Notice>}
              {stale && <Notice tone="amber">{dCopy.staleAlert}</Notice>}

              <div className="grid gap-4 lg:grid-cols-[1.4fr_0.95fr]">
                {/* Left Zone: 2 Hero Balances + 2 Balanced Secondary KPIs */}
                <div className="flex flex-col justify-between gap-3">
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    {/* Collateral Hero Card */}
                    <div className="glass-inset flex min-w-0 flex-col justify-between rounded-2xl p-4 sm:p-5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-medium text-muted">{dCopy.collateralLabel}</span>
                        <span className="num rounded-md border border-line bg-bg/50 px-2 py-0.5 text-[11px] font-medium text-muted">
                          cWBNB
                        </span>
                      </div>
                      <div className="num mt-3 truncate text-2xl font-semibold tracking-tight text-fg sm:text-[30px] sm:leading-none">
                        <Scramble text={formatToken(mine.collateral)} />
                      </div>
                      <div className="num mt-2 text-xs text-muted">
                        {collateralUsd !== null ? `≈ ${formatUsdPrice(collateralUsd)}` : "—"}
                      </div>
                    </div>

                    {/* Debt Hero Card */}
                    <div className="glass-inset flex min-w-0 flex-col justify-between rounded-2xl p-4 sm:p-5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-medium text-muted">{dCopy.debtLabel}</span>
                        <span
                          title="cUSDCMock"
                          className="num rounded-md border border-line bg-bg/50 px-2 py-0.5 text-[11px] font-medium text-muted"
                        >
                          cUSDC
                        </span>
                      </div>
                      <div className="num mt-3 truncate text-2xl font-semibold tracking-tight text-fg sm:text-[30px] sm:leading-none">
                        <Scramble text={formatToken(mine.debt)} />
                      </div>
                      <div className="mt-2 text-xs text-muted">
                        {mine.debt > 0n ? dCopy.activeLoanNote : dCopy.zeroInterestNote}
                      </div>
                    </div>
                  </div>

                  {/* Bottom Row: 2 Balanced Secondary Metrics (zero orphan card on mobile or desktop) */}
                  <div className="grid grid-cols-2 gap-3">
                    <div className="glass-inset min-w-0 rounded-2xl p-3.5 sm:p-4">
                      <div className="text-xs font-medium text-muted">{dCopy.availableBorrowLabel}</div>
                      <div className="mt-1.5 flex items-baseline gap-1.5">
                        <span className="num truncate text-lg font-semibold text-fg sm:text-xl">
                          <Scramble text={formatToken(availBorrow)} />
                        </span>
                        <span title="cUSDCMock" className="num shrink-0 text-xs font-medium text-muted">
                          cUSDC
                        </span>
                      </div>
                      <div className="num mt-1 text-[11px] text-faint">≤ 75% LTV</div>
                    </div>

                    <div className="glass-inset min-w-0 rounded-2xl p-3.5 sm:p-4">
                      <div className="text-xs font-medium text-muted">{dCopy.liqPriceLabel}</div>
                      <div
                        className={cx(
                          "num mt-1.5 truncate text-lg font-semibold sm:text-xl",
                          mine.debt === 0n ? "text-fg" : healthMeta.tone === "crimson" ? "text-crimson" : healthMeta.tone === "amber" ? "text-amber" : "text-fg",
                        )}
                      >
                        {mine.debt === 0n ? dCopy.noDebt : liq === null ? "—" : formatUsdPrice(liq)}
                      </div>
                      <div className="num mt-1 text-[11px] text-faint">BNB {liveOracleDisplay}</div>
                    </div>
                  </div>
                </div>

                {/* Right Zone: Dedicated Loan Health & LTV Card */}
                <div className="glass-inset flex flex-col justify-between rounded-2xl p-4 sm:p-5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold uppercase tracking-[0.12em] text-muted">
                      {dCopy.healthCardTitle}
                    </span>
                    <span
                      className={cx(
                        "num text-xs font-semibold",
                        healthMeta.tone === "crimson"
                          ? "text-crimson"
                          : healthMeta.tone === "amber"
                            ? "text-amber"
                            : "text-emerald",
                      )}
                    >
                      {formatBps(ltv)} · {healthMeta.label}
                    </span>
                  </div>

                  <div className="my-2">
                    <LtvGauge ltv={ltv} bare />
                  </div>

                  <div className="space-y-1.5 border-t border-line/70 pt-3">
                    <div className="flex items-center justify-between text-xs">
                      <span className="text-muted">{dCopy.borrowPowerUsed}</span>
                      <span className="num font-medium text-fg">
                        {mine.debt === 0n
                          ? dCopy.noActiveDebt
                          : `${borrowPowerPct.toFixed(0)}% ${dCopy.ofMaxBorrow}`}
                      </span>
                    </div>
                    <div className="h-1.5 w-full overflow-hidden rounded-full bg-line/70">
                      <motion.div
                        initial={{ width: 0 }}
                        animate={{ width: `${borrowPowerPct}%` }}
                        transition={reduce ? { duration: 0.1 } : { duration: 0.45, ease: APPLE_EASE }}
                        className={cx(
                          "h-full rounded-full",
                          healthMeta.tone === "crimson"
                            ? "bg-crimson"
                            : healthMeta.tone === "amber"
                              ? "bg-amber"
                              : "bg-emerald",
                        )}
                      />
                    </div>
                  </div>
                </div>
              </div>

              {/* Empty loan guidance: respectful returning-user card vs first-time checklist */}
              {isEmptyLoan &&
                (hasPastActivity ? (
                  <div className="flex flex-col justify-between gap-4 rounded-2xl border border-line bg-panel/50 p-4 sm:flex-row sm:items-center sm:p-5">
                    <div className="space-y-2">
                      <div>
                        <div className="text-sm font-semibold text-fg">{dCopy.returningTitle}</div>
                        <p className="mt-0.5 text-xs leading-relaxed text-muted">{dCopy.returningBody}</p>
                      </div>
                      <div className="flex flex-wrap items-center gap-2 text-[11px]">
                        {p?.tnbnb && p.tnbnb > 0n && (
                          <span className="inline-flex items-center gap-1 rounded-full border border-emerald/25 bg-emerald/10 px-2.5 py-0.5 font-medium text-emerald">
                            <CheckCircle2 className="h-3 w-3" />
                            {dCopy.gasReady}
                          </span>
                        )}
                        {p?.operatorCwbnb && p?.operatorCusdc && (
                          <span className="inline-flex items-center gap-1 rounded-full border border-emerald/25 bg-emerald/10 px-2.5 py-0.5 font-medium text-emerald">
                            <CheckCircle2 className="h-3 w-3" />
                            {dCopy.vaultApproved}
                          </span>
                        )}
                        <span className="num rounded-full border border-line bg-bg/50 px-2.5 py-0.5 text-muted">
                          {allEvents.length} {dCopy.pastActionsLabel}
                        </span>
                      </div>
                    </div>
                    <Link href="/app?tab=borrow" className="shrink-0">
                      <Button size="sm" variant="primary">
                        {dCopy.returningCta}
                        <ArrowRight className="h-3.5 w-3.5" />
                      </Button>
                    </Link>
                  </div>
                ) : (
                  <div className="rounded-2xl border border-line bg-panel/50 p-4 sm:p-5">
                    <div className="text-sm font-semibold text-fg">{dCopy.emptyLoanTitle}</div>
                    <p className="mt-1 text-xs text-muted">{dCopy.emptyLoanBody}</p>
                    <div className="mt-3 grid gap-2 sm:grid-cols-2">
                      {checklistSteps.map((s) => (
                        <div
                          key={s.label}
                          className="flex items-center justify-between gap-2 rounded-xl border border-line/80 bg-bg/40 px-3 py-2.5 text-xs"
                        >
                          <span className="flex min-w-0 items-center gap-2 text-fg">
                            {s.done ? (
                              <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald" />
                            ) : (
                              <Circle className="h-4 w-4 shrink-0 text-faint" />
                            )}
                            <span className="truncate">{s.label}</span>
                          </span>
                          <span className={cx("num shrink-0 text-[11px]", s.done ? "text-emerald" : "text-faint")}>
                            {s.done ? dCopy.stepDone : dCopy.stepTodo}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                ))}

              {/* Action Footer Bar */}
              <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line pt-4">
                <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted">
                  <span className="font-medium text-faint">{dCopy.walletBalancesLabel}:</span>
                  <span>
                    <span className="num font-medium text-fg">{formatToken(mine.cwbnbBalance)}</span>{" "}
                    <span>{dCopy.walletCwbnb}</span>
                  </span>
                  <span className="text-line-strong">·</span>
                  <span title="cUSDCMock">
                    <span className="num font-medium text-fg">{formatToken(mine.cusdcBalance)}</span>{" "}
                    <span>{dCopy.walletCusdc}</span>
                  </span>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <Button size="sm" loading={busyDecrypt} disabled={!ready} onClick={() => void decrypt(handles)}>
                    <RefreshCw className="h-3.5 w-3.5" />
                    {dCopy.refreshBtn}
                  </Button>
                  <Button size="sm" variant="ghost" onClick={() => void clearSession()}>
                    <Lock className="h-3.5 w-3.5" />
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

        {/* Section 2 + 3: My Activity History & Live Protocol Overview */}
        <div className="grid items-start gap-6 lg:grid-cols-[1.2fr_1fr]">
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
              <div className="flex flex-col items-center justify-center gap-3 rounded-2xl border border-dashed border-line px-4 py-10 text-center">
                <div className="inline-flex h-10 w-10 items-center justify-center rounded-full border border-line bg-panel text-faint">
                  <Activity className="h-4 w-4" />
                </div>
                <p className="max-w-xs text-sm text-muted">{dCopy.historyDisconnected}</p>
              </div>
            ) : (
              <div className="space-y-4">
                {/* Tidy single-row scrollable filters on mobile + Export CSV */}
                <div className="flex items-center justify-between gap-2">
                  <div className="no-scrollbar flex min-w-0 flex-1 items-center gap-1.5 overflow-x-auto py-0.5">
                    {filterOptions.map((opt) => {
                      const active = filter === opt.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => {
                            setFilter(opt.id);
                            setShowAllHistory(false);
                          }}
                          className={cx(
                            "shrink-0 cursor-pointer whitespace-nowrap rounded-full border px-3 py-1.5 text-xs font-medium transition-colors",
                            active
                              ? "border-emerald/45 bg-emerald/15 text-fg"
                              : "border-line bg-panel text-muted hover:border-line-strong hover:text-fg",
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
                    className="shrink-0"
                  >
                    {csvDone ? <Check className="h-3.5 w-3.5 text-emerald" /> : <Download className="h-3.5 w-3.5" />}
                    <span className="hidden sm:inline">{csvDone ? dCopy.exportedCsv : dCopy.exportCsv}</span>
                  </Button>
                </div>

                {activityQuery.isLoading ? (
                  <div className="space-y-2">
                    <SkeletonBlock className="h-14" />
                    <SkeletonBlock className="h-14" />
                    <SkeletonBlock className="h-14" />
                    <SkeletonBlock className="h-14" />
                  </div>
                ) : activityQuery.isError ? (
                  <Notice tone="amber">
                    <div className="flex items-center justify-between gap-2">
                      <span>{dCopy.historyError}</span>
                      <Button size="sm" variant="secondary" onClick={() => void activityQuery.refetch()}>
                        {dCopy.retryBtn}
                      </Button>
                    </div>
                  </Notice>
                ) : allEvents.length === 0 ? (
                  <div className="rounded-2xl border border-dashed border-line px-4 py-8 text-center text-sm text-muted">
                    {dCopy.historyEmpty}
                  </div>
                ) : filteredEvents.length === 0 ? (
                  <div className="rounded-2xl border border-dashed border-line px-4 py-8 text-center text-sm text-muted">
                    {dCopy.historyFilteredEmpty}
                  </div>
                ) : (
                  <>
                    <div className="divide-y divide-line/60 overflow-hidden rounded-2xl border border-line bg-panel/35">
                      {visibleEvents.map((ev) => {
                        const meta = eventMeta(ev.event);
                        const Icon = meta.Icon;
                        return (
                          <div
                            key={`${ev.txHash}-${ev.logIndex}`}
                            className="flex items-start gap-3 px-3.5 py-3 transition-colors hover:bg-panel/70 sm:items-center sm:justify-between"
                          >
                            <span
                              className={cx(
                                "mt-0.5 inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border sm:mt-0",
                                meta.bgClass,
                              )}
                            >
                              <Icon className={cx("h-4 w-4", meta.iconClass)} />
                            </span>
                            <div className="flex min-w-0 flex-1 flex-col gap-1 sm:flex-row sm:items-center sm:justify-between sm:gap-3">
                              <div className="min-w-0">
                                <div className="truncate text-sm font-medium text-fg">{meta.label}</div>
                                <div className="num text-[11px] text-faint">
                                  {dCopy.blockPrefix} #{formatBlockNumber(ev.blockNumber)}
                                </div>
                              </div>
                              <div className="shrink-0 sm:text-right">
                                <TxLink hash={ev.txHash} />
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>

                    {filteredEvents.length > INITIAL_HISTORY_ROWS && (
                      <div className="flex items-center justify-between pt-1 text-xs text-faint">
                        <span className="num">
                          {dCopy.showingCount} {visibleEvents.length} {dCopy.ofCount} {filteredEvents.length}
                        </span>
                        <button
                          type="button"
                          onClick={() => setShowAllHistory((v) => !v)}
                          className="inline-flex cursor-pointer items-center gap-1 rounded-full border border-line bg-panel px-3 py-1.5 text-xs font-medium text-fg transition-colors hover:border-line-strong"
                        >
                          {showAllHistory ? (
                            <>
                              {dCopy.showLess}
                              <ChevronUp className="h-3.5 w-3.5" />
                            </>
                          ) : (
                            <>
                              {dCopy.showMore} (+{hiddenCount})
                              <ChevronDown className="h-3.5 w-3.5" />
                            </>
                          )}
                        </button>
                      </div>
                    )}
                  </>
                )}
              </div>
            )}
          </Panel>

          {/* Live Protocol Overview */}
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
              <Link
                href="/analytics"
                className="inline-flex min-h-[36px] items-center gap-1 py-1.5 text-xs font-medium text-emerald hover:underline"
              >
                {dCopy.viewAnalytics}
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            }
          >
            <div className="space-y-4">
              {statsQuery.isError && <Notice tone="amber">{dCopy.statsError}</Notice>}

              {/* Balanced 2x2 KPI Grid */}
              <div className="grid grid-cols-2 gap-3">
                <div className="glass-inset min-w-0 rounded-2xl p-3.5 sm:p-4">
                  <div className="text-xs font-medium text-muted">{dCopy.statOracle}</div>
                  <div className="num mt-1.5 text-xl font-semibold text-fg">{liveOracleDisplay}</div>
                  <div className="mt-1 text-[11px] text-faint">{dCopy.oracleSub}</div>
                </div>
                <div className="glass-inset min-w-0 rounded-2xl p-3.5 sm:p-4">
                  <div className="text-xs font-medium text-muted">{dCopy.statCaps}</div>
                  <div className="num mt-1.5 text-xl font-semibold text-fg">75% / 80%</div>
                  <div className="mt-1 text-[11px] text-faint">{dCopy.capsSub}</div>
                </div>
                <div className="glass-inset min-w-0 rounded-2xl p-3.5 sm:p-4">
                  <div className="text-xs font-medium text-muted">{dCopy.statOps}</div>
                  <div className="num mt-1.5 text-xl font-semibold text-fg">
                    {statsQuery.isLoading ? "…" : (statsQuery.data?.totalEncryptedOps ?? 0)}
                  </div>
                  <div className="mt-1 text-[11px] text-faint">{dCopy.opsSub}</div>
                </div>
                <div className="glass-inset min-w-0 rounded-2xl p-3.5 sm:p-4">
                  <div className="text-xs font-medium text-muted">{dCopy.statBorrowers}</div>
                  <div className="num mt-1.5 text-xl font-semibold text-fg">
                    {statsQuery.isLoading ? "…" : (statsQuery.data?.uniqueBorrowers ?? 0)}
                  </div>
                  <div className="mt-1 text-[11px] text-faint">{dCopy.borrowersSub}</div>
                </div>
              </div>

              {/* Stacked Segmented Distribution Bar + Balanced 2-Column Legend */}
              <div className="glass-inset rounded-2xl p-4">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold uppercase tracking-[0.12em] text-muted">
                    {dCopy.breakdownTitle}
                  </span>
                  <span className="num text-xs text-faint">
                    {totalBreakdown} {lang === "zh" ? "笔" : "events"}
                  </span>
                </div>

                {/* Stacked Bar */}
                <div
                  className="mt-3 flex h-3 w-full overflow-hidden rounded-full bg-line/70"
                  role="img"
                  aria-label={dCopy.breakdownTitle}
                >
                  {totalBreakdown > 0 &&
                    breakdownItems.map((item) => {
                      if (item.count <= 0) return null;
                      const pct = (item.count / totalBreakdown) * 100;
                      return (
                        <motion.div
                          key={item.key}
                          initial={{ width: 0 }}
                          animate={{ width: `${pct}%` }}
                          transition={reduce ? { duration: 0.1 } : { duration: 0.45, ease: APPLE_EASE }}
                          style={{ backgroundColor: item.color }}
                          title={`${item.label}: ${item.count} (${pct.toFixed(0)}%)`}
                          className="h-full first:rounded-l-full last:rounded-r-full"
                        />
                      );
                    })}
                </div>

                {/* Balanced 2-column Legend Grid */}
                <div className="mt-4 grid grid-cols-1 gap-2 sm:grid-cols-2">
                  {breakdownItems.map((item) => {
                    const share = totalBreakdown > 0 ? Math.round((item.count / totalBreakdown) * 100) : 0;
                    return (
                      <div
                        key={item.key}
                        className="flex items-center justify-between gap-2 rounded-xl border border-line/70 bg-bg/40 px-3 py-2 text-xs"
                      >
                        <span className="flex min-w-0 items-center gap-2 text-muted">
                          <span className={cx("h-2 w-2 shrink-0 rounded-full", item.dotClass)} />
                          <span className="truncate">{item.label}</span>
                        </span>
                        <span className="num shrink-0 font-semibold text-fg">
                          {item.count}
                          <span className="ml-1 text-[10px] font-normal text-faint">{share}%</span>
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>

              {contractsDeployed && (
                <div className="flex items-center justify-between border-t border-line pt-3 text-xs text-muted">
                  <span>{dCopy.vaultContractLabel}</span>
                  <a
                    href={`https://testnet.bscscan.com/address/${addresses.vault}`}
                    target="_blank"
                    rel="noreferrer"
                    className="num text-sky hover:underline"
                  >
                    {shortHex(addresses.vault, 6)}
                  </a>
                </div>
              )}
            </div>
          </Panel>
        </div>
      </main>
      <Footer />
    </div>
  );
}
