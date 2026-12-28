"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { motion } from "motion/react";
import {
  ArrowRight,
  BarChart3,
  Eye,
  EyeOff,
  Layers,
  Lock,
  ShieldAlert,
  ShieldCheck,
  Sliders,
} from "lucide-react";
import { Header } from "@/components/Header";
import { Footer } from "@/components/Footer";
import { ContentBoard } from "@/components/KineticText";
import { useLanguage } from "@/components/LanguageProvider";
import { Badge, Panel, cx } from "@/components/ui";
import { APPLE_TAP_SPRING } from "@/lib/motion";

const ROADMAP_MARKETS = [
  {
    pair: "cBTCB / cUSDC",
    collateral: "Confidential Wrapped BTC (ERC-7984)",
    collateralZh: "机密封装 BTC (ERC-7984)",
    maxLtv: "75%",
    liqLine: "80%",
    oracle: "Chainlink BTC/USD + Pyth Fallback",
  },
  {
    pair: "cETH / cUSDC",
    collateral: "Confidential Wrapped ETH (ERC-7984)",
    collateralZh: "机密封装 ETH (ERC-7984)",
    maxLtv: "75%",
    liqLine: "80%",
    oracle: "Chainlink ETH/USD + Pyth Fallback",
  },
  {
    pair: "cslisBNB / cUSDC",
    collateral: "Confidential Staked BNB (ERC-7984)",
    collateralZh: "机密质押 BNB (ERC-7984)",
    maxLtv: "70%",
    liqLine: "78%",
    oracle: "Chainlink BNB/USD × Exchange Rate",
  },
  {
    pair: "cWBNB / cUSDT",
    collateral: "Confidential Wrapped BNB (ERC-7984)",
    collateralZh: "机密封装 BNB (ERC-7984)",
    maxLtv: "75%",
    liqLine: "80%",
    oracle: "Chainlink BNB/USD + Pyth Fallback",
  },
] as const;

const SHOCK_PCTS = [0, -10, -20, -30, -40] as const;

export default function MarketsPage() {
  const { lang, t } = useLanguage();
  const m = t.markets;

  const [liveOracle, setLiveOracle] = useState<number>(600);
  const [collateral, setCollateral] = useState<number>(10);
  const [refPrice, setRefPrice] = useState<number>(600);
  const [targetLtv, setTargetLtv] = useState<number>(60);
  const [hoveredShockIdx, setHoveredShockIdx] = useState<number | null>(null);

  useEffect(() => {
    let alive = true;
    fetch("/api/stats")
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (!alive || !d) return;
        const p = d?.oracle?.priceUsd;
        if (typeof p === "number" && p > 0) {
          setLiveOracle(p);
          setRefPrice(p);
        }
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, []);

  // Institutional Risk Model Calculations
  const risk = useMemo(() => {
    const safeCol = Math.max(0.1, Number.isFinite(collateral) ? collateral : 0.1);
    const safePrice = Math.max(10, Number.isFinite(refPrice) ? refPrice : 10);
    const safeLtv = Math.min(75, Math.max(10, targetLtv));

    const collateralUsd = safeCol * safePrice;
    const maxSafeBorrow = collateralUsd * 0.75;
    const plannedBorrow = collateralUsd * (safeLtv / 100);
    const healthFactor = plannedBorrow > 0 ? (collateralUsd * 0.8) / plannedBorrow : 99;
    const liqPrice = plannedBorrow > 0 ? plannedBorrow / (safeCol * 0.8) : 0;
    const crashBufferPct = safePrice > 0 ? Math.max(0, ((safePrice - liqPrice) / safePrice) * 100) : 0;

    const curve = SHOCK_PCTS.map((shock) => {
      const shockedPrice = safePrice * (1 + shock / 100);
      const hf = plannedBorrow > 0 ? (safeCol * shockedPrice * 0.8) / plannedBorrow : 99;
      return { shock, shockedPrice, hf, liquidatable: hf < 1.0 };
    });

    return { collateralUsd, maxSafeBorrow, plannedBorrow, healthFactor, liqPrice, crashBufferPct, curve };
  }, [collateral, refPrice, targetLtv]);

  // Sensitivity Curve SVG geometry
  const svgW = 520;
  const svgH = 200;
  const padL = 44;
  const padR = 20;
  const padT = 18;
  const padB = 30;
  const chartW = svgW - padL - padR;
  const chartH = svgH - padT - padB;
  const maxHf = Math.max(2.5, ...risk.curve.map((c) => Math.min(4, c.hf)));
  const minHf = 0.4;

  const yForHf = (hf: number) => {
    const clamped = Math.min(maxHf, Math.max(minHf, hf));
    return padT + (1 - (clamped - minHf) / (maxHf - minHf)) * chartH;
  };

  const curvePts = risk.curve.map((c, idx) => ({
    ...c,
    x: padL + (idx / (risk.curve.length - 1)) * chartW,
    y: yForHf(c.hf),
  }));

  const curvePath = curvePts.map((p, i) => `${i === 0 ? "M" : "L"}${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(" ");
  const liqLineY = yForHf(1.0);

  return (
    <div className="flex min-h-screen flex-col">
      <Header />
      <main className="mx-auto w-full max-w-7xl flex-1 space-y-6 px-3 py-4 sm:space-y-10 sm:px-4 sm:py-8">
        {/* Hero Board */}
        <ContentBoard chapter={m.chapter} label={m.label} tone="warm">
          <div className="max-w-3xl space-y-3">
            <h1 className="display text-3xl font-semibold tracking-tight text-fg sm:text-4xl lg:text-5xl">
              {m.title}
            </h1>
            <p className="text-base leading-relaxed text-muted sm:text-[17px]">{m.subtitle}</p>
          </div>
        </ContentBoard>

        {/* Active Live Market Card */}
        <Panel
          tone="warm"
          eyebrow="ERC-7984 CONFIDENTIAL VAULT"
          title={m.activeMarketTitle}
          subtitle={m.activeMarketSub}
          right={<Badge tone="emerald">{m.liveBadge}</Badge>}
        >
          <div className="flex flex-col justify-between gap-6 lg:flex-row lg:items-center">
            <div className="flex items-center gap-4">
              <div className="flex h-14 w-14 items-center justify-center rounded-2xl border border-gold/40 bg-gold/15 text-gold">
                <Layers className="h-7 w-7" />
              </div>
              <div>
                <div className="display text-2xl font-semibold text-fg">cWBNB / cUSDCMock</div>
                <div className="num mt-0.5 text-xs text-muted">
                  OffBookVault · Zama FHEVM · Chain ID 97
                </div>
              </div>
            </div>

            <div className="flex flex-wrap gap-3">
              <motion.span whileTap={{ scale: 0.97 }} transition={APPLE_TAP_SPRING} className="inline-flex">
                <Link
                  href="/app?tab=borrow"
                  className="inline-flex min-h-[44px] items-center gap-2 rounded-full border border-emerald/50 bg-[linear-gradient(180deg,#6ff0bb,#2fc98d)] px-5 py-2 text-sm font-semibold text-[#03140c] shadow-[inset_0_1px_0_rgba(255,255,255,0.55),0_10px_26px_-12px_rgba(62,224,161,0.8)] transition-[filter] hover:brightness-105"
                >
                  {m.borrowInVault} <ArrowRight className="h-4 w-4" />
                </Link>
              </motion.span>
              <Link
                href="/analytics"
                className="inline-flex min-h-[44px] items-center gap-2 rounded-full border border-line bg-panel px-4 py-2 text-sm font-medium text-fg transition-colors hover:border-line-strong"
              >
                <BarChart3 className="h-4 w-4 text-gold" />
                {m.inspectAnalytics}
              </Link>
            </div>
          </div>

          <div className="mt-6 grid grid-cols-2 gap-2.5 sm:gap-3 lg:grid-cols-6">
            {[
              { label: m.maxLtv, value: "75.0%", tone: "text-emerald" },
              { label: m.liqThreshold, value: "80.0%", tone: "text-amber" },
              { label: m.borrowApr, value: "0.00%", tone: "text-fg" },
              { label: m.oraclePrice, value: `$${liveOracle.toFixed(2)}`, tone: "text-gold" },
              { label: m.vaultLiquidity, value: "10,000 cUSDC", tone: "text-fg" },
              { label: m.tokenStandard, value: "ERC-7984", tone: "text-sky" },
            ].map((stat) => (
              <div key={stat.label} className="glass-inner rounded-2xl p-3.5">
                <div className="num text-[11px] uppercase tracking-[0.12em] text-faint">{stat.label}</div>
                <div className={cx("num mt-1.5 text-lg font-semibold tabular-nums", stat.tone)}>{stat.value}</div>
              </div>
            ))}
          </div>
        </Panel>

        {/* Institutional Confidential Position & Risk Planner */}
        <Panel
          eyebrow="INSTITUTIONAL RISK MODELING"
          title={m.plannerTitle}
          subtitle={m.plannerSub}
          right={<Badge tone="gold">{m.plannerBadge}</Badge>}
        >
          <div className="grid gap-6 lg:grid-cols-[1fr_1.15fr]">
            {/* Left: Inputs + What You See vs What Bots See */}
            <div className="space-y-5">
              <div className="grid gap-4 sm:grid-cols-2">
                <label className="block space-y-1.5">
                  <span className="num text-xs font-medium uppercase tracking-[0.12em] text-faint">
                    {m.collateralInput}
                  </span>
                  <input
                    type="number"
                    min={0.1}
                    max={100000}
                    step={0.5}
                    value={collateral}
                    onChange={(e) => setCollateral(Math.max(0.1, Number(e.target.value) || 0.1))}
                    className="num w-full rounded-2xl border border-line bg-panel px-4 py-3 text-base font-semibold tabular-nums text-fg focus:border-line-strong focus:outline-none"
                  />
                </label>

                <label className="block space-y-1.5">
                  <span className="num text-xs font-medium uppercase tracking-[0.12em] text-faint">
                    {m.priceInput}
                  </span>
                  <input
                    type="number"
                    min={50}
                    max={10000}
                    step={10}
                    value={refPrice}
                    onChange={(e) => setRefPrice(Math.max(10, Number(e.target.value) || 10))}
                    className="num w-full rounded-2xl border border-line bg-panel px-4 py-3 text-base font-semibold tabular-nums text-fg focus:border-line-strong focus:outline-none"
                  />
                </label>
              </div>

              {/* Target LTV slider */}
              <div className="rounded-2xl border border-line bg-panel/60 p-4">
                <div className="flex items-center justify-between text-sm">
                  <span className="inline-flex items-center gap-2 font-medium text-fg">
                    <Sliders className="h-4 w-4 text-emerald" />
                    {m.targetLtv}
                  </span>
                  <span className="num text-lg font-semibold tabular-nums text-emerald">{targetLtv}%</span>
                </div>
                <input
                  type="range"
                  min={10}
                  max={75}
                  step={1}
                  value={targetLtv}
                  onChange={(e) => setTargetLtv(Number(e.target.value))}
                  className="mt-3 w-full accent-[#3ee0a1]"
                />
                <div className="num mt-1.5 flex justify-between text-[11px] text-faint">
                  <span>10% (Conservative)</span>
                  <span>50%</span>
                  <span>75% (Max Borrow)</span>
                </div>
              </div>

              {/* Mini Borrower vs Bot Contrast */}
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="glass-inner rounded-2xl border-emerald/25 p-4">
                  <div className="num flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.14em] text-emerald">
                    <Eye className="h-3.5 w-3.5" /> {m.youSee}
                  </div>
                  <div className="num mt-2.5 space-y-1.5 text-xs tabular-nums">
                    <div className="flex justify-between">
                      <span className="text-muted">Collateral</span>
                      <span className="text-fg">{collateral.toFixed(2)} cWBNB</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-muted">Debt</span>
                      <span className="text-fg">${risk.plannedBorrow.toLocaleString(undefined, { maximumFractionDigits: 0 })}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-muted">Liq. Price</span>
                      <span className="text-amber">${risk.liqPrice.toFixed(2)}</span>
                    </div>
                  </div>
                </div>

                <div className="glass-inner rounded-2xl border-crimson/25 p-4">
                  <div className="num flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.14em] text-crimson">
                    <EyeOff className="h-3.5 w-3.5" /> {m.botsSee}
                  </div>
                  <div className="num mt-2.5 space-y-1.5 text-xs">
                    <div className="flex justify-between">
                      <span className="text-muted">Collateral</span>
                      <span className="rounded bg-black/50 px-1.5 py-0.5 text-crimson">0x8f3a…HIDDEN</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-muted">Debt</span>
                      <span className="rounded bg-black/50 px-1.5 py-0.5 text-crimson">0xc41e…HIDDEN</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-muted">Liq. Price</span>
                      <span className="rounded bg-black/50 px-1.5 py-0.5 text-crimson">UNKNOWN</span>
                    </div>
                  </div>
                </div>
              </div>

              <motion.span whileTap={{ scale: 0.97 }} transition={APPLE_TAP_SPRING} className="inline-flex">
                <Link
                  href="/app?tab=borrow"
                  className="inline-flex min-h-[46px] items-center gap-2 rounded-full border border-emerald/50 bg-[linear-gradient(180deg,#6ff0bb,#2fc98d)] px-6 py-2.5 text-sm font-semibold text-[#03140c] shadow-[inset_0_1px_0_rgba(255,255,255,0.55),0_10px_26px_-12px_rgba(62,224,161,0.8)] transition-[filter] hover:brightness-105"
                >
                  {m.openThisPosition} <ArrowRight className="h-4 w-4" />
                </Link>
              </motion.span>
            </div>

            {/* Right: Institutional Metrics + Liquidation Sensitivity Curve SVG */}
            <div className="space-y-4">
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                <div className="glass-inner rounded-2xl p-3.5">
                  <div className="num text-[11px] uppercase tracking-[0.12em] text-faint">{m.metricHealthFactor}</div>
                  <div
                    className={cx(
                      "num mt-1.5 text-2xl font-semibold tabular-nums",
                      risk.healthFactor >= 1.35 ? "text-emerald" : risk.healthFactor >= 1.12 ? "text-amber" : "text-crimson",
                    )}
                  >
                    {risk.healthFactor.toFixed(2)}×
                  </div>
                </div>
                <div className="glass-inner rounded-2xl p-3.5">
                  <div className="num text-[11px] uppercase tracking-[0.12em] text-faint">{m.metricLiqPrice}</div>
                  <div className="num mt-1.5 text-2xl font-semibold tabular-nums text-amber">
                    ${risk.liqPrice.toFixed(2)}
                  </div>
                </div>
                <div className="glass-inner rounded-2xl p-3.5 sm:col-span-2 lg:col-span-1">
                  <div className="num text-[11px] uppercase tracking-[0.12em] text-faint">{m.metricCrashBuffer}</div>
                  <div className="num mt-1.5 text-2xl font-semibold tabular-nums text-sky">
                    -{risk.crashBufferPct.toFixed(1)}%
                  </div>
                </div>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div className="glass-inner flex items-center justify-between rounded-2xl px-4 py-3 text-sm">
                  <span className="text-muted">{m.metricYourBorrow}</span>
                  <span className="num font-semibold tabular-nums text-fg">
                    ${risk.plannedBorrow.toLocaleString(undefined, { maximumFractionDigits: 0 })} cUSDC
                  </span>
                </div>
                <div className="glass-inner flex items-center justify-between rounded-2xl px-4 py-3 text-sm">
                  <span className="text-muted">{m.metricMaxBorrow}</span>
                  <span className="num font-semibold tabular-nums text-emerald">
                    ${risk.maxSafeBorrow.toLocaleString(undefined, { maximumFractionDigits: 0 })} cUSDC
                  </span>
                </div>
              </div>

              {/* Liquidation Sensitivity Curve SVG */}
              <div className="rounded-2xl border border-line bg-panel/60 p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="text-sm font-semibold text-fg">{m.curveTitle}</div>
                    <div className="text-xs text-muted">{m.curveSub}</div>
                  </div>
                </div>

                <svg viewBox={`0 0 ${svgW} ${svgH}`} className="mt-3 h-auto w-full" role="img" aria-label={m.curveTitle}>
                  {/* HF = 1.00 danger threshold line */}
                  <line x1={padL} y1={liqLineY} x2={svgW - padR} y2={liqLineY} stroke="#f87171" strokeWidth="1.5" strokeDasharray="5 4" />
                  <text x={svgW - padR - 4} y={liqLineY - 5} textAnchor="end" fontSize="10" fill="#f87171" className="num">
                    HF 1.00 (80% Blind Liq)
                  </text>

                  {/* Y-axis reference ticks */}
                  {[2.0, 1.5, 1.0, 0.5].map((tick) => {
                    const y = yForHf(tick);
                    return (
                      <text key={tick} x={padL - 8} y={y + 4} textAnchor="end" fontSize="10.5" fill="currentColor" opacity="0.6" className="num">
                        {tick.toFixed(1)}×
                      </text>
                    );
                  })}

                  {/* Sensitivity curve */}
                  <path d={curvePath} fill="none" stroke="#3ee0a1" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />

                  {curvePts.map((pt, idx) => {
                    const active = hoveredShockIdx === idx;
                    const color = pt.liquidatable ? "#f87171" : "#3ee0a1";
                    return (
                      <g
                        key={pt.shock}
                        onMouseEnter={() => setHoveredShockIdx(idx)}
                        onMouseLeave={() => setHoveredShockIdx(null)}
                        className="cursor-pointer"
                      >
                        <circle cx={pt.x} cy={pt.y} r={active ? 9 : 5} fill={color} opacity={active ? 0.25 : 0} />
                        <circle cx={pt.x} cy={pt.y} r={active ? 5 : 3.5} fill={color} stroke="#0b0e14" strokeWidth="1.5" />
                        <text x={pt.x} y={svgH - 8} textAnchor="middle" fontSize="10.5" fill="currentColor" opacity="0.65" className="num">
                          {pt.shock === 0 ? "0%" : `${pt.shock}%`}
                        </text>
                      </g>
                    );
                  })}
                </svg>

                {/* Hover readout */}
                {(() => {
                  const pt = curvePts[hoveredShockIdx ?? 2];
                  return (
                    <div className="num mt-2 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-line bg-panel px-3 py-2 text-xs tabular-nums">
                      <span className="text-muted">
                        BNB {pt.shock === 0 ? "Baseline" : `${pt.shock}%`} (${pt.shockedPrice.toFixed(0)})
                      </span>
                      <span className={cx("inline-flex items-center gap-1.5 font-semibold", pt.liquidatable ? "text-crimson" : "text-emerald")}>
                        {pt.liquidatable ? <ShieldAlert className="h-3.5 w-3.5" /> : <ShieldCheck className="h-3.5 w-3.5" />}
                        HF {pt.hf.toFixed(2)}× · {pt.liquidatable ? (lang === "zh" ? "触发盲化清算" : "Blind Liq. Triggered") : (lang === "zh" ? "保持私密安全" : "Safe & Private")}
                      </span>
                    </div>
                  );
                })()}
              </div>
            </div>
          </div>
        </Panel>

        {/* BNB Chain Mainnet Expansion Markets Table */}
        <Panel
          eyebrow="MULTI-ASSET ARCHITECTURE"
          title={m.roadmapTitle}
          subtitle={m.roadmapSub}
          right={<Badge tone="neutral">{m.roadmapBadge}</Badge>}
        >
          <div className="overflow-x-auto rounded-2xl border border-line">
            <table className="w-full min-w-[680px] text-left text-sm">
              <thead className="border-b border-line bg-panel/70">
                <tr className="num text-xs uppercase tracking-[0.12em] text-faint">
                  <th className="px-4 py-3">{m.colMarket}</th>
                  <th className="px-4 py-3">{m.colCollateral}</th>
                  <th className="px-4 py-3">{m.colMaxLtv}</th>
                  <th className="px-4 py-3">{m.colLiq}</th>
                  <th className="px-4 py-3">{m.colOracle}</th>
                  <th className="px-4 py-3 text-right">{m.colStatus}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {ROADMAP_MARKETS.map((rm) => (
                  <tr key={rm.pair} className="transition-colors hover:bg-panel/45">
                    <td className="display px-4 py-3.5 font-semibold text-fg">{rm.pair}</td>
                    <td className="px-4 py-3.5 text-xs text-muted">
                      {lang === "zh" ? rm.collateralZh : rm.collateral}
                    </td>
                    <td className="num px-4 py-3.5 text-xs font-semibold text-emerald">{rm.maxLtv}</td>
                    <td className="num px-4 py-3.5 text-xs font-semibold text-amber">{rm.liqLine}</td>
                    <td className="px-4 py-3.5 text-xs text-muted">{rm.oracle}</td>
                    <td className="px-4 py-3.5 text-right">
                      <Badge tone="neutral">
                        <Lock className="mr-1 inline h-3 w-3" />
                        {m.roadmapBadge}
                      </Badge>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Panel>
      </main>
      <Footer />
    </div>
  );
}
