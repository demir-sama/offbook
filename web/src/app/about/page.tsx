"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { ArrowRight, Database, ExternalLink, EyeOff, Lock, ShieldCheck, Sparkles } from "lucide-react";
import { Header } from "@/components/Header";
import { Footer } from "@/components/Footer";
import { Badge, Panel, Stat } from "@/components/ui";

type StatsData = {
  ok?: boolean;
  totalEncryptedOps?: number;
  uniqueBorrowers?: number;
  breakdown?: {
    deposits: number;
    borrows: number;
    repays: number;
    withdrawals: number;
    liquidationChecks: number;
    healthyChecks: number;
    liquidations: number;
  };
  oracle?: { priceUsd: number | null };
  lastIndexedBlock?: string | null;
  privacyNote?: string;
};

export default function AboutPage() {
  const [stats, setStats] = useState<StatsData | null>(null);

  useEffect(() => {
    fetch("/api/stats", { cache: "no-store" })
      .then((r) => r.json())
      .then((d: StatsData) => setStats(d))
      .catch(() => undefined);
  }, []);

  return (
    <div className="flex min-h-screen flex-col">
      <Header />
      <main className="mx-auto w-full max-w-7xl flex-1 space-y-6 px-4 py-6">
        {/* Hero */}
        <section className="glass glass-warm rounded-[26px] p-6 sm:p-10">
          <Badge tone="amber">About OffBook</Badge>
          <h1 className="display mt-3 max-w-3xl text-[30px] font-semibold leading-[1.08] tracking-[-0.035em] text-fg sm:text-[44px]">
            Killing liquidation hunting without giving up custody.
          </h1>
          <p className="mt-4 max-w-2xl text-sm leading-relaxed text-muted sm:text-base">
            Transparent blockchains turn every onchain borrower into an open order book of stop-losses. OffBook brings
            private prime-brokerage guarantees to BNB Chain using Zama&apos;s Fully Homomorphic Encryption (FHEVM) and
            confidential ERC-7984 tokens, and it is completely self-custodial.
          </p>
          <div className="mt-6 flex flex-wrap gap-3">
            <Link
              href="/app"
              className="inline-flex items-center gap-2 rounded-full border border-emerald/50 bg-[linear-gradient(180deg,#6ff0bb,#2fc98d)] px-5 py-2.5 text-xs font-medium text-[#03140c] shadow-[inset_0_1px_0_rgba(255,255,255,0.55)] hover:brightness-105"
            >
              Launch Vault App <ArrowRight className="h-3.5 w-3.5" />
            </Link>
            <Link
              href="/docs"
              className="glass-btn-secondary inline-flex items-center gap-2 rounded-full border px-5 py-2.5 text-xs font-medium text-fg hover:border-linestrong"
            >
              Read Architecture Docs
            </Link>
            <Link
              href="/security"
              className="glass-btn-secondary inline-flex items-center gap-2 rounded-full border px-5 py-2.5 text-xs font-medium text-fg hover:border-linestrong"
            >
              Contracts &amp; Security
            </Link>
          </div>
        </section>

        {/* Live Protocol Telemetry Strip from Neon Postgres */}
        <Panel
          eyebrow="Live protocol telemetry"
          title="Indexed encrypted activity on BSC Testnet"
          subtitle="Hydrated live from /api/stats (Neon Postgres indexer). Zero plaintext collateral, debt, or LTV values are ever stored."
          right={<Badge tone="emerald"><Database className="h-3 w-3" /> Neon Postgres</Badge>}
        >
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <Stat
              label="Encrypted Operations"
              value={stats?.totalEncryptedOps !== undefined ? stats.totalEncryptedOps.toLocaleString() : "—"}
              sub={stats?.lastIndexedBlock ? `Synced to #${stats.lastIndexedBlock}` : "Loading indexer…"}
              tone="emerald"
            />
            <Stat
              label="Blind Liquidation Checks"
              value={stats?.breakdown ? stats.breakdown.liquidationChecks.toLocaleString() : "—"}
              sub={stats?.breakdown ? `${stats.breakdown.healthyChecks} healthy · ${stats.breakdown.liquidations} liquidated` : "Threshold boolean only"}
              tone="amber"
            />
            <Stat
              label="Unique Vault Wallets"
              value={stats?.uniqueBorrowers !== undefined ? stats.uniqueBorrowers.toLocaleString() : "—"}
              sub="Self-custodial borrowers"
            />
            <Stat
              label="Plaintext Size Stored"
              value="0 bytes"
              sub={stats?.oracle?.priceUsd ? `Live BNB/USD $${stats.oracle.priceUsd.toFixed(2)}` : "End-to-end FHE"}
              tone="emerald"
            />
          </div>
        </Panel>

        {/* Landscape & Why OffBook Exists */}
        <section className="grid gap-4 md:grid-cols-3">
          <Panel eyebrow="01 · Today's DeFi" title="Transparent EVM Lending" tone="smoked">
            <p className="text-xs leading-relaxed text-muted">
              Every position&apos;s collateral, borrowed amount, and exact liquidation price sit in public contract
              storage. MEV bots and whale trackers monitor those levels 24/7 and exploit thin liquidity to force
              cascading liquidations.
            </p>
            <div className="mt-4 flex flex-wrap gap-1.5">
              <Badge tone="crimson">Size Public</Badge>
              <Badge tone="crimson">Liq. Price Exposed</Badge>
            </div>
          </Panel>

          <Panel eyebrow="02 · TradFi / CeFi" title="Centralized Prime Brokers">
            <p className="text-xs leading-relaxed text-muted">
              Institutional desks hide borrower positions offchain, stopping public liquidation hunting, but borrowers
              must surrender custody, accept counterparty risk, and rely on opaque rehypothecation.
            </p>
            <div className="mt-4 flex flex-wrap gap-1.5">
              <Badge tone="amber">Custodial Risk</Badge>
              <Badge tone="amber">Opaque Ledger</Badge>
            </div>
          </Panel>

          <Panel eyebrow="03 · The OffBook Model" title="Confidential Self-Custody" tone="warm">
            <p className="text-xs leading-relaxed text-muted">
              OffBook keeps your keys in your wallet and your numbers encrypted onchain via Zama FHE. Smart contracts
              verify 75% max-borrow and 80% liquidation rules directly on ciphertext without ever decrypting your size.
            </p>
            <div className="mt-4 flex flex-wrap gap-1.5">
              <Badge tone="emerald">Self-Custodial</Badge>
              <Badge tone="emerald">Encrypted Onchain</Badge>
            </div>
          </Panel>
        </section>

        {/* 3-Step Flow */}
        <Panel eyebrow="Protocol lifecycle" title="How OffBook works end to end">
          <div className="grid gap-4 md:grid-cols-3">
            <div className="glass-inset rounded-2xl p-4">
              <div className="flex items-center gap-2 text-xs font-semibold text-fg">
                <Lock className="h-4 w-4 text-gold" /> 1. Encrypt &amp; Deposit ERC-7984
              </div>
              <p className="mt-2 text-xs leading-relaxed text-muted">
                Your browser encrypts your deposit amount using the Zama FHEVM SDK with a zero-knowledge input proof.
                <code className="num mx-1 text-fg">OffBookVault</code> pulls encrypted <code className="num text-fg">cWBNB</code> and updates your private collateral handle.
              </p>
            </div>
            <div className="glass-inset rounded-2xl p-4">
              <div className="flex items-center gap-2 text-xs font-semibold text-fg">
                <ShieldCheck className="h-4 w-4 text-emerald" /> 2. Branchless FHE.select Solvency
              </div>
              <p className="mt-2 text-xs leading-relaxed text-muted">
                When you borrow or withdraw, the vault checks <code className="num text-fg">debt × 10000 ≤ collateral × price × 7500</code> on
                encrypted <code className="num text-fg">euint128</code> values. Unsafe requests silently select 0 instead of reverting, preventing side-channel leaks.
              </p>
            </div>
            <div className="glass-inset rounded-2xl p-4">
              <div className="flex items-center gap-2 text-xs font-semibold text-fg">
                <EyeOff className="h-4 w-4 text-amber" /> 3. Threshold-Only KMS Liquidation
              </div>
              <p className="mt-2 text-xs leading-relaxed text-muted">
                Anyone can call <code className="num text-fg">checkLiquidation(borrower)</code>. The contract computes a single encrypted boolean
                (<code className="num text-fg">LTV &gt; 80%</code>). Only that 1-bit flag is decrypted by Zama KMS and verified via <code className="num text-fg">FHE.checkSignatures</code>.
              </p>
            </div>
          </div>
        </Panel>

        {/* Builder & Hackathon */}
        <Panel eyebrow="Built for" title="BNB Chain Privacy Hackathon · Zama Confidential Onchain Finance">
          <div className="flex flex-col items-start justify-between gap-4 sm:flex-row sm:items-center">
            <div className="space-y-1">
              <div className="flex items-center gap-2 text-sm font-medium text-fg">
                <Sparkles className="h-4 w-4 text-gold" /> Built by Daniel Ocheli (<span className="num text-muted">demir-sama</span>)
              </div>
              <p className="max-w-xl text-xs leading-relaxed text-muted">
                Full-stack confidential DeFi protocol: Solidity FHEVM smart contracts, 33/33 automated boundary tests,
                live BSC Testnet deployment, Neon Postgres event indexer, rate-limited JSON-RPC proxy, and Blind Liquidation Keeper.
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <a
                href="https://github.com/demir-sama/offbook"
                target="_blank"
                rel="noreferrer"
                className="glass-btn-secondary inline-flex items-center gap-2 rounded-full border px-4 py-2 text-xs font-medium text-fg hover:border-linestrong"
              >
                GitHub Repo <ExternalLink className="h-3.5 w-3.5" />
              </a>
              <Link
                href="/app"
                className="inline-flex items-center gap-2 rounded-full border border-emerald/50 bg-[linear-gradient(180deg,#6ff0bb,#2fc98d)] px-4 py-2 text-xs font-medium text-[#03140c]"
              >
                Open Live App <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </div>
          </div>
        </Panel>
      </main>
      <Footer />
    </div>
  );
}
