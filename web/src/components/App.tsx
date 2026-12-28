"use client";

import { useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { useConnect, useConnectors } from "wagmi";
import { useWalletState } from "@/lib/use-offbook";
import { Header } from "./Header";
import { Footer } from "./Footer";
import { FaucetBar } from "./FaucetBar";
import { SplitDashboard } from "./Dashboard";
import { DepositBorrow } from "./DepositBorrow";
import { Liquidation } from "./Liquidation";
import { RepayWithdraw } from "./RepayWithdraw";
import { ContentBoard } from "./KineticText";
import { HeroBoard, HowItWorksBoard, ProblemBoard, TrustExploreBoard, useLiveProtocolStats } from "./StoryBoards";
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
  const { isConnected } = useWalletState();
  const { connect, isPending } = useConnect();
  const connectors = useConnectors();
  const injectedConnector = connectors.find((c) => c.id === "injected") ?? connectors[0];
  const stats = useLiveProtocolStats();

  function scrollToId(id: string) {
    document.getElementById(id)?.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  return (
    <div className="flex min-h-screen flex-col">
      <Header />
      <main className="mx-auto w-full max-w-7xl flex-1 space-y-8 px-4 py-6 sm:space-y-10 sm:py-8">
        {/* Layer 1: Editorial Hero Board */}
        <HeroBoard
          isConnected={isConnected}
          isPending={isPending}
          canConnect={Boolean(injectedConnector)}
          onConnect={() => injectedConnector && connect({ connector: injectedConnector })}
          onLaunchVault={() => scrollToId("vault-workspace")}
          onScrollHowItWorks={() => scrollToId("how-it-works")}
          stats={stats}
        />

        {/* Layer 2: The Problem It Solves Editorial Board */}
        <ProblemBoard />

        {/* Layer 3: Deep, Layered "How OffBook Works" Storyboard + Real-World Example */}
        <HowItWorksBoard onTryVault={() => { setTab("liquidation"); scrollToId("vault-workspace"); }} />

        {/* Layer 4: Live Interactive Vault Workspace */}
        <ContentBoard id="vault-workspace" chapter="[04]" label="Live Interactive Vault">
          <div className="space-y-6">
            <div className="flex flex-wrap items-end justify-between gap-4">
              <div className="max-w-2xl space-y-2">
                <h2 className="display text-2xl font-semibold tracking-tight text-fg sm:text-3xl lg:text-4xl">
                  Try the live vault on BNB Testnet
                </h2>
                <p className="text-base leading-relaxed text-muted sm:text-[17px]">
                  Compare what you see with what public bots see, mint free test tokens, borrow privately,
                  or simulate a 25% market drop to watch a blind health check run live.
                </p>
              </div>
            </div>

            <FaucetBar />

            {/* Responsive Tab Switcher: 2x2 grid on mobile (zero clipping), floating glass pill bar on desktop */}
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
                        transition={reduce ? { duration: 0 } : { type: "spring", stiffness: 420, damping: 34 }}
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
                initial={reduce ? false : { opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={reduce ? undefined : { opacity: 0, y: -8 }}
                transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
              >
                {tab === "dashboard" && <SplitDashboard />}
                {tab === "borrow" && <DepositBorrow />}
                {tab === "liquidation" && <Liquidation />}
                {tab === "repay" && <RepayWithdraw />}
              </motion.div>
            </AnimatePresence>
          </div>
        </ContentBoard>

        {/* Layer 5: Built for Trust & Ready to Explore Board */}
        <TrustExploreBoard stats={stats} />
      </main>
      <Footer />
    </div>
  );
}
