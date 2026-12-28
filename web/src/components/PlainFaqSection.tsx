"use client";

import { useState } from "react";
import Link from "next/link";
import { AnimatePresence, motion } from "motion/react";
import { ArrowRight, Plus } from "lucide-react";
import { APPLE_EASE, APPLE_SPRING, usePrefersReducedMotion } from "@/lib/motion";
import { ContentBoard } from "./KineticText";
import { useLanguage } from "./LanguageProvider";
import { useSound } from "./SoundProvider";
import { cx } from "./ui";

interface FaqItem {
  q: string;
  a: string;
  ctaLabel?: string;
  ctaHref?: string;
}

const COPY: Record<
  "en" | "zh",
  {
    chapter: string;
    label: string;
    title: string;
    subtitle: string;
    items: readonly FaqItem[];
  }
> = {
  en: {
    chapter: "[06]",
    label: "Plain-English Answers",
    title: "Common questions, answered simply.",
    subtitle:
      "Everything you need to know before trying OffBook — no complicated crypto terms required.",
    items: [
      {
        q: "Do I have to sell my BNB to borrow?",
        a: "No. You keep ownership of your BNB inside your private vault and borrow digital dollars against it — so if BNB goes up, you still benefit from the upside.",
      },
      {
        q: "Who can see my balance or loan amount?",
        a: "Only you. Your deposit, borrowed amount, and danger price are encrypted in your browser before they ever touch the blockchain, and only your wallet can unlock them.",
      },
      {
        q: "What happens if the price of BNB drops?",
        a: "As long as your loan stays safely below the 80% limit, nothing changes and your numbers stay private. If BNB drops past that safety line, a simple Yes/No check settles the loan fairly without exposing your full history.",
      },
      {
        q: "Does a company hold my money?",
        a: "Never. OffBook is 100% self-custodial — no company, bank, or team member can freeze your vault, move your BNB, or peek at your private balances.",
      },
      {
        q: "How can I try OffBook right now for free?",
        a: "You can test the full private vault right now on the free BNB Testnet with zero real money at risk. Connect a wallet, claim free practice tokens in one click, and try a private deposit and loan in under two minutes.",
        ctaLabel: "Open Free Testnet App",
        ctaHref: "/app",
      },
    ],
  },
  zh: {
    chapter: "[06]",
    label: "通俗问答",
    title: "常见疑问，简单直白解答。",
    subtitle:
      "开始体验 OffBook 前你需要了解的一切——不堆砌专业术语，两句话说清。",
    items: [
      {
        q: "借款前我必须先卖掉手里的 BNB 吗？",
        a: "完全不需要。你的 BNB 仍然归你所有并存放在你的个人私密金库中，你只是以它为担保借出数字美元——未来 BNB 上涨时，收益依然属于你。",
      },
      {
        q: "谁能看到我的存款余额或借款金额？",
        a: "只有你本人。你的存入金额、借款数额与危险价位在离开浏览器前就已自动加密，除了你自己的钱包外，任何陌生人、团队或机器人都无法查看。",
      },
      {
        q: "如果 BNB 价格下跌了怎么办？",
        a: "只要你的借款比例保持在 80% 安全线以内，什么都不会发生，你的所有数字继续保持私密。只有跌破这条安全线时，系统才会运行一次简单的“是/否”安全核验，在不公开你完整账单的情况下公平结算。",
      },
      {
        q: "会有公司或平台代管我的资金吗？",
        a: "绝对不会。OffBook 是 100% 自托管的——没有任何公司、银行或团队成员能冻结你的金库、动用你的 BNB，或偷看你的私密余额。",
      },
      {
        q: "我现在如何免费试一试 OffBook？",
        a: "你现在就可以在免费的 BNB 测试网上完整体验，无需投入任何真实资金。连接钱包后一键领取免费体验币，两分钟内就能亲自走完私密存入与借款流程。",
        ctaLabel: "打开免费测试网应用",
        ctaHref: "/app",
      },
    ],
  },
};

/**
 * Smooth Plain-English / Plain-中文 FAQ Accordion with APPLE_SPRING height animation
 * and tactile click sound on every toggle.
 */
export function PlainFaqSection() {
  const { lang } = useLanguage();
  const c = COPY[lang];
  const reduce = usePrefersReducedMotion();
  const sound = useSound();
  const [openIdx, setOpenIdx] = useState<number | null>(0);

  function toggle(idx: number) {
    sound.playClick();
    setOpenIdx((prev) => (prev === idx ? null : idx));
  }

  return (
    <ContentBoard id="faq" chapter={c.chapter} label={c.label}>
      <div className="grid gap-7 lg:grid-cols-[minmax(0,0.75fr)_minmax(0,1.25fr)] lg:gap-10">
        <div className="lg:sticky lg:top-24 lg:self-start">
          <h2 className="display text-3xl font-semibold tracking-tight text-fg sm:text-4xl">
            {c.title}
          </h2>
          <p className="mt-3 text-base leading-[1.7] text-muted sm:text-[17px]">
            {c.subtitle}
          </p>
        </div>

        <div className="space-y-3">
          {c.items.map((item, idx) => {
            const open = openIdx === idx;
            return (
              <div
                key={item.q}
                className={cx(
                  "glass-inner overflow-hidden rounded-[20px] border transition-colors",
                  open ? "border-linestrong" : "border-line hover:border-linestrong",
                )}
              >
                <button
                  type="button"
                  data-sound="custom"
                  aria-expanded={open}
                  onClick={() => toggle(idx)}
                  className="flex min-h-[56px] w-full cursor-pointer items-center justify-between gap-3 px-4 py-4 text-left sm:gap-4 sm:px-6 sm:py-5"
                >
                  <span className="display text-base font-semibold tracking-tight text-fg sm:text-[17px]">
                    {item.q}
                  </span>
                  <motion.span
                    animate={{ rotate: open ? 45 : 0 }}
                    transition={reduce ? { duration: 0.15 } : APPLE_SPRING}
                    className={cx(
                      "inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full border transition-colors",
                      open
                        ? "border-emerald/45 bg-emerald/15 text-emerald"
                        : "border-line bg-panel/70 text-muted",
                    )}
                  >
                    <Plus className="h-4 w-4" />
                  </motion.span>
                </button>

                <AnimatePresence initial={false}>
                  {open && (
                    <motion.div
                      key="content"
                      initial={reduce ? { opacity: 0 } : { height: 0, opacity: 0 }}
                      animate={reduce ? { opacity: 1 } : { height: "auto", opacity: 1 }}
                      exit={reduce ? { opacity: 0 } : { height: 0, opacity: 0 }}
                      transition={reduce ? { duration: 0.16, ease: APPLE_EASE } : APPLE_SPRING}
                      className="overflow-hidden"
                    >
                      <div className="border-t border-line px-5 pb-5 pt-4 sm:px-6 sm:pb-6">
                        <p className="text-sm leading-[1.75] text-muted sm:text-[15px]">
                          {item.a}
                        </p>
                        {item.ctaHref && item.ctaLabel && (
                          <div className="mt-4">
                            <Link
                              href={item.ctaHref}
                              className="inline-flex items-center gap-1.5 rounded-full border border-emerald/45 bg-emerald/12 px-4 py-2 text-xs font-semibold text-emerald transition-colors hover:bg-emerald/20 sm:text-sm"
                            >
                              {item.ctaLabel}
                              <ArrowRight className="h-3.5 w-3.5" />
                            </Link>
                          </div>
                        )}
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            );
          })}
        </div>
      </div>
    </ContentBoard>
  );
}
