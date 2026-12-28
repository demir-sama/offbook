"use client";

import { useState } from "react";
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
import { cx } from "./ui";

const tabs = [
  { id: "dashboard", label: "Split Dashboard" },
  { id: "borrow", label: "Deposit & Borrow" },
  { id: "liquidation", label: "Blind Liquidation" },
  { id: "repay", label: "Repay & Withdraw" },
] as const;

type TabId = (typeof tabs)[number]["id"];

function isTab(v: string | null): v is TabId {
  return tabs.some((t) => t.id === v);
}

/** Dedicated live vault workspace (/app). */
export function App() {
  const searchParams = useSearchParams();
  const initialTab = searchParams.get("tab");
  const [tab, setTab] = useState<TabId>(isTab(initialTab) ? initialTab : "dashboard");
  const reduce = usePrefersReducedMotion();

  return (
    <div className="flex min-h-screen flex-col">
      <Header />
      <main className="mx-auto w-full max-w-7xl flex-1 space-y-6 px-4 py-6 sm:space-y-8 sm:py-8">
        <section id="vault-workspace" className="glass relative overflow-hidden rounded-[28px] p-5 sm:p-8">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div className="max-w-2xl space-y-2">
              <Link href="/" className="inline-flex items-center gap-1.5 text-sm font-medium text-muted transition-colors hover:text-fg">
                <ArrowLeft className="h-4 w-4" /> Back to homepage
              </Link>
              <div className="num text-xs font-semibold uppercase tracking-[0.16em] text-emerald">Live Vault · BNB Smart Chain Testnet</div>
              <h1 className="display text-3xl font-semibold tracking-tight text-fg sm:text-4xl">Your private OffBook vault</h1>
              <p className="text-base leading-relaxed text-muted sm:text-[17px]">
                Mint free test tokens, deposit and borrow privately, then compare what you can see with what
                public bots see. Everything below runs live onchain with encrypted amounts.
              </p>
            </div>
          </div>

          <div className="mt-6 space-y-6">
            <FaucetBar />

            <nav
              aria-label="Vault sections"
              className="glass grid grid-cols-2 gap-1.5 rounded-2xl p-1.5 sm:inline-flex sm:w-auto sm:rounded-full"
            >
              {tabs.map((t) => {
                const active = tab === t.id;
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setTab(t.id)}
                    className={cx(
                      "relative flex min-h-[44px] items-center justify-center rounded-xl px-4 py-2 text-sm font-medium transition-colors sm:rounded-full sm:px-5 sm:text-[15px]",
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
                    <span className="relative z-10">{t.label}</span>
                  </button>
                );
              })}
            </nav>

            <AnimatePresence mode="wait" initial={false}>
              <motion.div
                key={tab}
                initial={reduce ? { opacity: 0 } : { opacity: 0, y: 16, filter: "blur(8px)" }}
                animate={reduce ? { opacity: 1 } : { opacity: 1, y: 0, filter: "blur(0px)" }}
                exit={reduce ? { opacity: 0 } : { opacity: 0, y: -10, filter: "blur(4px)" }}
                transition={reduce ? { duration: 0.16, ease: APPLE_EASE } : APPLE_SPRING}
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
