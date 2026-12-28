"use client";

import { useState } from "react";
import Link from "next/link";
import { motion, useSpring, useTransform } from "motion/react";
import { APPLE_SPRING, APPLE_TAP_SPRING, usePrefersReducedMotion } from "@/lib/motion";
import { ScrollScaleVisual } from "./KineticText";
import { ArrowRight, Eye, EyeOff, TrendingDown } from "lucide-react";

const COLLATERAL_BNB = 2;
const DEBT_USD = 800;
const START_PRICE = 600;
const MIN_PRICE = 360;
const LIQ_PRICE = DEBT_USD / (COLLATERAL_BNB * 0.8); // $500

const PRESETS = [
  { price: 600, label: "$600 Healthy" },
  { price: 540, label: "$540 (-10%)" },
  { price: 450, label: "$450 (-25%)" },
  { price: 390, label: "$390 (-35%)" },
] as const;

function AnimatedNumber({ value, digits = 1, prefix = "", suffix = "" }: { value: number; digits?: number; prefix?: string; suffix?: string }) {
  const reduce = usePrefersReducedMotion();
  const spring = useSpring(value, APPLE_SPRING);
  spring.set(value);
  const text = useTransform(spring, (v) => prefix + v.toFixed(digits) + suffix);
  return <motion.span>{reduce ? prefix + value.toFixed(digits) + suffix : text}</motion.span>;
}

function SimGauge({ ltv }: { ltv: number }) {
  const pct = Math.max(0, Math.min(100, ltv));
  const color = ltv > 80 ? "var(--crimson)" : ltv > 75 ? "var(--amber)" : "var(--emerald)";
  const R = 78;
  const C = Math.PI * R;
  const dash = (pct / 100) * C;
  const angle = (p: number) => Math.PI - (p / 100) * Math.PI;
  const tick = (p: number) => {
    const a = angle(p);
    return {
      x1: 100 + Math.cos(a) * (R - 10),
      y1: 96 - Math.sin(a) * (R - 10),
      x2: 100 + Math.cos(a) * (R + 8),
      y2: 96 - Math.sin(a) * (R + 8),
    };
  };
  return (
    <div className="relative mx-auto w-full max-w-[280px]">
      <svg viewBox="0 0 200 112" className="w-full" role="img" aria-label={"Simulated LTV " + ltv.toFixed(1) + "%"}>
        <path d="M22 96 A78 78 0 0 1 178 96" fill="none" stroke="var(--gauge-track)" strokeWidth="11" strokeLinecap="round" />
        <motion.path
          d="M22 96 A78 78 0 0 1 178 96"
          fill="none"
          stroke={color}
          strokeWidth="11"
          strokeLinecap="round"
          strokeDasharray={C}
          initial={false}
          animate={{ strokeDashoffset: C - dash }}
          transition={APPLE_SPRING}
          style={{ filter: `drop-shadow(0 0 6px ${color})` }}
        />
        <line {...tick(75)} stroke="var(--amber)" strokeWidth="2" strokeLinecap="round" />
        <line {...tick(80)} stroke="var(--crimson)" strokeWidth="2" strokeLinecap="round" />
        <text x="22" y="110" fill="var(--faint)" fontSize="9" fontFamily="var(--font-jetbrains-mono)">0%</text>
        <text x="178" y="110" fill="var(--faint)" fontSize="9" textAnchor="end" fontFamily="var(--font-jetbrains-mono)">100%</text>
      </svg>
      <div className="pointer-events-none absolute inset-x-0 bottom-3 text-center">
        <div className="text-xs uppercase tracking-[0.16em] text-faint">Your LTV</div>
        <div className="num text-3xl font-semibold" style={{ color }}>
          <AnimatedNumber value={ltv} suffix="%" />
        </div>
      </div>
    </div>
  );
}

function RedactedRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-center justify-between gap-3 text-sm sm:text-[15px]">
      <span className="text-muted">{label}</span>
      <span className="flex items-center gap-2">
        <span className="redacted w-14" aria-hidden="true" />
        <span className="num text-xs font-semibold tracking-[0.12em] text-faint">{value}</span>
      </span>
    </div>
  );
}

export function CrashSimulator() {
  const [price, setPrice] = useState(START_PRICE);
  const reduce = usePrefersReducedMotion();

  const collateralUsd = COLLATERAL_BNB * price;
  const ltv = (DEBT_USD / collateralUsd) * 100;
  const dropPct = ((START_PRICE - price) / START_PRICE) * 100;
  const liquidatable = price < LIQ_PRICE;
  const status = liquidatable
    ? { label: "Liquidatable · over 80%", tone: "text-crimson", note: "A blind check would now answer YES. Only that yes/no leaves the vault." }
    : ltv > 75
      ? { label: "Caution · above 75% borrow limit", tone: "text-amber", note: "New borrows are blocked, but the vault is still safe from liquidation." }
      : { label: "Healthy · comfortably safe", tone: "text-emerald", note: "Well below the 75% borrow limit and the 80% liquidation line." };

  const sliderPct = ((START_PRICE - price) / (START_PRICE - MIN_PRICE)) * 100;

  return (
    <ScrollScaleVisual className="mt-7"><div id="crash-simulator" className="crash-sim glass-lift rounded-[24px] border border-gold/30 bg-gold/[0.05] p-5 sm:p-7">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-xl border border-gold/35 bg-gold/15 text-gold">
            <TrendingDown className="h-5 w-5" />
          </div>
          <div>
            <div className="num text-xs font-semibold uppercase tracking-[0.14em] text-gold">Interactive Simulator · No wallet needed</div>
            <h3 className="display text-xl font-semibold text-fg sm:text-2xl">What happens if BNB crashes?</h3>
          </div>
        </div>
        <Link
          href="/app?tab=liquidation"
          className="glass-btn-secondary inline-flex min-h-[40px] items-center gap-2 rounded-full border px-4 py-2 text-sm font-medium text-fg transition-colors hover:border-linestrong"
        >
          Test this live in the app <ArrowRight className="h-4 w-4" />
        </Link>
      </div>

      <p className="mt-4 max-w-3xl text-[15px] leading-[1.7] text-muted sm:text-[16px]">
        Imagine you deposited <strong className="text-fg">2 BNB</strong> and borrowed <strong className="text-fg">$800</strong>.
        Drag the BNB price down and watch your own view update in real time, while the bot scanner on the right stays blind.
      </p>

      {/* Slider + presets */}
      <div className="glass-inset mt-5 rounded-2xl p-4 sm:p-5">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <label htmlFor="crash-price" className="text-sm font-medium text-fg sm:text-[15px]">BNB market price</label>
          <div className="num text-3xl font-semibold text-fg sm:text-4xl">
            ${price}
            <span className="ml-2 text-sm font-medium text-muted">{dropPct > 0 ? "-" + dropPct.toFixed(0) + "%" : "start"}</span>
          </div>
        </div>
        <input
          id="crash-price"
          type="range"
          min={MIN_PRICE}
          max={START_PRICE}
          step={1}
          value={START_PRICE + MIN_PRICE - price}
          onChange={(e) => setPrice(START_PRICE + MIN_PRICE - Number(e.target.value))}
          aria-valuetext={"$" + price + " per BNB"}
          className="crash-slider mt-4 w-full"
          style={{ ["--fill" as string]: sliderPct + "%" }}
        />
        <div className="num mt-1.5 flex justify-between gap-2 whitespace-nowrap text-[11px] text-faint sm:text-xs">
          <span>$600</span>
          <span className="text-crimson">Liq. line $500</span>
          <span>$360</span>
        </div>
        <div className="mt-4 flex flex-wrap gap-2">
          {PRESETS.map((p) => {
            const active = price === p.price;
            return (
              <motion.button
                key={p.price}
                type="button"
                onClick={() => setPrice(p.price)}
                aria-pressed={active}
                whileTap={{ scale: 0.97 }}
                transition={APPLE_TAP_SPRING}
                className={
                  "num relative min-h-[40px] rounded-full border px-3.5 py-1.5 text-sm font-medium transition-colors " +
                  (active ? "border-gold/60 text-fg" : "border-line text-muted hover:border-linestrong hover:text-fg")
                }
              >
                {active && (
                  <motion.span
                    layoutId="crash-preset-pill"
                    transition={reduce ? { duration: 0 } : APPLE_SPRING}
                    className="glass-pill-active absolute inset-0 rounded-full"
                  />
                )}
                <span className="relative z-10">{p.label}</span>
              </motion.button>
            );
          })}
        </div>
      </div>

      <div className="mt-5 grid gap-4 lg:grid-cols-2">
        {/* What you see */}
        <div className="glass-warm glass-lift rounded-[22px] border border-line p-5 sm:p-6">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2 text-fg">
              <Eye className="h-5 w-5 text-gold" />
              <span className="display text-lg font-semibold">What You See</span>
            </div>
            <span className="num rounded-full border border-gold/35 bg-gold/10 px-2.5 py-0.5 text-[11px] font-semibold uppercase tracking-[0.12em] text-gold">Private</span>
          </div>
          <div className="mt-4">
            <SimGauge ltv={ltv} />
          </div>
          <div className="mt-3 space-y-2.5">
            <div className="flex items-center justify-between gap-3 text-sm sm:text-[15px]">
              <span className="text-muted">Collateral</span>
              <span className="num font-medium text-fg">2.00 BNB · <AnimatedNumber value={collateralUsd} digits={0} prefix="$" /></span>
            </div>
            <div className="flex items-center justify-between gap-3 text-sm sm:text-[15px]">
              <span className="text-muted">Debt</span>
              <span className="num font-medium text-fg">$800.00</span>
            </div>
            <div className="flex items-center justify-between gap-3 text-sm sm:text-[15px]">
              <span className="text-muted">Liquidation price</span>
              <span className="num font-medium text-fg">$500.00</span>
            </div>
            <div className="flex items-center justify-between gap-3 text-sm sm:text-[15px]">
              <span className="text-muted">Status</span>
              <motion.span key={status.label} initial={reduce ? false : { opacity: 0, y: 4 }} animate={{ opacity: 1, y: 0 }} className={"text-right font-semibold " + status.tone}>
                {status.label}
              </motion.span>
            </div>
          </div>
          <p className="mt-3 text-sm leading-relaxed text-muted">{status.note}</p>
        </div>

        {/* What bots see */}
        <div className="glass-smoked glass-lift relative overflow-hidden rounded-[22px] border border-line p-5 sm:p-6">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2 text-fg">
              <EyeOff className="h-5 w-5 text-sky" />
              <span className="display text-lg font-semibold">What Bots See</span>
            </div>
            <span className="num inline-flex items-center gap-1.5 rounded-full border border-sky/30 bg-sky/10 px-2.5 py-0.5 text-[11px] font-semibold uppercase tracking-[0.12em] text-sky">
              <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-sky" /> Watching
            </span>
          </div>

          <div className="mt-5 space-y-3">
            <RedactedRow label="Collateral" value="ENCRYPTED" />
            <RedactedRow label="Debt" value="ENCRYPTED" />
            <RedactedRow label="Current LTV" value="HIDDEN" />
            <RedactedRow label="Distance to Liq" value="UNKNOWN" />
            <div className="flex items-center justify-between gap-3 text-sm sm:text-[15px]">
              <span className="text-muted">Public BNB price</span>
              <span className="num font-medium text-fg">${price}</span>
            </div>
          </div>

          <div className="mt-5 rounded-2xl border border-line p-4">
            <div className="num text-xs font-semibold uppercase tracking-[0.14em] text-faint">Blind liquidation check</div>
            <motion.div
              key={liquidatable ? "true" : "none"}
              initial={reduce ? false : { opacity: 0, scale: 0.96 }}
              animate={{ opacity: 1, scale: 1 }}
              transition={{ type: "spring", stiffness: 320, damping: 24 }}
              className={
                "num mt-2.5 inline-flex items-center gap-2 rounded-xl border px-3.5 py-2 text-sm font-semibold tracking-[0.06em] " +
                (liquidatable
                  ? "border-crimson/60 bg-crimson/15 text-crimson shadow-[0_0_24px_rgba(255,107,118,0.35)]"
                  : "border-line bg-panel text-muted")
              }
            >
              {liquidatable ? (
                <>
                  <span className="h-2 w-2 animate-pulse rounded-full bg-crimson" />
                  BLIND CHECK: TRUE (LIQUIDATABLE)
                </>
              ) : (
                <>NOT REQUESTED · NOTHING REVEALED</>
              )}
            </motion.div>
            <p className="mt-3 text-sm leading-relaxed text-muted">
              {liquidatable
                ? "Below $500 the check reveals one bit: TRUE. Collateral, debt and LTV stay redacted."
                : "At $600, $540 or $510 bots still cannot tell how close this vault is to danger."}
            </p>
          </div>
        </div>
      </div>
    </div>
    </ScrollScaleVisual>
  );
}