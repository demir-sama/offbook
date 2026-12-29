"use client";

import Link from "next/link";
import { ArrowUpRight, CheckCircle2, Globe2, Lock, Percent } from "lucide-react";
import { StaggerItem } from "./KineticText";
import { useLanguage } from "./LanguageProvider";
import type { LiveStats } from "./StoryBoards";
import { cx } from "./ui";

const COPY = {
  en: {
    ariaLabel: "Live trust and privacy highlights",
    items: [
      {
        id: "exposed",
        value: "0 Bytes Exposed",
        caption: "Your balances stay private",
        tone: "text-emerald",
        dot: "bg-emerald",
        icon: Lock,
        href: null,
      },
      {
        id: "network",
        value: "Live on BNB Chain",
        captionDefault: "Verified testnet contracts",
        captionWithOps: (ops: number) => `${ops.toLocaleString("en-US")} private actions verified`,
        tone: "text-fg",
        dot: "bg-gold",
        icon: Globe2,
        href: "/analytics",
      },
      {
        id: "power",
        value: "75% Borrowing Power",
        caption: "Keep holding your BNB",
        tone: "text-gold",
        dot: "bg-gold",
        icon: Percent,
        href: "/markets",
      },
      {
        id: "tests",
        value: "33/33 Privacy Tests Passed",
        caption: "Automated FHE test suite",
        tone: "text-emerald",
        dot: "bg-emerald",
        icon: CheckCircle2,
        href: "/security",
      },
    ],
  },
  zh: {
    ariaLabel: "实时信任与隐私保障",
    items: [
      {
        id: "exposed",
        value: "0 字节公开暴露",
        caption: "你的余额与借款全程保密",
        tone: "text-emerald",
        dot: "bg-emerald",
        icon: Lock,
        href: null,
      },
      {
        id: "network",
        value: "BNB Chain 实时运行",
        captionDefault: "已公开验证的测试网合约",
        captionWithOps: (ops: number) => `已验证 ${ops.toLocaleString("en-US")} 笔私密操作`,
        tone: "text-fg",
        dot: "bg-gold",
        icon: Globe2,
        href: "/analytics",
      },
      {
        id: "power",
        value: "最高 75% 借款额度",
        caption: "无需卖出你的 BNB",
        tone: "text-gold",
        dot: "bg-gold",
        icon: Percent,
        href: "/markets",
      },
      {
        id: "tests",
        value: "33/33 隐私测试通过",
        caption: "自动化 FHE 隐私测试套件",
        tone: "text-emerald",
        dot: "bg-emerald",
        icon: CheckCircle2,
        href: "/security",
      },
    ],
  },
} as const;

/**
 * Institutional Live Trust & Proof Bar placed directly below the Hero.
 * 4 sleek liquid-glass metric pills with live /api/stats enrichment and graceful SSR defaults.
 */
export function TrustProofStrip({ stats }: { stats: LiveStats | null }) {
  const { lang } = useLanguage();
  const c = COPY[lang];

  return (
    <section aria-label={c.ariaLabel} className="grid grid-cols-2 gap-2.5 sm:gap-4 lg:grid-cols-4">
      {c.items.map((item, idx) => {
        const Icon = item.icon;
        const caption =
          item.id === "network" && stats && stats.totalEncryptedOps > 0
            ? item.captionWithOps(stats.totalEncryptedOps)
            : "captionDefault" in item
              ? item.captionDefault
              : item.caption;

        const inner = (
          <div
            className={cx(
              "glass glass-lift group flex h-full flex-col items-start justify-between gap-2.5 rounded-[20px] p-3.5 transition-colors sm:flex-row sm:gap-3 sm:rounded-[22px] sm:p-4",
              item.href && "hover:border-linestrong",
            )}
          >
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <span className={cx("h-2 w-2 shrink-0 rounded-full", item.dot)} />
                <span className={cx("display text-[13px] font-semibold leading-snug tracking-tight sm:truncate sm:text-base", item.tone)}>
                  {item.value}
                </span>
              </div>
              <p className="mt-1 text-[11.5px] leading-snug text-muted sm:mt-1.5 sm:text-[13px] sm:leading-relaxed">
                {caption}
              </p>
            </div>
            <div className="hidden h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-line bg-panel/70 text-muted transition-colors group-hover:border-linestrong group-hover:text-fg sm:flex">
              {item.href ? (
                <ArrowUpRight className="h-4 w-4 transition-transform duration-300 ease-[var(--apple-ease)] group-hover:-translate-y-0.5 group-hover:translate-x-0.5" />
              ) : (
                <Icon className="h-4 w-4 text-emerald" />
              )}
            </div>
          </div>
        );

        return (
          <StaggerItem key={item.id} index={idx}>
            {item.href ? (
              <Link href={item.href} className="block h-full">
                {inner}
              </Link>
            ) : (
              inner
            )}
          </StaggerItem>
        );
      })}
    </section>
  );
}
