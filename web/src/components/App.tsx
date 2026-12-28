"use client";

import Link from "next/link";
import { useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { ArrowRight, BookOpen, EyeOff, Lock, ShieldCheck, Wallet } from "lucide-react";
import { useConnect, useConnectors } from "wagmi";
import { useWalletState } from "@/lib/use-offbook";
import { Header } from "./Header";
import { Footer } from "./Footer";
import { FaucetBar } from "./FaucetBar";
import { SplitDashboard } from "./Dashboard";
import { DepositBorrow } from "./DepositBorrow";
import { Liquidation } from "./Liquidation";
import { RepayWithdraw } from "./RepayWithdraw";
import { Badge, Button, cx } from "./ui";

const tabs = [
  { id: "dashboard", label: "Split Dashboard" },
  { id: "borrow", label: "Deposit & Borrow" },
  { id: "liquidation", label: "Blind Liquidation" },
  { id: "repay", label: "Repay & Withdraw" },
] as const;

type TabId = (typeof tabs)[number]["id"];

const STEPS = [
  {
    num: "01",
    title: "Deposit Privately",
    desc: "Mint and deposit encrypted cWBNB collateral (ERC-7984) so nobody sees your vault size.",
    icon: Lock,
  },
  {
    num: "02",
    title: "Borrow Up to 75%",
    desc: "OffBook checks solvency directly on encrypted numbers using branchless Zama FHE math.",
    icon: ShieldCheck,
  },
  {
    num: "03",
    title: "Blind Liquidation",
    desc: "Trackers see zero size. Keepers only learn a single true/false flag if LTV crosses 80%.",
    icon: EyeOff,
  },
] as const;

export function App() {
  const [tab, setTab] = useState<TabId>("dashboard");
  const reduce = useReducedMotion();
  const { isConnected } = useWalletState();
  const { connect, isPending } = useConnect();
  const connectors = useConnectors();
  const injectedConnector = connectors.find((c) => c.id === "injected") ?? connectors[0];

  function scrollToWorkspace() {
    document.getElementById("vault-workspace")?.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  return (
    <div className="flex min-h-screen flex-col">
      <Header />
      <main className="mx-auto w-full max-w-7xl flex-1 space-y-6 px-4 py-6">
        {/* Hero */}
        <section className="glass glass-warm rounded-[26px] p-6 sm:p-8">
          <div className="flex flex-col gap-6 lg:flex-row lg:items-end lg:justify-between">
            <div className="max-w-3xl">
              <div className="flex flex-wrap items-center gap-2">
                <Badge tone="amber">BNB Chain · Zama FHEVM</Badge>
                <Badge tone="emerald">Self-Custodial</Badge>
              </div>
              <h1 className="display mt-3 text-[28px] font-semibold leading-[1.08] tracking-[-0.035em] text-fg sm:text-[42px]">
                Borrow against BNB without showing bots your liquidation price.
              </h1>
              <p className="mt-3 max-w-2xl text-sm leading-relaxed text-muted sm:text-[15px]">
                On normal DeFi lending apps, every wallet&apos;s exact collateral, debt, and liquidation price are
                public — making borrowers easy targets for liquidation hunting. OffBook encrypts your position onchain
                with Zama FHE so only you can see it.
              </p>
              <div className="mt-5 flex flex-wrap items-center gap-3">
                {isConnected ? (
                  <Button variant="primary" onClick={scrollToWorkspace}>
                    Open Vault Workspace <ArrowRight className="h-3.5 w-3.5" />
                  </Button>
                ) : (
                  <Button
                    variant="primary"
                    loading={isPending}
                    onClick={() =>
                      injectedConnector ? connect({ connector: injectedConnector }) : scrollToWorkspace()
                    }
                  >
                    <Wallet className="h-3.5 w-3.5" /> Open Vault
                  </Button>
                )}
                <Link
                  href="/about"
                  className="glass-btn-secondary inline-flex items-center gap-2 rounded-full border px-4 py-2 text-xs font-medium text-fg transition-colors hover:border-linestrong"
                >
                  How It Works <ArrowRight className="h-3.5 w-3.5" />
                </Link>
                <Link
                  href="/docs"
                  className="inline-flex items-center gap-1.5 rounded-full px-3 py-2 text-xs font-medium text-muted transition-colors hover:text-fg"
                >
                  <BookOpen className="h-3.5 w-3.5" /> Architecture &amp; Docs
                </Link>
              </div>
            </div>

            <div className="grid shrink-0 grid-cols-3 gap-2 sm:w-auto lg:w-[330px]">
              <div className="glass-inset rounded-2xl px-3 py-3 text-center">
                <div className="num text-lg font-semibold text-emerald">75%</div>
                <div className="mt-0.5 text-[10px] uppercase tracking-[0.12em] text-faint">Max Borrow</div>
              </div>
              <div className="glass-inset rounded-2xl px-3 py-3 text-center">
                <div className="num text-lg font-semibold text-amber">80%</div>
                <div className="mt-0.5 text-[10px] uppercase tracking-[0.12em] text-faint">Blind Liq.</div>
              </div>
              <div className="glass-inset rounded-2xl px-3 py-3 text-center">
                <div className="num text-lg font-semibold text-fg">0 B</div>
                <div className="mt-0.5 text-[10px] uppercase tracking-[0.12em] text-faint">Leaked Size</div>
              </div>
            </div>
          </div>
        </section>

        {/* Editorial "The Problem It Solves" section */}
        <section className="glass rounded-[22px] p-5 sm:p-6">
          <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
            <div className="max-w-md">
              <div className="num text-[10px] uppercase tracking-[0.2em] text-amber">The Problem It Solves</div>
              <h2 className="display mt-1 text-lg font-semibold tracking-tight text-fg sm:text-xl">
                Why transparent DeFi exposes borrowers
              </h2>
              <p className="mt-2 text-xs leading-relaxed text-muted">
                Blockchains were built for public auditability, not private balance sheets — and onchain borrowers pay
                the price every time markets get thin.
              </p>
            </div>
            <div className="grid flex-1 gap-3 sm:grid-cols-3">
              <div className="glass-inset rounded-2xl p-4">
                <div className="num text-[10px] uppercase tracking-[0.16em] text-crimson">1 · Public Positions</div>
                <p className="mt-1.5 text-xs leading-relaxed text-muted">
                  On standard lending protocols, every wallet&apos;s exact collateral, debt, and liquidation price are
                  readable by anyone on a block explorer.
                </p>
              </div>
              <div className="glass-inset rounded-2xl p-4">
                <div className="num text-[10px] uppercase tracking-[0.16em] text-amber">2 · Liquidation Hunting</div>
                <p className="mt-1.5 text-xs leading-relaxed text-muted">
                  Whale trackers and MEV bots map those exact price levels and exploit thin liquidity to force
                  cascading liquidations — or push users back to centralized lenders.
                </p>
              </div>
              <div className="glass-inset rounded-2xl p-4">
                <div className="num text-[10px] uppercase tracking-[0.16em] text-emerald">3 · Encrypted Self-Custody</div>
                <p className="mt-1.5 text-xs leading-relaxed text-muted">
                  OffBook runs borrowing and solvency math directly on Zama FHE ciphertexts on BNB Chain, keeping your
                  keys in your wallet and your thresholds invisible to bots.
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* Visual 3-Step Strip */}
        <section className="grid gap-3 md:grid-cols-3" aria-label="How OffBook works in 3 steps">
          {STEPS.map((s) => {
            const Icon = s.icon;
            return (
              <div key={s.num} className="glass rounded-[20px] p-4">
                <div className="flex items-center justify-between">
                  <span className="num text-[11px] font-medium uppercase tracking-[0.18em] text-gold">
                    {s.num} · {s.title}
                  </span>
                  <span className="glass-inset flex h-8 w-8 items-center justify-center rounded-full text-emerald">
                    <Icon className="h-4 w-4" />
                  </span>
                </div>
                <p className="mt-2 text-xs leading-relaxed text-muted">{s.desc}</p>
              </div>
            );
          })}
        </section>

        {/* Live Interactive Vault Workspace */}
        <div id="vault-workspace" className="scroll-mt-24 space-y-5">
          <FaucetBar />

          <nav
            className="glass sticky top-[76px] z-20 flex w-fit max-w-full gap-1 overflow-x-auto rounded-full p-1"
            aria-label="OffBook sections"
          >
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
                      className="glass-pill-active absolute inset-0 rounded-full"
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
        </div>
      </main>
      <Footer />
    </div>
  );
}
