"use client";

import { useState } from "react";
import Link from "next/link";
import { AnimatePresence, motion } from "motion/react";
import {
  AlertTriangle,
  ArrowRight,
  Eye,
  EyeOff,
  Lock,
  ShieldCheck,
  ShieldOff,
} from "lucide-react";
import { APPLE_EASE, APPLE_SPRING, APPLE_TAP_SPRING, usePrefersReducedMotion } from "@/lib/motion";
import { ContentBoard } from "./KineticText";
import { useLanguage } from "./LanguageProvider";
import { useSound } from "./SoundProvider";
import { cx } from "./ui";

type LensMode = "public" | "private";

const COPY = {
  en: {
    chapter: "[02]",
    label: "See The Difference",
    title: "What a stranger sees when they look up your loan.",
    subtitle:
      "Most crypto loans post your exact balances and danger price on a public scoreboard. Flip the switch below to compare a regular crypto loan with an OffBook private loan.",
    tabs: {
      public: "Regular Crypto Loan",
      private: "OffBook Private Loan",
    },
    publicView: {
      eyebrow: "Public Blockchain View · Visible to Anyone",
      badge: "EXPOSED TO BOTS",
      summaryTitle: "Everyone can read your loan.",
      summaryBody:
        "Trading bots and wallet trackers monitor these numbers 24/7. When the market dips, they know the exact price that forces your BNB to be sold.",
      rows: [
        { label: "Collateral", value: "10 BNB ($6,000)", note: "Visible to everyone" },
        { label: "Borrowed", value: "$3,600 USDC", note: "Visible to everyone" },
        { label: "Liquidation Price", value: "$450", note: "Exact trigger exposed" },
        { label: "Status", value: "Easy target for bots", note: "High risk of being hunted" },
      ],
      takeawayTitle: "Why this hurts everyday borrowers",
      takeawayBody:
        "Just like you wouldn't tape your bank loan and credit limit to your front door, broadcasting your exact liquidation price invites automated bots to trade against you.",
    },
    privateView: {
      eyebrow: "OffBook Private Vault · Encrypted in Your Browser",
      badge: "PROTECTED",
      summaryTitle: "Only you can unlock your numbers.",
      summaryBody:
        "Your deposit, loan size, and safety margin are scrambled before anything touches the blockchain. Strangers and bots see locked shields, never your balance.",
      rows: [
        { label: "Collateral", value: "Private (Only you can see)", note: "Locked onchain" },
        { label: "Borrowed", value: "Private (Only you can see)", note: "Locked onchain" },
        { label: "Liquidation Price", value: "Hidden from bots", note: "Zero public target" },
        { label: "Status", value: "Protected, and only you hold the view key", note: "100% self-custodial" },
      ],
      takeawayTitle: "Private like a bank, owned like cash",
      takeawayBody:
        "You keep full custody of your BNB in your own wallet, while enjoying the same financial privacy you expect from a modern private bank.",
    },
    cta: "Try a Private Loan Free",
  },
  zh: {
    chapter: "[02]",
    label: "一眼看懂区别",
    title: "当陌生人或机器人查询你的借款时，他们能看到什么？",
    subtitle:
      "普通加密借贷会把你的存款、欠款和强平价公之于众。点击下方开关，直观对比普通公开借款与 OffBook 私密借款的区别。",
    tabs: {
      public: "普通加密借款",
      private: "OffBook 私密借款",
    },
    publicView: {
      eyebrow: "公开链上视角 · 任何人均可查看",
      badge: "已暴露给机器人",
      summaryTitle: "你的整笔借款一览无余。",
      summaryBody:
        "自动机器人和钱包追踪器全天候扫描这些公开数字。行情下跌时，他们精准知道跌到什么价位就会触发你的强制卖出。",
      rows: [
        { label: "抵押资产", value: "10 BNB ($6,000)", note: "全网可见" },
        { label: "已借金额", value: "$3,600 USDC", note: "全网可见" },
        { label: "强平价格", value: "$450", note: "精确弱点暴露" },
        { label: "当前状态", value: "极易被机器人狙击", note: "高暴露风险" },
      ],
      takeawayTitle: "为什么这会伤害普通用户",
      takeawayBody:
        "你不会把银行贷款余额和底线贴在自家大门上；把借款强平价公开在链上，只会让自动机器人趁行情波动对你精准出手。",
    },
    privateView: {
      eyebrow: "OffBook 私密金库 · 浏览器内自动加密",
      badge: "隐私已保护",
      summaryTitle: "只有你本人能查看真实数字。",
      summaryBody:
        "你的存入金额、借款规模与安全边际在上链前就已自动锁入私密保护层。陌生人和机器人看到的只有加密锁，永远看不到你的真实资产。",
      rows: [
        { label: "抵押资产", value: "私密（仅你本人可见）", note: "链上已锁定" },
        { label: "已借金额", value: "私密（仅你本人可见）", note: "链上已锁定" },
        { label: "强平价格", value: "已对机器人隐藏", note: "无公开狙击目标" },
        { label: "当前状态", value: "安全保护中，仅你持有查看钥匙", note: "100% 自主掌控" },
      ],
      takeawayTitle: "像私人银行一样保密，像现金一样自主",
      takeawayBody:
        "你的 BNB 始终留在你掌控的钱包体系中，无需交给任何中心化平台，同时享有现代金融应有的隐私尊严。",
    },
    cta: "免费体验私密借款",
  },
} as const;

/**
 * Interactive "Regular Crypto Loan vs. OffBook Private Loan" visual comparison lens.
 * Apple-style segmented pill with APPLE_SPRING sliding indicator and tactile toggle sound.
 */
export function PrivacyLensComparison() {
  const { lang } = useLanguage();
  const c = COPY[lang];
  const reduce = usePrefersReducedMotion();
  const sound = useSound();
  const [mode, setMode] = useState<LensMode>("private");

  const isPrivate = mode === "private";
  const view = isPrivate ? c.privateView : c.publicView;

  function selectMode(next: LensMode) {
    if (next === mode) return;
    sound.playToggle(next === "private");
    setMode(next);
  }

  return (
    <ContentBoard id="privacy-lens" chapter={c.chapter} label={c.label} tone="smoked">
      <div className="flex flex-col gap-6 lg:flex-row lg:items-end lg:justify-between">
        <div className="max-w-2xl space-y-3">
          <h2 className="display text-3xl font-semibold tracking-tight text-fg sm:text-4xl">
            {c.title}
          </h2>
          <p className="text-base leading-[1.7] text-muted sm:text-[17px]">
            {c.subtitle}
          </p>
        </div>

        {/* Apple-style Segmented Toggle */}
        <div
          role="tablist"
          aria-label={c.label}
          className="grid w-full shrink-0 grid-cols-2 rounded-[22px] border border-line bg-panel/80 p-1.5 backdrop-blur-md sm:inline-flex sm:w-auto sm:rounded-full"
        >
          {(["public", "private"] as const).map((tab) => {
            const active = mode === tab;
            return (
              <motion.button
                key={tab}
                type="button"
                role="tab"
                aria-selected={active}
                data-sound="custom"
                whileTap={{ scale: 0.97 }}
                transition={APPLE_TAP_SPRING}
                onClick={() => selectMode(tab)}
                className={cx(
                  "relative flex min-h-[44px] flex-1 cursor-pointer items-center justify-center rounded-full px-2 py-2.5 text-center text-xs font-semibold leading-tight transition-colors sm:flex-initial sm:px-5 sm:text-sm",
                  active ? "text-fg" : "text-muted hover:text-fg",
                )}
              >
                {active && (
                  <motion.span
                    layoutId="privacy-lens-pill"
                    transition={reduce ? { duration: 0.15 } : APPLE_SPRING}
                    className={cx(
                      "absolute inset-0 rounded-full border",
                      tab === "private"
                        ? "border-emerald/45 bg-emerald/15 shadow-[0_6px_24px_-10px_rgba(62,224,161,0.65)]"
                        : "border-crimson/45 bg-crimson/15 shadow-[0_6px_24px_-10px_rgba(255,107,118,0.55)]",
                    )}
                  />
                )}
                <span className="relative z-10 inline-flex items-center justify-center gap-1.5 text-balance sm:gap-2 sm:whitespace-nowrap">
                  {tab === "private" ? (
                    <ShieldCheck className={cx("h-4 w-4", active ? "text-emerald" : "text-muted")} />
                  ) : (
                    <Eye className={cx("h-4 w-4", active ? "text-crimson" : "text-muted")} />
                  )}
                  {c.tabs[tab]}
                </span>
              </motion.button>
            );
          })}
        </div>
      </div>

      {/* Animated Comparison Lens Card */}
      <div className="mt-7">
        <AnimatePresence mode="wait" initial={false}>
          <motion.div
            key={mode}
            initial={reduce ? { opacity: 0 } : { opacity: 0, y: 12, filter: "blur(6px)" }}
            animate={reduce ? { opacity: 1 } : { opacity: 1, y: 0, filter: "blur(0px)" }}
            exit={reduce ? { opacity: 0 } : { opacity: 0, y: -10, filter: "blur(4px)" }}
            transition={reduce ? { duration: 0.18, ease: APPLE_EASE } : APPLE_SPRING}
            className="grid gap-5 lg:grid-cols-[minmax(0,1.25fr)_minmax(0,0.75fr)]"
          >
            {/* Left: Visual Loan Record Mockup */}
            <div
              className={cx(
                "glass-inner overflow-hidden rounded-[24px] border p-5 sm:p-6",
                isPrivate
                  ? "border-emerald/35 shadow-[0_24px_60px_-36px_rgba(62,224,161,0.45)]"
                  : "border-crimson/35 shadow-[0_24px_60px_-36px_rgba(255,107,118,0.4)]",
              )}
            >
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line pb-4">
                <div className="flex items-center gap-2.5">
                  <span
                    className={cx(
                      "inline-flex h-8 w-8 items-center justify-center rounded-xl border",
                      isPrivate
                        ? "border-emerald/35 bg-emerald/10 text-emerald"
                        : "border-crimson/35 bg-crimson/10 text-crimson",
                    )}
                  >
                    {isPrivate ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </span>
                  <span className="num text-xs font-medium text-muted sm:text-[13px]">
                    {view.eyebrow}
                  </span>
                </div>

                <span
                  className={cx(
                    "num inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-[11px] font-semibold tracking-[0.12em]",
                    isPrivate
                      ? "border-emerald/40 bg-emerald/12 text-emerald"
                      : "border-crimson/40 bg-crimson/12 text-crimson",
                  )}
                >
                  {isPrivate ? (
                    <ShieldCheck className="h-3.5 w-3.5" />
                  ) : (
                    <AlertTriangle className="h-3.5 w-3.5" />
                  )}
                  {view.badge}
                </span>
              </div>

              <div className="mt-4 divide-y divide-line">
                {view.rows.map((row) => (
                  <div
                    key={row.label}
                    className="flex flex-col gap-1.5 py-3.5 sm:flex-row sm:items-center sm:justify-between sm:gap-4"
                  >
                    <div className="text-sm font-medium text-muted">{row.label}</div>
                    <div className="flex flex-wrap items-center gap-2 sm:justify-end">
                      <span
                        className={cx(
                          "inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-sm font-semibold",
                          isPrivate
                            ? "border-emerald/30 bg-emerald/[0.09] text-emerald"
                            : "border-crimson/30 bg-crimson/[0.09] text-crimson",
                        )}
                      >
                        {isPrivate ? (
                          <Lock className="h-3.5 w-3.5 shrink-0" />
                        ) : (
                          <ShieldOff className="h-3.5 w-3.5 shrink-0" />
                        )}
                        <span className="num">{row.value}</span>
                      </span>
                      <span className="num text-[11px] text-faint">{row.note}</span>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Right: Plain-Language Takeaway Card */}
            <div className="glass-inner flex flex-col justify-between rounded-[24px] p-5 sm:p-6">
              <div>
                <div
                  className={cx(
                    "inline-flex h-11 w-11 items-center justify-center rounded-2xl border",
                    isPrivate
                      ? "border-emerald/35 bg-emerald/12 text-emerald"
                      : "border-crimson/35 bg-crimson/12 text-crimson",
                  )}
                >
                  {isPrivate ? <ShieldCheck className="h-5 w-5" /> : <AlertTriangle className="h-5 w-5" />}
                </div>
                <h3 className="display mt-4 text-2xl font-semibold tracking-tight text-fg">
                  {view.summaryTitle}
                </h3>
                <p className="mt-2.5 text-sm leading-[1.7] text-muted sm:text-[15px]">
                  {view.summaryBody}
                </p>

                <div className="mt-5 rounded-2xl border border-line bg-panel/65 p-4">
                  <div className="text-xs font-semibold uppercase tracking-[0.12em] text-fg">
                    {view.takeawayTitle}
                  </div>
                  <p className="mt-1.5 text-sm leading-relaxed text-muted">
                    {view.takeawayBody}
                  </p>
                </div>
              </div>

              <div className="mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-line pt-4">
                <button
                  type="button"
                  data-sound="custom"
                  onClick={() => selectMode(isPrivate ? "public" : "private")}
                  className="inline-flex min-h-[36px] cursor-pointer items-center py-1.5 text-xs font-semibold text-gold transition-colors hover:underline sm:text-sm"
                >
                  {isPrivate
                    ? lang === "zh"
                      ? "切换查看普通借款 →"
                      : "Compare with Regular Loan →"
                    : lang === "zh"
                      ? "切换查看 OffBook 保护效果 →"
                      : "Switch to OffBook Private Loan →"}
                </button>
                <Link
                  href="/app"
                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald hover:underline sm:text-sm"
                >
                  {c.cta}
                  <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              </div>
            </div>
          </motion.div>
        </AnimatePresence>
      </div>
    </ContentBoard>
  );
}
