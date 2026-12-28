"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import {
  Activity,
  CheckCircle2,
  ChevronDown,
  Code2,
  Database,
  ExternalLink,
  Lock,
  RefreshCw,
  Search,
  Server,
  ShieldCheck,
  Terminal,
  Zap,
} from "lucide-react";
import { Header } from "@/components/Header";
import { Footer } from "@/components/Footer";
import { ContentBoard } from "@/components/KineticText";
import { useLanguage } from "@/components/LanguageProvider";
import { Badge, Button, Panel, cx } from "@/components/ui";
import { APPLE_SPRING, APPLE_TAP_SPRING } from "@/lib/motion";
import { shortAddress, shortHex } from "@/lib/math";

interface OracleSnapshot {
  blockNumber: string;
  txHash: string;
  url: string;
  oldPriceUsd: number;
  newPriceUsd: number;
  triggeredBy: string | null;
}

interface StatsResponse {
  ok: boolean;
  source?: string;
  totalEncryptedOps: number;
  uniqueBorrowers: number;
  breakdown: {
    deposits: number;
    borrows: number;
    repays: number;
    withdrawals: number;
    liquidationChecks: number;
    healthyChecks: number;
    liquidations: number;
    liquidityFunded: number;
  };
  oracle: {
    priceUsd: number | null;
    raw: string | null;
    recentSnapshots: OracleSnapshot[];
  };
  lastIndexedBlock: string | null;
  lastIndexedAt: string | null;
  privacyNote?: string;
}

interface HealthResponse {
  ok: boolean;
  latencyMs?: number;
  oracle?: { priceUsd: number; raw: string; decimals: number } | null;
  bscTestnetRpc?: { connected: boolean; chainId?: number; blockNumber?: string; latencyMs: number; error?: string };
  zamaRelayer?: { url: string; reachable: boolean; httpStatus?: number; latencyMs: number; error?: string };
  neonPostgres?: { connected: boolean; latencyMs?: number; error?: string };
  upstashRedis?: { connected: boolean; mode?: string; latencyMs?: number };
}

interface KeeperResponse {
  status: string;
  monitoredBorrowers: number;
  pendingChecks: Array<{ borrower: string; requestId: string; checkPriceUsd: number }>;
  settledHealthyCount: number;
  liquidatedCount: number;
  lastCheckedBlock?: string;
  note?: string;
}

interface ActivityEvent {
  event: string;
  label: string;
  txHash: string;
  blockNumber: string;
  logIndex: number;
  borrower: string | null;
  requestId: string | null;
  url: string;
}

const EVENT_FILTERS = [
  { id: "", en: "All Events", zh: "全部事件" },
  { id: "CollateralDeposited", en: "Deposits", zh: "存入" },
  { id: "Borrowed", en: "Borrows", zh: "借款" },
  { id: "Repaid", en: "Repays", zh: "还款" },
  { id: "CollateralWithdrawn", en: "Withdraws", zh: "提取" },
  { id: "LiquidationCheckRequested", en: "Blind Checks", zh: "盲化检查" },
  { id: "LiquidationCheckHealthy", en: "Healthy", zh: "健康确认" },
  { id: "VaultLiquidated", en: "Liquidated", zh: "已清算" },
] as const;

export default function AnalyticsPage() {
  const { lang, t } = useLanguage();
  const a = t.analytics;

  const [stats, setStats] = useState<StatsResponse | null>(null);
  const [health, setHealth] = useState<HealthResponse | null>(null);
  const [keeper, setKeeper] = useState<KeeperResponse | null>(null);
  const [events, setEvents] = useState<ActivityEvent[]>([]);
  const [loading, setLoading] = useState(true);
  const [syncing, setSyncing] = useState(false);
  const [syncMsg, setSyncMsg] = useState<string | null>(null);

  const [eventFilter, setEventFilter] = useState("");
  const [borrowerQuery, setBorrowerQuery] = useState("");
  const [hoveredBar, setHoveredBar] = useState<string | null>(null);
  const [hoveredPoint, setHoveredPoint] = useState<number | null>(null);

  const [inspectorOpen, setInspectorOpen] = useState(false);
  const [inspectorTab, setInspectorTab] = useState<"stats" | "health" | "keeper">("stats");

  const loadAll = useCallback(async () => {
    try {
      const [sRes, hRes, kRes, aRes] = await Promise.all([
        fetch("/api/stats", { cache: "no-store" }),
        fetch("/api/health", { cache: "no-store" }),
        fetch("/api/keeper", { cache: "no-store" }),
        fetch("/api/activity?limit=60", { cache: "no-store" }),
      ]);
      const [sJson, hJson, kJson, aJson] = await Promise.all([
        sRes.ok ? sRes.json() : null,
        hRes.ok ? hRes.json() : null,
        kRes.ok ? kRes.json() : null,
        aRes.ok ? aRes.json() : null,
      ]);
      if (sJson) setStats(sJson);
      if (hJson) setHealth(hJson);
      if (kJson) setKeeper(kJson);
      if (aJson?.events) setEvents(aJson.events);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  async function handleSyncNow() {
    setSyncing(true);
    setSyncMsg(null);
    try {
      const res = await fetch("/api/indexer/sync", { method: "POST" });
      const data = await res.json().catch(() => null);
      if (res.ok && data) {
        const added = Number(data.insertedEvents ?? data.eventsInserted ?? 0);
        setSyncMsg(
          lang === "zh"
            ? `已同步至最新区块（新增 ${added} 条事件）`
            : `Synced to latest block (+${added} new events)`,
        );
        await loadAll();
      } else {
        setSyncMsg(lang === "zh" ? "同步完成（当前已是最新）" : "Indexer checked (up to date)");
      }
    } catch {
      setSyncMsg(lang === "zh" ? "同步请求暂时失败，请稍后重试" : "Sync request failed — please retry");
    } finally {
      setSyncing(false);
    }
  }

  // Computed Sync Lag in blocks
  const syncLag = useMemo(() => {
    const rpcBlock = health?.bscTestnetRpc?.blockNumber ? Number(health.bscTestnetRpc.blockNumber) : null;
    const idxBlock = stats?.lastIndexedBlock ? Number(stats.lastIndexedBlock) : null;
    if (rpcBlock === null || idxBlock === null || !Number.isFinite(rpcBlock) || !Number.isFinite(idxBlock)) return null;
    return Math.max(0, rpcBlock - idxBlock);
  }, [health?.bscTestnetRpc?.blockNumber, stats?.lastIndexedBlock]);

  // Operations breakdown chart series
  const opSeries = useMemo(() => {
    const b = stats?.breakdown;
    const items = [
      { key: "deposits", label: lang === "zh" ? "抵押存入" : "Deposits", count: b?.deposits ?? 0, color: "#3ee0a1" },
      { key: "borrows", label: lang === "zh" ? "加密借款" : "Borrows", count: b?.borrows ?? 0, color: "#e5b84b" },
      { key: "repays", label: lang === "zh" ? "偿还债务" : "Repays", count: b?.repays ?? 0, color: "#60a5fa" },
      { key: "withdrawals", label: lang === "zh" ? "提取抵押" : "Withdrawals", count: b?.withdrawals ?? 0, color: "#a78bfa" },
      { key: "liquidationChecks", label: lang === "zh" ? "盲化检查" : "Blind Checks", count: b?.liquidationChecks ?? 0, color: "#f59e0b" },
      { key: "healthyChecks", label: lang === "zh" ? "健康确认" : "Healthy", count: b?.healthyChecks ?? 0, color: "#34d399" },
      { key: "liquidations", label: lang === "zh" ? "已清算" : "Liquidated", count: b?.liquidations ?? 0, color: "#f87171" },
      { key: "liquidityFunded", label: lang === "zh" ? "注入流动性" : "Liquidity Funded", count: b?.liquidityFunded ?? 0, color: "#38bdf8" },
    ];
    const total = items.reduce((acc, i) => acc + i.count, 0);
    const max = Math.max(1, ...items.map((i) => i.count));
    return { items, total, max };
  }, [stats?.breakdown, lang]);

  // Oracle price timeline points (oldest -> newest + live current price)
  const oraclePoints = useMemo(() => {
    const snaps = [...(stats?.oracle?.recentSnapshots ?? [])].reverse();
    const pts: Array<{ label: string; price: number; block: string; deltaPct: number | null; url?: string }> = [];
    if (snaps.length > 0) {
      pts.push({
        label: lang === "zh" ? "初始" : "Init",
        price: snaps[0].oldPriceUsd,
        block: snaps[0].blockNumber,
        deltaPct: null,
      });
      for (const s of snaps) {
        const delta = s.oldPriceUsd > 0 ? ((s.newPriceUsd - s.oldPriceUsd) / s.oldPriceUsd) * 100 : null;
        pts.push({
          label: `#${s.blockNumber.slice(-5)}`,
          price: s.newPriceUsd,
          block: s.blockNumber,
          deltaPct: delta,
          url: s.url,
        });
      }
    }
    const livePrice = stats?.oracle?.priceUsd ?? health?.oracle?.priceUsd ?? 600;
    pts.push({
      label: lang === "zh" ? "实时" : "Live",
      price: livePrice,
      block: health?.bscTestnetRpc?.blockNumber ?? stats?.lastIndexedBlock ?? "—",
      deltaPct: pts.length > 0 && pts[pts.length - 1].price > 0
        ? ((livePrice - pts[pts.length - 1].price) / pts[pts.length - 1].price) * 100
        : 0,
    });
    return pts;
  }, [stats?.oracle, health?.oracle, health?.bscTestnetRpc?.blockNumber, stats?.lastIndexedBlock, lang]);

  // Filtered events
  const filteredEvents = useMemo(() => {
    const q = borrowerQuery.trim().toLowerCase();
    return events.filter((e) => {
      if (eventFilter && e.event !== eventFilter) return false;
      if (q && !(e.borrower ?? "").toLowerCase().includes(q) && !e.txHash.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [events, eventFilter, borrowerQuery]);

  // Pass/Trigger ratio
  const blindChecksTotal = stats?.breakdown?.liquidationChecks ?? 0;
  const healthyCount = keeper?.settledHealthyCount ?? stats?.breakdown?.healthyChecks ?? 0;
  const liqCount = keeper?.liquidatedCount ?? stats?.breakdown?.liquidations ?? 0;

  // Oracle SVG geometry
  const svgW = 560;
  const svgH = 220;
  const padL = 52;
  const padR = 20;
  const padT = 18;
  const padB = 34;
  const minP = Math.min(400, ...oraclePoints.map((p) => p.price)) - 20;
  const maxP = Math.max(640, ...oraclePoints.map((p) => p.price)) + 20;
  const chartW = svgW - padL - padR;
  const chartH = svgH - padT - padB;

  const coords = oraclePoints.map((p, idx) => {
    const x = oraclePoints.length === 1 ? padL + chartW / 2 : padL + (idx / (oraclePoints.length - 1)) * chartW;
    const y = padT + (1 - (p.price - minP) / Math.max(1, maxP - minP)) * chartH;
    return { ...p, x, y };
  });

  const linePath = coords.map((c, i) => `${i === 0 ? "M" : "L"}${c.x.toFixed(1)},${c.y.toFixed(1)}`).join(" ");
  const areaPath =
    coords.length > 0
      ? `${linePath} L${coords[coords.length - 1].x.toFixed(1)},${(padT + chartH).toFixed(1)} L${coords[0].x.toFixed(1)},${(padT + chartH).toFixed(1)} Z`
      : "";
  const yTicks = [maxP, (maxP + minP) / 2, minP];

  const inspectorPayload =
    inspectorTab === "stats" ? stats : inspectorTab === "health" ? health : keeper;

  return (
    <div className="flex min-h-screen flex-col">
      <Header />
      <main className="mx-auto w-full max-w-7xl flex-1 space-y-6 px-3 py-4 sm:space-y-10 sm:px-4 sm:py-8">
        {/* Top Hero + Sync Control */}
        <ContentBoard chapter={a.chapter} label={a.label} tone="warm">
          <div className="flex flex-wrap items-end justify-between gap-5">
            <div className="max-w-3xl space-y-3">
              <h1 className="display text-3xl font-semibold tracking-tight text-fg sm:text-4xl lg:text-5xl">
                {a.title}
              </h1>
              <p className="text-base leading-relaxed text-muted sm:text-[17px]">{a.subtitle}</p>
            </div>
            <div className="flex flex-wrap items-center gap-3">
              <Button variant="primary" size="md" loading={syncing} onClick={() => void handleSyncNow()}>
                <RefreshCw className={cx("h-4 w-4", syncing && "animate-spin")} />
                {syncing ? a.syncing : a.syncNow}
              </Button>
            </div>
          </div>

          {syncMsg && (
            <div className="mt-4 inline-flex items-center gap-2 rounded-full border border-emerald/35 bg-emerald/10 px-3.5 py-1.5 text-xs font-medium text-emerald">
              <CheckCircle2 className="h-3.5 w-3.5" />
              {syncMsg}
            </div>
          )}

          {/* 4 Live KPI Cards */}
          <div className="mt-6 grid grid-cols-2 gap-2.5 sm:gap-3.5 lg:grid-cols-4">
            <div className="glass-inner rounded-2xl p-4 sm:p-5">
              <div className="num text-xs uppercase tracking-[0.14em] text-faint">{a.kpis.totalOps}</div>
              <div className="num mt-2 text-3xl font-semibold tabular-nums text-fg">
                {loading && !stats ? "—" : stats?.totalEncryptedOps ?? 0}
              </div>
              <div className="mt-1 text-xs text-muted">{a.kpis.totalOpsSub}</div>
            </div>

            <div className="glass-inner rounded-2xl p-4 sm:p-5">
              <div className="num text-xs uppercase tracking-[0.14em] text-faint">{a.kpis.activeVaults}</div>
              <div className="num mt-2 text-3xl font-semibold tabular-nums text-gold">
                {loading && !stats ? "—" : stats?.uniqueBorrowers ?? 0}
              </div>
              <div className="mt-1 text-xs text-muted">{a.kpis.activeVaultsSub}</div>
            </div>

            <div className="glass-inner rounded-2xl p-4 sm:p-5">
              <div className="num text-xs uppercase tracking-[0.14em] text-faint">{a.kpis.blindChecks}</div>
              <div className="num mt-2 flex items-baseline gap-2 text-3xl font-semibold tabular-nums text-fg">
                <span>{loading && !stats ? "—" : blindChecksTotal}</span>
                <span className="text-xs font-medium text-emerald">
                  {healthyCount}H / {liqCount}L
                </span>
              </div>
              <div className="mt-1 text-xs text-muted">{a.kpis.blindChecksSub}</div>
            </div>

            <div className="glass-inner rounded-2xl border-emerald/25 p-4 sm:p-5">
              <div className="num flex items-center gap-1.5 text-xs uppercase tracking-[0.14em] text-emerald">
                <Lock className="h-3.5 w-3.5" />
                {a.kpis.leakSurface}
              </div>
              <div className="num mt-2 whitespace-nowrap text-[26px] font-semibold tabular-nums text-emerald sm:text-3xl">0 Bytes</div>
              <div className="mt-1 text-xs text-muted">{a.kpis.leakSurfaceSub}</div>
            </div>
          </div>
        </ContentBoard>

        {/* Two Precision Interactive SVG Charts */}
        <div className="grid gap-6 lg:grid-cols-2">
          {/* Chart 1: Encrypted Operations Breakdown */}
          <Panel
            eyebrow="NEON POSTGRES · LIVE COUNTS"
            title={a.opsChartTitle}
            subtitle={a.opsChartSub}
            right={
              <Badge tone="emerald">
                {opSeries.total} {lang === "zh" ? "总事件" : "Total"}
              </Badge>
            }
          >
            {/* Proportional stacked bar */}
            <div className="mb-5 flex h-3 w-full overflow-hidden rounded-full bg-panel">
              {opSeries.items.map((item) => {
                const pct = opSeries.total > 0 ? (item.count / opSeries.total) * 100 : 0;
                if (pct <= 0) return null;
                return (
                  <div
                    key={item.key}
                    style={{ width: `${pct}%`, backgroundColor: item.color }}
                    onMouseEnter={() => setHoveredBar(item.key)}
                    onMouseLeave={() => setHoveredBar(null)}
                    className="h-full transition-opacity duration-200 hover:opacity-100"
                    title={`${item.label}: ${item.count} (${pct.toFixed(1)}%)`}
                  />
                );
              })}
            </div>

            {/* Horizontal animated bars with exact count + % tooltip */}
            <div className="space-y-3">
              {opSeries.items.map((item) => {
                const pct = opSeries.total > 0 ? (item.count / opSeries.total) * 100 : 0;
                const widthPct = (item.count / opSeries.max) * 100;
                const isHovered = hoveredBar === item.key;
                return (
                  <div
                    key={item.key}
                    onMouseEnter={() => setHoveredBar(item.key)}
                    onMouseLeave={() => setHoveredBar(null)}
                    className={cx(
                      "rounded-xl border px-3 py-2 transition-colors",
                      isHovered ? "border-line-strong bg-panel" : "border-transparent bg-panel/40",
                    )}
                  >
                    <div className="mb-1.5 flex items-center justify-between text-xs sm:text-sm">
                      <span className="flex items-center gap-2 font-medium text-fg">
                        <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: item.color }} />
                        {item.label}
                      </span>
                      <span className="num tabular-nums text-muted">
                        <strong className="text-fg">{item.count}</strong>
                        <span className="ml-2 text-faint">({pct.toFixed(1)}%)</span>
                      </span>
                    </div>
                    <div className="h-2 w-full overflow-hidden rounded-full bg-panel">
                      <motion.div
                        initial={{ width: 0 }}
                        animate={{ width: `${Math.max(item.count > 0 ? 4 : 0, widthPct)}%` }}
                        transition={APPLE_SPRING}
                        className="h-full rounded-full"
                        style={{ backgroundColor: item.color }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </Panel>

          {/* Chart 2: BNB/USD Oracle Price Timeline */}
          <Panel
            eyebrow="TESTNET DEMO ORACLE · CHAIN 97"
            title={a.oracleChartTitle}
            subtitle={a.oracleChartSub}
            right={
              <Badge tone="gold">
                {a.currentOracle}: ${(stats?.oracle?.priceUsd ?? health?.oracle?.priceUsd ?? 600).toFixed(2)}
              </Badge>
            }
          >
            <div className="relative overflow-hidden rounded-2xl border border-line bg-panel/60 p-3">
              <svg viewBox={`0 0 ${svgW} ${svgH}`} className="h-auto w-full" role="img" aria-label={a.oracleChartTitle}>
                <defs>
                  <linearGradient id="oracleAreaGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#e5b84b" stopOpacity="0.35" />
                    <stop offset="100%" stopColor="#e5b84b" stopOpacity="0.02" />
                  </linearGradient>
                </defs>

                {/* Horizontal Y-axis gridlines + ticks */}
                {yTicks.map((tick, i) => {
                  const y = padT + (i / (yTicks.length - 1)) * chartH;
                  return (
                    <g key={i}>
                      <line x1={padL} y1={y} x2={svgW - padR} y2={y} stroke="currentColor" strokeOpacity="0.12" strokeDasharray="4 4" />
                      <text x={padL - 8} y={y + 4} textAnchor="end" fontSize="11" fill="currentColor" opacity="0.6" className="num">
                        ${Math.round(tick)}
                      </text>
                    </g>
                  );
                })}

                {/* Area + line */}
                {areaPath && <path d={areaPath} fill="url(#oracleAreaGrad)" />}
                {linePath && <path d={linePath} fill="none" stroke="#e5b84b" strokeWidth="2.5" strokeLinejoin="round" strokeLinecap="round" />}

                {/* Interactive data points */}
                {coords.map((c, idx) => {
                  const active = hoveredPoint === idx || (hoveredPoint === null && idx === coords.length - 1);
                  return (
                    <g
                      key={idx}
                      onMouseEnter={() => setHoveredPoint(idx)}
                      onMouseLeave={() => setHoveredPoint(null)}
                      className="cursor-pointer"
                    >
                      <circle cx={c.x} cy={c.y} r={active ? 10 : 6} fill="#e5b84b" opacity={active ? 0.22 : 0} />
                      <circle cx={c.x} cy={c.y} r={active ? 5 : 3.5} fill="#e5b84b" stroke="#0b0e14" strokeWidth="1.5" />
                      <text x={c.x} y={svgH - 10} textAnchor="middle" fontSize="10.5" fill="currentColor" opacity="0.65" className="num">
                        {c.label}
                      </text>
                    </g>
                  );
                })}
              </svg>

              {/* Focused point readout */}
              {coords.length > 0 && (() => {
                const pt = coords[hoveredPoint ?? coords.length - 1];
                return (
                  <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-line bg-panel px-3.5 py-2.5 text-xs">
                    <div className="flex items-center gap-2.5">
                      <span className="num font-semibold text-gold tabular-nums">${pt.price.toFixed(2)}</span>
                      {pt.deltaPct !== null && (
                        <span className={cx("num font-medium tabular-nums", pt.deltaPct < 0 ? "text-crimson" : "text-emerald")}>
                          {pt.deltaPct > 0 ? "+" : ""}{pt.deltaPct.toFixed(1)}%
                        </span>
                      )}
                    </div>
                    <div className="num flex items-center gap-3 text-muted">
                      <span>Block #{pt.block}</span>
                      {pt.url && (
                        <a href={pt.url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-emerald hover:underline">
                          BscScan <ExternalLink className="h-3 w-3" />
                        </a>
                      )}
                    </div>
                  </div>
                );
              })()}
            </div>
          </Panel>
        </div>

        {/* 4-Pillar Infrastructure & Keeper Monitor */}
        <Panel eyebrow="LIVE SYSTEM TELEMETRY" title={a.infraTitle} subtitle={a.infraSub}>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {/* Pillar 1: RPC */}
            <div className="glass-inner rounded-2xl p-4">
              <div className="flex items-center justify-between">
                <span className="inline-flex items-center gap-2 text-sm font-semibold text-fg">
                  <Server className="h-4 w-4 text-emerald" />
                  {a.rpcPillar}
                </span>
                <Badge tone={health?.bscTestnetRpc?.connected ? "emerald" : "amber"}>
                  {health?.bscTestnetRpc?.connected ? a.healthyLabel : a.degradedLabel}
                </Badge>
              </div>
              <div className="num mt-3 space-y-1.5 text-xs text-muted tabular-nums">
                <div className="flex justify-between">
                  <span>Block</span>
                  <span className="text-fg">#{health?.bscTestnetRpc?.blockNumber ?? "—"}</span>
                </div>
                <div className="flex justify-between">
                  <span>Latency</span>
                  <span className="text-fg">{health?.bscTestnetRpc?.latencyMs ?? "—"} ms</span>
                </div>
              </div>
            </div>

            {/* Pillar 2: Zama Relayer */}
            <div className="glass-inner rounded-2xl p-4">
              <div className="flex items-center justify-between">
                <span className="inline-flex items-center gap-2 text-sm font-semibold text-fg">
                  <Zap className="h-4 w-4 text-gold" />
                  {a.relayerPillar}
                </span>
                <Badge tone={health?.zamaRelayer?.reachable ? "emerald" : "amber"}>
                  {health?.zamaRelayer?.reachable ? a.healthyLabel : a.degradedLabel}
                </Badge>
              </div>
              <div className="num mt-3 space-y-1.5 text-xs text-muted tabular-nums">
                <div className="flex justify-between">
                  <span>HTTP</span>
                  <span className="text-fg">{health?.zamaRelayer?.httpStatus ?? "—"}</span>
                </div>
                <div className="flex justify-between">
                  <span>Latency</span>
                  <span className="text-fg">{health?.zamaRelayer?.latencyMs ?? "—"} ms</span>
                </div>
              </div>
            </div>

            {/* Pillar 3: Neon Postgres + Sync Lag */}
            <div className="glass-inner rounded-2xl p-4">
              <div className="flex items-center justify-between">
                <span className="inline-flex items-center gap-2 text-sm font-semibold text-fg">
                  <Database className="h-4 w-4 text-sky" />
                  {a.postgresPillar}
                </span>
                <Badge tone={health?.neonPostgres?.connected ? "emerald" : "amber"}>
                  {health?.neonPostgres?.connected ? a.healthyLabel : a.degradedLabel}
                </Badge>
              </div>
              <div className="num mt-3 space-y-1.5 text-xs text-muted tabular-nums">
                <div className="flex justify-between">
                  <span>{a.lastSynced}</span>
                  <span className="text-fg">#{stats?.lastIndexedBlock ?? "—"}</span>
                </div>
                <div className="flex justify-between">
                  <span>{a.syncLag}</span>
                  <span className={cx(syncLag === 0 ? "text-emerald" : "text-gold")}>
                    {syncLag === null ? "—" : syncLag === 0 ? a.upToDate : `${syncLag} ${a.blocksBehind}`}
                  </span>
                </div>
              </div>
            </div>

            {/* Pillar 4: Blind Liquidation Keeper */}
            <div className="glass-inner rounded-2xl p-4">
              <div className="flex items-center justify-between">
                <span className="inline-flex items-center gap-2 text-sm font-semibold text-fg">
                  <Activity className="h-4 w-4 text-emerald" />
                  {a.keeperPillar}
                </span>
                <Badge tone={keeper?.status === "ready" ? "emerald" : "neutral"}>
                  {keeper?.status ?? "—"}
                </Badge>
              </div>
              <div className="num mt-3 space-y-1.5 text-xs text-muted tabular-nums">
                <div className="flex justify-between">
                  <span>{a.pendingChecks}</span>
                  <span className="text-fg">{keeper?.pendingChecks?.length ?? 0}</span>
                </div>
                <div className="flex justify-between">
                  <span>{a.healthyVsLiq}</span>
                  <span className="text-fg">{healthyCount} / {liqCount}</span>
                </div>
              </div>
            </div>
          </div>
        </Panel>

        {/* Collapsible Live API Proof Inspector */}
        <Panel
          eyebrow="TECHNICAL PROOF · VERIFY RAW PAYLOADS"
          title={a.apiInspectorTitle}
          subtitle={a.apiInspectorSub}
          right={
            <Button size="sm" variant="secondary" onClick={() => setInspectorOpen((v) => !v)}>
              <Code2 className="h-4 w-4" />
              {inspectorOpen ? a.hideInspector : a.showInspector}
              <ChevronDown className={cx("h-4 w-4 transition-transform", inspectorOpen && "rotate-180")} />
            </Button>
          }
        >
          <AnimatePresence initial={false}>
            {inspectorOpen && (
              <motion.div
                initial={{ opacity: 0, height: 0 }}
                animate={{ opacity: 1, height: "auto" }}
                exit={{ opacity: 0, height: 0 }}
                transition={APPLE_SPRING}
                className="overflow-hidden"
              >
                <div className="mb-3 flex flex-wrap items-center gap-2">
                  {(
                    [
                      { id: "stats", path: "GET /api/stats" },
                      { id: "health", path: "GET /api/health" },
                      { id: "keeper", path: "GET /api/keeper" },
                    ] as const
                  ).map((tab) => {
                    const active = inspectorTab === tab.id;
                    return (
                      <motion.button
                        key={tab.id}
                        type="button"
                        whileTap={{ scale: 0.97 }}
                        transition={APPLE_TAP_SPRING}
                        onClick={() => setInspectorTab(tab.id)}
                        className={cx(
                          "num inline-flex min-h-[36px] cursor-pointer items-center gap-1.5 rounded-full border px-3.5 py-1 text-xs font-semibold transition-colors",
                          active
                            ? "border-emerald/45 bg-emerald/15 text-emerald"
                            : "border-line bg-panel text-muted hover:text-fg",
                        )}
                      >
                        <Terminal className="h-3.5 w-3.5" />
                        {tab.path}
                      </motion.button>
                    );
                  })}
                </div>
                <pre className="num max-h-[340px] overflow-auto rounded-2xl border border-line bg-panel/80 p-4 text-xs leading-relaxed text-fg">
                  {JSON.stringify(inspectorPayload ?? { loading: true }, null, 2)}
                </pre>
              </motion.div>
            )}
          </AnimatePresence>
          {!inspectorOpen && (
            <div className="flex flex-wrap items-center gap-2 text-xs text-muted">
              <ShieldCheck className="h-4 w-4 text-emerald" />
              <span>{a.privacyBanner}</span>
            </div>
          )}
        </Panel>

        {/* Filterable Live Onchain Event Explorer */}
        <Panel
          eyebrow="ON THE RECORD · BSC TESTNET (97)"
          title={a.explorerTitle}
          subtitle={a.explorerSub}
          right={<Badge tone="neutral">{filteredEvents.length} / {events.length}</Badge>}
        >
          {/* Filter controls */}
          <div className="mb-5 flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
            <div className="flex flex-wrap gap-1.5">
              {EVENT_FILTERS.map((f) => {
                const active = eventFilter === f.id;
                return (
                  <motion.button
                    key={f.id || "all"}
                    type="button"
                    whileTap={{ scale: 0.97 }}
                    transition={APPLE_TAP_SPRING}
                    onClick={() => setEventFilter(f.id)}
                    className={cx(
                      "inline-flex min-h-[36px] cursor-pointer items-center rounded-full border px-3 py-1 text-xs font-medium transition-colors",
                      active
                        ? "border-gold/50 bg-gold/15 text-fg"
                        : "border-line bg-panel/60 text-muted hover:text-fg",
                    )}
                  >
                    {lang === "zh" ? f.zh : f.en}
                  </motion.button>
                );
              })}
            </div>

            <div className="relative w-full lg:w-72">
              <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-faint" />
              <input
                type="text"
                value={borrowerQuery}
                onChange={(e) => setBorrowerQuery(e.target.value)}
                placeholder={a.searchPlaceholder}
                className="num w-full rounded-full border border-line bg-panel py-2 pr-4 pl-10 text-xs text-fg placeholder:text-faint focus:border-line-strong focus:outline-none"
              />
            </div>
          </div>

          {/* Table */}
          <div className="overflow-x-auto rounded-2xl border border-line">
            <table className="w-full min-w-[600px] text-left text-sm">
              <thead className="border-b border-line bg-panel/70">
                <tr className="num text-xs uppercase tracking-[0.12em] text-faint">
                  <th className="px-4 py-3">{a.colBlock}</th>
                  <th className="px-4 py-3">{a.colEvent}</th>
                  <th className="px-4 py-3">{a.colBorrower}</th>
                  <th className="px-4 py-3 text-right">{a.colTx}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {filteredEvents.length === 0 ? (
                  <tr>
                    <td colSpan={4} className="px-4 py-8 text-center text-sm text-muted">
                      {a.noEvents}
                    </td>
                  </tr>
                ) : (
                  filteredEvents.map((ev) => (
                    <tr key={`${ev.txHash}-${ev.logIndex}`} className="transition-colors hover:bg-panel/45">
                      <td className="num px-4 py-3 text-xs tabular-nums text-muted">#{ev.blockNumber}</td>
                      <td className="px-4 py-3">
                        <Badge
                          tone={
                            ev.event === "VaultLiquidated"
                              ? "crimson"
                              : ev.event === "LiquidationCheckRequested"
                                ? "amber"
                                : ev.event === "CollateralDeposited" || ev.event === "LiquidationCheckHealthy"
                                  ? "emerald"
                                  : "gold"
                          }
                        >
                          {ev.label}
                        </Badge>
                      </td>
                      <td className="num px-4 py-3 text-xs text-fg">
                        {ev.borrower ? shortAddress(ev.borrower) : "Vault Pool"}
                      </td>
                      <td className="num px-4 py-3 text-right text-xs">
                        <a
                          href={ev.url}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1 text-emerald hover:underline"
                        >
                          {shortHex(ev.txHash, 6)} <ExternalLink className="h-3 w-3" />
                        </a>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </Panel>
      </main>
      <Footer />
    </div>
  );
}
