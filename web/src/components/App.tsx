"use client";

import { useState } from "react";
import { useConnection } from "wagmi";
import { useSearchParams } from "next/navigation";
import Link from "next/link";
import { AnimatePresence, motion } from "motion/react";
import { APPLE_EASE, APPLE_SPRING, usePrefersReducedMotion } from "@/lib/motion";
import { ArrowLeft } from "lucide-react";
import { Header } from "./Header";
import { Footer } from "./Footer";
import { FaucetBar } from "./FaucetBar";
import { SplitDashboard } from "./Dashboard";
import { DepositBorrow } from "./DepositBorrow";
import { Liquidation } from "./Liquidation";
import { RepayWithdraw } from "./RepayWithdraw";
import { useLanguage } from "./LanguageProvider";
import { cx } from "./ui";

const TAB_IDS = ["dashboard", "borrow", "liquidation", "repay"] as const;
type TabId = (typeof TAB_IDS)[number];

function isTab(v: string | null): v is TabId {
  return TAB_IDS.some((id) => id === v);
}

/** Dedicated live vault workspace (/app). */
export function App() {
  const searchParams = useSearchParams();
  const urlTab = searchParams.get("tab");
  const [override, setOverride] = useState<{ forUrl: string | null; tab: TabId } | null>(null);
  const tab: TabId =
    override && override.forUrl === urlTab
      ? override.tab
      : isTab(urlTab)
        ? urlTab
        : "dashboard";
  const setTab = (next: TabId) => setOverride({ forUrl: urlTab, tab: next });
  const { address } = useConnection();
  const acctKey = address?.toLowerCase() ?? "disconnected";
  const reduce = usePrefersReducedMotion();
  const { t } = useLanguage();

  const tabs = [
    { id: "dashboard" as const, label: t.app.tabs.dashboard },
    { id: "borrow" as const, label: t.app.tabs.borrow },
    { id: "liquidation" as const, label: t.app.tabs.liquidation },
    { id: "repay" as const, label: t.app.tabs.repay },
  ];

  return (
    <div className="flex min-h-screen flex-col">
      <Header />
      <main className="mx-auto w-full max-w-7xl flex-1 space-y-5 px-3 py-4 sm:space-y-8 sm:px-4 sm:py-8">
        <section id="vault-workspace" className="glass relative overflow-hidden rounded-[26px] p-4 sm:rounded-[28px] sm:p-8">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div className="max-w-2xl space-y-2">
              <Link href="/" className="inline-flex items-center gap-1.5 text-sm font-medium text-muted transition-colors hover:text-fg">
                <ArrowLeft className="h-4 w-4" /> {t.app.backHome}
              </Link>
              <div className="num text-xs font-semibold uppercase tracking-[0.16em] text-emerald">{t.app.eyebrow}</div>
              <h1 className="display text-3xl font-semibold tracking-tight text-fg sm:text-4xl">{t.app.title}</h1>
              <p className="text-sm leading-relaxed text-muted sm:text-[15px]">{t.app.subtitle}</p>
            </div>
          </div>

          <div className="mt-6">
            <FaucetBar key={acctKey} />
          </div>

          {/* 4-Tab Apple Spring Switcher */}
          <div role="tablist" aria-label={t.app.title} className="mt-6 grid grid-cols-2 gap-1.5 rounded-2xl border border-line bg-panel/70 p-1.5 sm:inline-flex sm:flex-wrap sm:rounded-full">
            {tabs.map((item) => {
              const active = tab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setTab(item.id)}
                  className={cx(
                    "relative flex min-h-[46px] cursor-pointer items-center justify-center rounded-xl px-2 py-2 text-center text-[13px] font-medium leading-tight transition-colors sm:rounded-full sm:px-4 sm:text-sm",
                    active ? "text-fg" : "text-muted hover:text-fg",
                  )}
                >
                  {active && (
                    <motion.span
                      layoutId="vault-tab-pill"
                      transition={reduce ? { duration: 0 } : APPLE_SPRING}
                      className="glass-pill-active absolute inset-0 rounded-xl sm:rounded-full"
                    />
                  )}
                  <span className="relative z-10">{item.label}</span>
                </button>
              );
            })}
          </div>

          <div className="mt-6">
            <AnimatePresence mode="wait">
              <motion.div
                key={`${tab}:${acctKey}`}
                initial={reduce ? { opacity: 0 } : { opacity: 0, y: 10 }}
                animate={reduce ? { opacity: 1 } : { opacity: 1, y: 0 }}
                exit={reduce ? { opacity: 0 } : { opacity: 0, y: -8 }}
                transition={{ duration: 0.24, ease: APPLE_EASE }}
              >
                {tab === "dashboard" && <SplitDashboard />}
                {tab === "borrow" && <DepositBorrow />}
                {tab === "liquidation" && <Liquidation />}
                {tab === "repay" && <RepayWithdraw />}
              </motion.div>
            </AnimatePresence>
          </div>
        </section>
      </main>
      <Footer />
    </div>
  );
}
