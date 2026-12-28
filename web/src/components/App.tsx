"use client";

import { useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { Header } from "./Header";
import { FaucetBar } from "./FaucetBar";
import { SplitDashboard } from "./Dashboard";
import { DepositBorrow } from "./DepositBorrow";
import { Liquidation } from "./Liquidation";
import { RepayWithdraw } from "./RepayWithdraw";
import { OffBookMark } from "./OffBookLogo";
import { cx } from "./ui";

const tabs = [
  { id: "dashboard", label: "Split Dashboard" },
  { id: "borrow", label: "Deposit & Borrow" },
  { id: "liquidation", label: "Blind Liquidation" },
  { id: "repay", label: "Repay & Withdraw" },
] as const;

type TabId = (typeof tabs)[number]["id"];

export function App() {
  const [tab, setTab] = useState<TabId>("dashboard");
  const reduce = useReducedMotion();
  return (
    <div className="flex min-h-screen flex-col">
      <Header />
      <main className="mx-auto w-full max-w-7xl flex-1 space-y-5 px-4 py-6">
        <section className="flex flex-col gap-5 md:flex-row md:items-end md:justify-between">
          <div>
            <div className="num text-[10px] uppercase tracking-[0.22em] text-gold/90">Confidential prime brokerage · BNB Chain</div>
            <h1 className="display mt-2 max-w-3xl text-[28px] font-semibold leading-[1.08] tracking-[-0.035em] text-fg md:text-[40px]">
              Borrow against cWBNB without exposing your liquidation price
            </h1>
            <p className="mt-3 max-w-2xl text-sm leading-relaxed text-muted">
              Collateral, debt, LTV and liquidation price stay encrypted onchain with Zama FHE. Solvency is checked on ciphertext; a liquidation check reveals only one boolean.
            </p>
          </div>
          <div className="glass hidden shrink-0 items-center gap-3 rounded-2xl px-4 py-3 lg:flex">
            <OffBookMark size={34} />
            <div className="num text-[11px] leading-relaxed text-muted">
              <div className="text-fg">Encrypted ledger</div>
              <div>ERC-7984 · fhEVM</div>
            </div>
          </div>
        </section>
        <FaucetBar />
        <nav className="glass sticky top-[76px] z-20 flex w-fit max-w-full gap-1 overflow-x-auto rounded-full p-1" aria-label="OffBook sections">
          {tabs.map((t) => {
            const active = tab === t.id;
            return (
              <button
                key={t.id}
                onClick={() => setTab(t.id)}
                aria-current={active ? "page" : undefined}
                className={cx(
                  "relative whitespace-nowrap rounded-full px-4 py-2 text-xs font-medium transition-colors",
                  active ? "text-fg" : "text-muted hover:text-fg",
                )}
              >
                {active && (
                  <motion.span
                    layoutId="tab-pill"
                    className="absolute inset-0 rounded-full border border-white/15 bg-[linear-gradient(180deg,rgba(255,255,255,0.16),rgba(255,255,255,0.05))] shadow-[inset_0_1px_0_rgba(255,255,255,0.45),0_6px_18px_-8px_rgba(0,0,0,0.8)]"
                    transition={reduce ? { duration: 0 } : { type: "spring", stiffness: 420, damping: 34 }}
                  />
                )}
                <span className="relative z-10">{t.label}</span>
              </button>
            );
          })}
        </nav>
        <AnimatePresence mode="wait">
          <motion.div
            key={tab}
            initial={reduce ? false : { opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={reduce ? undefined : { opacity: 0, y: -6 }}
            transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
          >
            {tab === "dashboard" && <SplitDashboard />}
            {tab === "borrow" && <DepositBorrow />}
            {tab === "liquidation" && <Liquidation />}
            {tab === "repay" && <RepayWithdraw />}
          </motion.div>
        </AnimatePresence>
      </main>
      <footer className="px-4 py-5 text-center text-[11px] text-faint">
        OffBook · BSC Testnet (97) · Zama FHEVM · Demo oracle is testnet-only
      </footer>
    </div>
  );
}
