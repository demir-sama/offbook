"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import {
  ArrowRight,
  BarChart3,
  BookOpen,
  Building2,
  CheckCircle2,
  Eye,
  EyeOff,
  Landmark,
  Layers,
  Lock,
  Radar,
  ShieldAlert,
  ShieldCheck,
  TrendingUp,
  Wallet,
} from "lucide-react";
import { motion } from "motion/react";
import { APPLE_TAP_SPRING } from "@/lib/motion";
import { ContentBoard, RevealHeadline, RotatingAccentPhrase, StaggerItem } from "./KineticText";
import { useLanguage } from "./LanguageProvider";
import { Badge, Button, cx } from "./ui";
import { CrashSimulator } from "./CrashSimulator";

export interface LiveStats {
  totalEncryptedOps: number;
  uniqueBorrowers: number;
  latestOraclePriceUsd: number | null;
}

const PROBLEM_ICONS = [Radar, Eye, ShieldAlert] as const;
const HOW_ICONS = [Lock, ShieldCheck, EyeOff, CheckCircle2] as const;
const USE_CASE_ICONS = [TrendingUp, Wallet, Landmark, Building2] as const;
const TRUST_ICONS = [BarChart3, Layers, BookOpen, ShieldCheck] as const;

export function useLiveProtocolStats() {
  const [stats, setStats] = useState<LiveStats | null>(null);

  useEffect(() => {
    let alive = true;
    fetch("/api/stats")
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (!alive || !data) return;
        const ops = Number(data?.summary?.totalEncryptedOps ?? data?.totalEncryptedOps ?? 0);
        const borrowers = Number(data?.summary?.uniqueBorrowers ?? data?.uniqueBorrowers ?? 0);
        const price =
          typeof data?.oracle?.priceUsd === "number"
            ? data.oracle.priceUsd
            : typeof data?.latestOraclePriceUsd === "number"
              ? data.latestOraclePriceUsd
              : null;
        setStats({
          totalEncryptedOps: Number.isFinite(ops) ? ops : 0,
          uniqueBorrowers: Number.isFinite(borrowers) ? borrowers : 0,
          latestOraclePriceUsd: price,
        });
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, []);

  return stats;
}

export function HeroBoard({
  onScrollHowItWorks,
  stats,
}: {
  onScrollHowItWorks: () => void;
  stats: LiveStats | null;
}) {
  const { lang, t } = useLanguage();
  const h = t.home;

  return (
    <ContentBoard chapter={h.heroChapter} label={h.heroLabel} tone="warm">
      <div className="max-w-4xl space-y-6">
        <h1 className="display text-4xl font-semibold leading-[1.08] tracking-tight text-fg sm:text-5xl lg:text-[60px]">
          <RevealHeadline key={lang} words={[...h.heroWords]} />{" "}
          <span className="block sm:inline">
            <RotatingAccentPhrase key={lang} phrases={[...h.heroRotating]} />
          </span>
        </h1>

        <p className="max-w-3xl text-base leading-[1.7] text-muted sm:text-[18px]">
          {h.heroBody}
        </p>

        <div className="flex flex-wrap items-center gap-3 pt-1">
          <motion.span whileTap={{ scale: 0.97 }} transition={APPLE_TAP_SPRING} className="inline-flex">
            <Link
              href="/app"
              className="group inline-flex min-h-[52px] items-center gap-2.5 rounded-full border border-emerald/50 bg-[linear-gradient(180deg,#6ff0bb,#2fc98d)] px-7 py-3 text-base font-semibold text-[#03140c] shadow-[inset_0_1px_0_rgba(255,255,255,0.55),0_14px_34px_-14px_rgba(62,224,161,0.75)] transition-[filter] hover:brightness-105"
            >
              {t.nav.openApp}
              <ArrowRight className="h-5 w-5 transition-transform duration-300 ease-[var(--apple-ease)] group-hover:translate-x-0.5" />
            </Link>
          </motion.span>
          <Button size="lg" variant="secondary" onClick={onScrollHowItWorks}>
            {h.seeHowItWorks}
          </Button>
          <Link
            href="/markets"
            className="inline-flex min-h-[52px] items-center gap-2 rounded-full border border-line bg-panel/70 px-5 py-3 text-sm font-medium text-fg transition-colors hover:border-line-strong sm:text-base"
          >
            {h.exploreMarkets}
          </Link>
        </div>
      </div>

      {/* 3 Pillars */}
      <div className="mt-8 grid gap-4 md:grid-cols-3">
        {h.pillars.map((p, idx) => (
          <StaggerItem key={p.title} index={idx}>
            <div className="glass-inner h-full rounded-2xl p-5">
              <div className={cx("display text-lg font-semibold", p.accent)}>{p.title}</div>
              <p className="mt-2 text-sm leading-relaxed text-muted sm:text-[15px]">{p.body}</p>
            </div>
          </StaggerItem>
        ))}
      </div>

      {/* Live Protocol Pulse Strip */}
      <div className="mt-6 rounded-2xl border border-line bg-panel/65 p-4 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line pb-3">
          <div className="num flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.14em] text-emerald">
            <span className="h-2 w-2 rounded-full bg-emerald shadow-[0_0_8px_var(--emerald)]" />
            {h.liveTelemetry}
          </div>
          <div className="flex flex-wrap items-center gap-4 text-xs font-medium">
            <Link href="/analytics" className="inline-flex items-center gap-1 text-gold hover:underline">
              {h.viewLiveAnalytics} <ArrowRight className="h-3.5 w-3.5" />
            </Link>
            <Link href="/markets" className="inline-flex items-center gap-1 text-emerald hover:underline">
              {h.viewMarkets} <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
        </div>

        <div className="mt-4 grid grid-cols-2 gap-4 sm:grid-cols-4">
          <div>
            <div className="num text-[11px] uppercase tracking-[0.12em] text-faint">{h.encryptedOps}</div>
            <div className="num mt-1 text-2xl font-semibold tabular-nums text-fg">
              {stats ? stats.totalEncryptedOps : "—"}
            </div>
          </div>
          <div>
            <div className="num text-[11px] uppercase tracking-[0.12em] text-faint">{h.activeVaults}</div>
            <div className="num mt-1 text-2xl font-semibold tabular-nums text-gold">
              {stats ? stats.uniqueBorrowers : "—"}
            </div>
          </div>
          <div>
            <div className="num text-[11px] uppercase tracking-[0.12em] text-faint">{h.liveBnbOracle}</div>
            <div className="num mt-1 text-2xl font-semibold tabular-nums text-fg">
              {stats?.latestOraclePriceUsd ? `$${stats.latestOraclePriceUsd.toFixed(2)}` : "$600.00"}
            </div>
          </div>
          <div>
            <div className="num text-[11px] uppercase tracking-[0.12em] text-faint">{h.plaintextLeaked}</div>
            <div className="num mt-1 text-2xl font-semibold tabular-nums text-emerald">0 Bytes</div>
          </div>
        </div>
      </div>
    </ContentBoard>
  );
}

export function ProblemBoard() {
  const { t } = useLanguage();
  const h = t.home;

  return (
    <ContentBoard chapter={h.problemChapter} label={h.problemLabel} tone="smoked">
      <div className="max-w-3xl space-y-3">
        <h2 className="display text-3xl font-semibold tracking-tight text-fg sm:text-4xl">
          {h.problemTitle}
        </h2>
        <p className="text-base leading-[1.7] text-muted sm:text-[17px]">{h.problemBody}</p>
      </div>

      <div className="mt-7 grid gap-4 md:grid-cols-3">
        {h.problemCards.map((card, idx) => {
          const Icon = PROBLEM_ICONS[idx] ?? Radar;
          return (
            <StaggerItem key={card.tag} index={idx}>
              <div className="glass-inner glass-lift flex h-full flex-col rounded-2xl p-5 sm:p-6">
                <div className="flex items-center justify-between gap-2">
                  <span className="num text-xs font-semibold uppercase tracking-[0.14em] text-crimson">
                    {card.tag}
                  </span>
                  <Icon className="h-5 w-5 text-crimson" />
                </div>
                <h3 className="display mt-3 text-xl font-semibold text-fg">{card.title}</h3>
                <p className="mt-2.5 text-sm leading-[1.7] text-muted sm:text-[15px]">{card.body}</p>
              </div>
            </StaggerItem>
          );
        })}
      </div>
    </ContentBoard>
  );
}

export function HowItWorksBoard() {
  const { t } = useLanguage();
  const h = t.home;

  return (
    <div id="how-it-works">
      <ContentBoard chapter={h.howChapter} label={h.howLabel}>
        <div className="max-w-3xl space-y-3">
          <h2 className="display text-3xl font-semibold tracking-tight text-fg sm:text-4xl">
            {h.howTitle}
          </h2>
          <p className="text-base leading-[1.7] text-muted sm:text-[17px]">{h.howBody}</p>
        </div>

        <div className="mt-7 grid gap-5 md:grid-cols-2">
          {h.howSteps.map((step, idx) => {
            const Icon = HOW_ICONS[idx] ?? Lock;
            return (
              <StaggerItem key={step.num} index={idx}>
                <div className="glass-inner glass-lift flex h-full flex-col justify-between rounded-[22px] p-5 sm:p-6">
                  <div>
                    <div className="flex items-center justify-between">
                      <span className="num inline-flex h-9 w-9 items-center justify-center rounded-xl border border-gold/35 bg-gold/10 text-sm font-semibold text-gold">
                        {step.num}
                      </span>
                      <Icon className="h-5 w-5 text-emerald" />
                    </div>
                    <h3 className="display mt-4 text-xl font-semibold text-fg">{step.title}</h3>
                    <p className="mt-2.5 text-sm leading-[1.7] text-muted sm:text-[15px]">{step.body}</p>
                  </div>

                  <div className="mt-5 rounded-xl border border-line bg-panel/70 p-3.5">
                    <div className="num text-[11px] font-semibold uppercase tracking-[0.14em] text-faint">
                      {step.visualTitle}
                    </div>
                    <div className="mt-2 space-y-1.5 text-xs sm:text-sm">
                      {step.rows.map((r) => (
                        <div key={r.label} className="flex items-center justify-between gap-2">
                          <span className="text-muted">{r.label}</span>
                          <span className={cx("num font-medium", r.tone)}>{r.value}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              </StaggerItem>
            );
          })}
        </div>

        {/* Interactive BNB Crash Simulator */}
        <CrashSimulator />
      </ContentBoard>
    </div>
  );
}

export function UseCasesBoard() {
  const { t } = useLanguage();
  const h = t.home;

  return (
    <ContentBoard chapter={h.useCasesChapter} label={h.useCasesLabel} tone="warm">
      <div className="max-w-3xl space-y-3">
        <h2 className="display text-3xl font-semibold tracking-tight text-fg sm:text-4xl">
          {h.useCasesTitle}
        </h2>
        <p className="text-base leading-[1.7] text-muted sm:text-[17px]">{h.useCasesBody}</p>
      </div>

      <div className="mt-7 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {h.useCases.map((uc, idx) => {
          const Icon = USE_CASE_ICONS[idx] ?? TrendingUp;
          return (
            <StaggerItem key={uc.title} index={idx}>
              <div className="glass-inner glass-lift flex h-full flex-col justify-between rounded-2xl p-5">
                <div>
                  <div className="flex items-center justify-between">
                    <Badge tone={idx % 2 === 0 ? "emerald" : "gold"}>{uc.tag}</Badge>
                    <Icon className="h-5 w-5 text-muted" />
                  </div>
                  <h3 className="display mt-4 text-lg font-semibold text-fg">{uc.title}</h3>
                  <p className="mt-2 text-sm leading-[1.65] text-muted">{uc.body}</p>
                </div>
                <div className="num mt-4 border-t border-line pt-3 text-xs font-semibold text-emerald">
                  {uc.metric}
                </div>
              </div>
            </StaggerItem>
          );
        })}
      </div>
    </ContentBoard>
  );
}

export function TrustExploreBoard({ stats }: { stats: LiveStats | null }) {
  const { t } = useLanguage();
  const h = t.home;

  return (
    <ContentBoard chapter={h.trustChapter} label={h.trustLabel}>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="max-w-3xl space-y-3">
          <h2 className="display text-3xl font-semibold tracking-tight text-fg sm:text-4xl">
            {h.trustTitle}
          </h2>
          <p className="text-base leading-[1.7] text-muted sm:text-[17px]">{h.trustBody}</p>
        </div>
        {stats && (
          <Badge tone="emerald">
            {stats.totalEncryptedOps} {h.encryptedOps} · 0 Bytes Leaked
          </Badge>
        )}
      </div>

      <div className="mt-7 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {h.trustCards.map((card, idx) => {
          const Icon = TRUST_ICONS[idx] ?? ShieldCheck;
          return (
            <StaggerItem key={card.href} index={idx}>
              <Link
                href={card.href}
                className="glass-inner glass-lift group flex h-full flex-col justify-between rounded-2xl p-5 transition-colors hover:border-line-strong"
              >
                <div>
                  <div className="flex items-center justify-between">
                    <span className="num text-xs font-semibold uppercase tracking-[0.14em] text-faint">
                      {card.eyebrow}
                    </span>
                    <Icon className="h-5 w-5 text-gold" />
                  </div>
                  <h3 className="display mt-3 text-lg font-semibold text-fg">{card.title}</h3>
                  <p className="mt-2 text-sm leading-relaxed text-muted">{card.body}</p>
                </div>
                <div className="mt-4 inline-flex items-center gap-1.5 text-sm font-semibold text-emerald">
                  <span>{card.eyebrow}</span>
                  <ArrowRight className="h-4 w-4 transition-transform duration-300 ease-[var(--apple-ease)] group-hover:translate-x-1" />
                </div>
              </Link>
            </StaggerItem>
          );
        })}
      </div>
    </ContentBoard>
  );
}
