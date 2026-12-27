"use client";

import { useState } from "react";
import { Header } from "./Header";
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

export function App() {
  const [tab, setTab] = useState<TabId>("dashboard");
  return (
    <div className="flex min-h-screen flex-col">
      <Header />
      <main className="mx-auto w-full max-w-7xl flex-1 space-y-4 px-4 py-5">
        <section className="flex flex-col gap-2 border-b border-line pb-4 md:flex-row md:items-end md:justify-between">
          <div>
            <div className="num text-[10px] uppercase tracking-[0.2em] text-faint">Confidential prime brokerage · BNB Chain</div>
            <h1 className="mt-1 text-xl font-semibold tracking-tight md:text-2xl">Borrow against cWBNB without exposing your liquidation price</h1>
            <p className="mt-1 max-w-2xl text-xs text-muted">
              Collateral, debt, LTV and liquidation price stay encrypted onchain with Zama FHE. Solvency is checked on ciphertext; a liquidation check reveals only one boolean.
            </p>
          </div>
        </section>
        <FaucetBar />
        <nav className="flex gap-1 overflow-x-auto border-b border-line" aria-label="OffBook sections">
          {tabs.map((t) => (
            <button
              key={t.id}
              onClick={() => setTab(t.id)}
              className={cx(
                "whitespace-nowrap border-b-2 px-3 py-2 text-xs font-medium transition-colors",
                tab === t.id ? "border-emerald text-fg" : "border-transparent text-muted hover:text-fg",
              )}
            >
              {t.label}
            </button>
          ))}
        </nav>
        {tab === "dashboard" && <SplitDashboard />}
        {tab === "borrow" && <DepositBorrow />}
        {tab === "liquidation" && <Liquidation />}
        {tab === "repay" && <RepayWithdraw />}
      </main>
      <footer className="border-t border-line px-4 py-3 text-center text-[11px] text-faint">
        OffBook · BSC Testnet (97) · Zama FHEVM · Demo oracle is testnet-only
      </footer>
    </div>
  );
}
