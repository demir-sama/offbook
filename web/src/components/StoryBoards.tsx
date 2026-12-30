"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import {
  ArrowRight,
  BarChart3,
  BookOpen,
  CheckCircle2,
  EyeOff,
  Layers,
  Lock,
  ShieldCheck,
} from "lucide-react";
import { motion } from "motion/react";
import { APPLE_TAP_SPRING } from "@/lib/motion";
import { ContentBoard, RevealHeadline, RotatingAccentPhrase, StaggerItem } from "./KineticText";
import { useLanguage } from "./LanguageProvider";
import { Badge, Button, cx } from "./ui";
import { CrashSimulator } from "./CrashSimulator";
import { HeroSplitLedger3D } from "./HeroSplitLedger3D";

export interface LiveStats {
  totalEncryptedOps: number;
  uniqueBorrowers: number;
  latestOraclePriceUsd: number | null;
}

const HOW_ICONS = [Lock, ShieldCheck, EyeOff, CheckCircle2] as const;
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
}: {
  onScrollHowItWorks: () => void;
}) {
  const { lang, t } = useLanguage();
  const h = t.home;

  return (
    <ContentBoard chapter={h.heroChapter} label={h.heroLabel} tone="warm">
      <div className="grid grid-cols-1 items-center gap-4 sm:gap-6 lg:grid-cols-[minmax(0,1.18fr)_minmax(360px,0.82fr)] lg:gap-8">
        <div className="order-2 space-y-4 sm:space-y-6 lg:order-1">
          <h1 className="display text-[1.75rem] font-semibold leading-[1.12] tracking-tight text-fg sm:text-5xl sm:leading-[1.06] lg:text-[54px] xl:text-[58px]">
            <RevealHeadline key={lang} words={[...h.heroWords]} />{" "}
            <span className="block sm:inline">
              <RotatingAccentPhrase key={lang} phrases={[...h.heroRotating]} />
            </span>
          </h1>

          <p className="max-w-2xl text-[14px] leading-[1.6] text-muted sm:text-[17px] sm:leading-[1.7]">
            {h.heroBody}
          </p>

          <div className="grid grid-cols-2 gap-2.5 pt-0.5 sm:flex sm:flex-wrap sm:items-center sm:gap-3 sm:pt-1">
            <motion.span whileTap={{ scale: 0.97 }} transition={APPLE_TAP_SPRING} className="col-span-2 flex sm:inline-flex">
              <Link
                href="/app"
                className="group inline-flex min-h-[50px] w-full items-center justify-center gap-2.5 rounded-full border border-emerald/50 bg-[linear-gradient(180deg,#6ff0bb,#2fc98d)] px-7 py-3 text-base font-semibold text-[#03140c] sm:min-h-[52px] sm:w-auto shadow-[inset_0_1px_0_rgba(255,255,255,0.55),0_14px_34px_-14px_rgba(62,224,161,0.75)] transition-[filter] hover:brightness-105"
              >
                {t.nav.openApp}
                <ArrowRight className="h-5 w-5 transition-transform duration-300 ease-[var(--apple-ease)] group-hover:translate-x-0.5" />
              </Link>
            </motion.span>
            <Button size="lg" variant="secondary" onClick={onScrollHowItWorks} className="w-full justify-center whitespace-nowrap !px-3 !text-[13px] sm:w-auto sm:!px-6 sm:!text-base">
              {h.seeHowItWorks}
            </Button>
            <Link
              href="/markets"
              className="inline-flex min-h-[50px] w-full items-center justify-center gap-2 whitespace-nowrap rounded-full border border-line bg-panel/70 px-3 py-3 text-[13px] font-medium text-fg transition-colors hover:border-linestrong sm:min-h-[52px] sm:w-auto sm:px-5 sm:text-base"
            >
              {h.exploreMarkets}
            </Link>
          </div>
        </div>

        <div className="order-1 relative flex min-w-0 items-center justify-center lg:order-2">
          <HeroSplitLedger3D />
        </div>
      </div>

      {/* 3 Plain-Language Pillars */}
      <div className="mt-6 grid gap-3 sm:mt-8 sm:gap-4 md:grid-cols-3">
        {h.pillars.map((p, idx) => (
          <StaggerItem key={p.title} index={idx}>
            <div className="glass-inner h-full rounded-2xl p-4 sm:p-5">
              <div className={cx("display text-lg font-semibold", p.accent)}>{p.title}</div>
              <p className="mt-2 text-sm leading-relaxed text-muted sm:text-[15px]">{p.body}</p>
            </div>
          </StaggerItem>
        ))}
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

        <div className="mt-6 grid gap-3.5 sm:mt-7 sm:gap-5 md:grid-cols-2">
          {h.howSteps.map((step, idx) => {
            const Icon = HOW_ICONS[idx] ?? Lock;
            return (
              <StaggerItem key={step.num} index={idx}>
                <div className="glass-inner glass-lift flex h-full flex-col justify-between rounded-[22px] p-4 sm:p-6">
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

export function TrustExploreBoard({ stats }: { stats: LiveStats | null }) {
  const { lang, t } = useLanguage();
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
            {stats.totalEncryptedOps} {h.encryptedOps} · {lang === "zh" ? "0 字节泄露" : "0 Bytes Exposed"}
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
                className="glass-inner glass-lift group flex h-full flex-col justify-between rounded-2xl p-5 transition-colors hover:border-linestrong"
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
