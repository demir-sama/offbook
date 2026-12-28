"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import {
  ArrowDownRight,
  ArrowRight,
  BookOpen,
  CheckCircle2,
  Eye,
  EyeOff,
  Lock,
  Radar,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  TrendingDown,
  Wallet,
} from "lucide-react";
import { ContentBoard, RevealHeadline, RotatingAccentPhrase } from "./KineticText";
import { Badge, Button } from "./ui";

interface LiveStats {
  totalEncryptedOps: number;
  uniqueBorrowers: number;
  latestOraclePriceUsd: number | null;
}

const ROTATING_PHRASES = [
  "your liquidation price.",
  "your collateral size.",
  "your borrow limit.",
] as const;

const HERO_PILLARS = [
  {
    title: "Borrow up to 75%",
    body: "Unlock stablecoins against your BNB without selling your long-term position.",
    accent: "text-emerald",
  },
  {
    title: "Hidden from Bots",
    body: "Your deposit, debt, and liquidation price stay scrambled on the blockchain.",
    accent: "text-gold",
  },
  {
    title: "100% Self-Custodial",
    body: "No company holds your keys. Only your wallet can unlock and read your numbers.",
    accent: "text-sky",
  },
] as const;

const PROBLEM_CARDS = [
  {
    tag: "Threat 01",
    title: "Liquidation Hunting",
    icon: Radar,
    body: "On ordinary DeFi lending apps, anyone can see the exact price where your BNB will be forced-sold. Automated trading bots map large loans and push thin markets down just far enough to trigger your liquidation and collect the bonus.",
  },
  {
    tag: "Threat 02",
    title: "Wallet Tracking & Front-Running",
    icon: Eye,
    body: "Because every deposit and borrow sits in plain sight on public explorers, copycat wallets and market makers immediately know your leverage, your cash runway, and when you are close to running out of margin.",
  },
  {
    tag: "Threat 03",
    title: "The Centralized Trap",
    icon: ShieldAlert,
    body: "You could hand your BNB to a centralized lending desk to hide from public bots — but then you lose self-custody and have to trust a company not to freeze withdrawals or gamble with your collateral.",
  },
] as const;

const HOW_STEPS = [
  {
    num: "01",
    title: "Deposit BNB privately",
    body: "Move your BNB into your own personal OffBook vault. The moment your tokens enter, they are sealed inside an encrypted digital wrapper so public block explorers cannot tell whether you deposited 1 BNB or 10,000 BNB.",
    visualTitle: "Private Deposit Lock",
    visualRows: [
      { label: "Your Wallet", value: "Sends BNB into Vault", tone: "text-fg" },
      { label: "Public Chain Sees", value: "0x8f3a…c91e (Locked)", tone: "text-gold" },
    ],
    icon: Lock,
  },
  {
    num: "02",
    title: "Borrow stablecoins without showing your size",
    body: "Borrow up to 75% of your collateral value in stablecoins whenever you need liquidity. OffBook checks that your loan is safe while the numbers stay locked — and if you ask for too much, it quietly protects your vault without broadcasting your limit.",
    visualTitle: "Encrypted Limit Check",
    visualRows: [
      { label: "Borrow Limit", value: "Up to 75% of Collateral", tone: "text-emerald" },
      { label: "Over-Limit Guard", value: "Quiet No-Op Protection", tone: "text-fg" },
    ],
    icon: ShieldCheck,
  },
  {
    num: "03",
    title: "Stay invisible to tracking bots",
    body: "Block explorers, analytics dashboards, and liquidation bots can see that a vault exists, but every balance looks like scrambled code. Only your own wallet can sign a quick, free read-only signature to reveal your exact numbers on your screen.",
    visualTitle: "Borrower vs. Bot View",
    visualRows: [
      { label: "What You See", value: "Exact Collateral & LTV", tone: "text-emerald" },
      { label: "What Bots See", value: "HIDDEN · UNKNOWN", tone: "text-crimson" },
    ],
    icon: EyeOff,
  },
  {
    num: "04",
    title: "Fair, blind safety checks",
    body: "To keep the whole lending pool safe, anyone can run a blind health check if BNB drops sharply. That check only unlocks a single Yes or No answer — telling the protocol whether a loan crossed the 80% line without ever exposing your full position history.",
    visualTitle: "Blind Health Check",
    visualRows: [
      { label: "If Loan ≤ 80%", value: "Returns NO · Stays Private", tone: "text-emerald" },
      { label: "If Loan > 80%", value: "Returns YES · Settles Fairly", tone: "text-amber" },
    ],
    icon: CheckCircle2,
  },
] as const;

export function useLiveProtocolStats() {
  const [stats, setStats] = useState<LiveStats | null>(null);

  useEffect(() => {
    let alive = true;
    fetch("/api/stats")
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (!alive || !data) return;
        const ops = Number(data?.summary?.totalEncryptedOps ?? data?.totalEncryptedOps ?? 0);
        const borrowers = Number(data?.summary?.uniqueBorrowers ?? data?.uniqueBorrowers ?? 0);
        const price =
          typeof data?.oracle?.priceUsd === "number"
            ? data.oracle.priceUsd
            : typeof data?.latestOraclePriceUsd === "number"
              ? data.latestOraclePriceUsd
              : null;
        setStats({
          totalEncryptedOps: Number.isFinite(ops) ? ops : 0,
          uniqueBorrowers: Number.isFinite(borrowers) ? borrowers : 0,
          latestOraclePriceUsd: price,
        });
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, []);

  return stats;
}

export function HeroBoard({
  isConnected,
  isPending,
  canConnect,
  onConnect,
  onLaunchVault,
  onScrollHowItWorks,
  stats,
}: {
  isConnected: boolean;
  isPending: boolean;
  canConnect: boolean;
  onConnect: () => void;
  onLaunchVault: () => void;
  onScrollHowItWorks: () => void;
  stats: LiveStats | null;
}) {
  return (
    <ContentBoard chapter="[01]" label="Private Borrowing on BNB Chain" tone="warm">
      <div className="max-w-4xl space-y-6">
        <h1 className="display text-4xl font-semibold leading-[1.08] tracking-tight text-fg sm:text-5xl lg:text-[60px]">
          <RevealHeadline words={["Borrow", "against", "BNB", "without", "showing", "bots"]} />{" "}
          <span className="block sm:inline">
            <RotatingAccentPhrase phrases={ROTATING_PHRASES} />
          </span>
        </h1>

        <p className="max-w-3xl text-base leading-[1.7] text-muted sm:text-[18px]">
          Most crypto lending apps broadcast your exact deposit, debt, and liquidation price to the entire
          internet — making it easy for automated bots to hunt your position. OffBook locks your loan
          numbers inside a private vault on BNB Chain so you stay in full control while bots see nothing.
        </p>

        <div className="flex flex-wrap items-center gap-3 pt-1">
          {!isConnected ? (
            <Button size="lg" variant="primary" loading={isPending} disabled={!canConnect} onClick={onConnect}>
              <Wallet className="h-5 w-5" /> Connect Wallet
            </Button>
          ) : (
            <Button size="lg" variant="primary" onClick={onLaunchVault}>
              Launch Live Vault <ArrowRight className="h-5 w-5" />
            </Button>
          )}
          <Button size="lg" variant="secondary" onClick={onScrollHowItWorks}>
            See How It Works <ArrowDownRight className="h-5 w-5" />
          </Button>
          {!isConnected && (
            <Button size="lg" variant="ghost" onClick={onLaunchVault}>
              Explore Live Preview
            </Button>
          )}
        </div>
      </div>

      {/* 3 Spacious Readable Pillar Cards */}
      <div className="mt-8 grid gap-4 md:grid-cols-3">
        {HERO_PILLARS.map((item) => (
          <div key={item.title} className="glass-inset rounded-2xl p-5">
            <div className={`display text-lg font-semibold sm:text-xl ${item.accent}`}>{item.title}</div>
            <p className="mt-2 text-sm leading-relaxed text-muted sm:text-[15px]">{item.body}</p>
          </div>
        ))}
      </div>

      {/* Live Onchain Proof Telemetry Strip */}
      <div className="mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-line pt-5 text-sm text-muted">
        <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
          <span className="inline-flex items-center gap-2 font-medium text-fg">
            <span className="h-2.5 w-2.5 rounded-full bg-emerald shadow-[0_0_10px_var(--emerald)]" />
            Live on BNB Testnet (Chain 97)
          </span>
          <span className="num text-muted">
            <strong className="text-fg">{stats ? stats.totalEncryptedOps : "14+"}</strong> encrypted vault actions verified
          </span>
          {stats?.latestOraclePriceUsd && (
            <span className="num text-muted">
              Demo BNB Price: <strong className="text-fg">{"$" + stats.latestOraclePriceUsd.toFixed(0)}</strong>
            </span>
          )}
        </div>
        <Link href="/security" className="inline-flex items-center gap-1.5 font-medium text-emerald hover:underline">
          33/33 security tests passing <ArrowRight className="h-4 w-4" />
        </Link>
      </div>
    </ContentBoard>
  );
}

export function ProblemBoard() {
  return (
    <ContentBoard id="the-problem" chapter="[02]" label="The Problem It Solves">
      <div className="grid gap-8 lg:grid-cols-12 lg:items-start">
        <div className="space-y-4 lg:col-span-5">
          <h2 className="display text-2xl font-semibold leading-tight tracking-tight text-fg sm:text-3xl lg:text-4xl">
            Public lending turns every borrower into an open target.
          </h2>
          <p className="text-base leading-[1.7] text-muted sm:text-[17px]">
            When you borrow stablecoins on a traditional crypto lending app, every single detail of your
            loan is written in plain text on a public ledger. Anyone with a free script can see how much
            BNB you deposited, how much you borrowed, and the exact dollar price where your position gets
            liquidated.
          </p>
          <p className="text-base leading-[1.7] text-muted sm:text-[17px]">
            That transparency was never built to protect borrowers — it gives high-speed bots a live map
            of where to strike whenever the market dips.
          </p>
        </div>

        <div className="grid gap-4 lg:col-span-7">
          {PROBLEM_CARDS.map((card) => {
            const Icon = card.icon;
            return (
              <div key={card.title} className="glass-inset rounded-2xl p-5 sm:p-6">
                <div className="flex items-start gap-4">
                  <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl border border-amber/30 bg-amber/10 text-amber">
                    <Icon className="h-5 w-5" />
                  </div>
                  <div className="min-w-0 space-y-1.5">
                    <div className="num text-xs font-medium uppercase tracking-[0.14em] text-faint">
                      {card.tag}
                    </div>
                    <h3 className="display text-lg font-semibold text-fg sm:text-xl">{card.title}</h3>
                    <p className="text-sm leading-[1.68] text-muted sm:text-[16px]">{card.body}</p>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Clear Human Takeaway Strip */}
      <div className="mt-7 flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-emerald/25 bg-emerald/[0.07] px-5 py-4 sm:px-6">
        <p className="text-base font-medium leading-relaxed text-fg sm:text-[17px]">
          You shouldn&apos;t have to choose between keeping custody of your BNB and keeping your loan private.
        </p>
        <Badge tone="emerald">OffBook fixes this onchain</Badge>
      </div>
    </ContentBoard>
  );
}

export function HowItWorksBoard({ onTryVault }: { onTryVault: () => void }) {
  return (
    <ContentBoard id="how-it-works" chapter="[03]" label="How OffBook Works">
      <div className="max-w-3xl space-y-3">
        <h2 className="display text-2xl font-semibold leading-tight tracking-tight text-fg sm:text-3xl lg:text-4xl">
          Four simple steps. Zero public exposure.
        </h2>
        <p className="text-base leading-[1.7] text-muted sm:text-[17px]">
          Using OffBook feels just like any modern borrowing app — deposit BNB, borrow stablecoins, and
          repay whenever you want. The difference happens automatically behind the scenes: your numbers
          stay locked and unreadable to everyone except you.
        </p>
      </div>

      {/* 4 Layered Story Cards */}
      <div className="mt-8 grid gap-5 md:grid-cols-2">
        {HOW_STEPS.map((step) => {
          const Icon = step.icon;
          return (
            <div key={step.num} className="glass-inset flex flex-col justify-between gap-5 rounded-2xl p-5 sm:p-6">
              <div className="space-y-3">
                <div className="flex items-center justify-between gap-3">
                  <span className="num inline-flex items-center gap-2 rounded-full border border-emerald/30 bg-emerald/10 px-3 py-1 text-xs font-semibold tracking-[0.12em] text-emerald">
                    STEP {step.num}
                  </span>
                  <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-line bg-panel text-fg">
                    <Icon className="h-5 w-5" />
                  </div>
                </div>
                <h3 className="display text-xl font-semibold tracking-tight text-fg">{step.title}</h3>
                <p className="text-sm leading-[1.7] text-muted sm:text-[16px]">{step.body}</p>
              </div>

              {/* Mini Visual State Card */}
              <div className="rounded-xl border border-line bg-[var(--scanner-sub-bg)] p-4">
                <div className="num mb-2.5 text-xs font-medium uppercase tracking-[0.14em] text-faint">
                  {step.visualTitle}
                </div>
                <div className="space-y-2">
                  {step.visualRows.map((row) => (
                    <div key={row.label} className="flex items-center justify-between gap-3 text-sm">
                      <span className="text-muted">{row.label}</span>
                      <span className={`num font-medium ${row.tone}`}>{row.value}</span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* Real-World Example Mini-Board */}
      <div className="mt-7 rounded-[22px] border border-gold/30 bg-gold/[0.06] p-5 sm:p-7">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-gold/35 bg-gold/15 text-gold">
              <TrendingDown className="h-5 w-5" />
            </div>
            <div>
              <div className="num text-xs font-semibold uppercase tracking-[0.14em] text-gold">
                Real-World Example
              </div>
              <h3 className="display text-lg font-semibold text-fg sm:text-xl">
                What happens if BNB drops 25%?
              </h3>
            </div>
          </div>
          <Button size="sm" variant="secondary" onClick={onTryVault}>
            Test this live below <ArrowRight className="h-4 w-4" />
          </Button>
        </div>

        <div className="mt-5 grid gap-4 md:grid-cols-3">
          <div className="glass-inset rounded-2xl p-4 sm:p-5">
            <div className="num text-xs font-semibold uppercase tracking-[0.14em] text-emerald">
              1. You Open a Vault
            </div>
            <p className="mt-2 text-sm leading-[1.68] text-muted sm:text-[15px]">
              At <strong className="text-fg">$600/BNB</strong>, you deposit <strong className="text-fg">2 BNB ($1,200)</strong> and borrow{" "}
              <strong className="text-fg">$800</strong>. Your loan ratio is <strong className="text-emerald">66.7%</strong> — comfortably below the 75% limit. Bots see only locked codes.
            </p>
          </div>
          <div className="glass-inset rounded-2xl p-4 sm:p-5">
            <div className="num text-xs font-semibold uppercase tracking-[0.14em] text-amber">
              2. Market Drops -25%
            </div>
            <p className="mt-2 text-sm leading-[1.68] text-muted sm:text-[15px]">
              BNB falls to <strong className="text-fg">$450</strong>. Your 2 BNB is now worth <strong className="text-fg">$900</strong>, pushing your loan to{" "}
              <strong className="text-crimson">88.9%</strong> (over the 80% line). Because bots never saw your liquidation price beforehand, they couldn&apos;t target you on the way down.
            </p>
          </div>
          <div className="glass-inset rounded-2xl p-4 sm:p-5">
            <div className="num text-xs font-semibold uppercase tracking-[0.14em] text-sky">
              3. Blind Safety Check
            </div>
            <p className="mt-2 text-sm leading-[1.68] text-muted sm:text-[15px]">
              A blind check asks one simple question: <em>&ldquo;Is this loan over 80%?&rdquo;</em> It unlocks only{" "}
              <strong className="text-fg">YES</strong> so the pool settles fairly — while any healthy neighbor at 60% returns{" "}
              <strong className="text-emerald">NO</strong> and stays completely private.
            </p>
          </div>
        </div>
      </div>
    </ContentBoard>
  );
}

export function TrustExploreBoard({ stats }: { stats: LiveStats | null }) {
  return (
    <ContentBoard chapter="[05]" label="Built for Trust & Ready to Explore">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="max-w-2xl space-y-2">
          <h2 className="display text-2xl font-semibold tracking-tight text-fg sm:text-3xl">
            Simple on the surface. Deeply engineered underneath.
          </h2>
          <p className="text-base leading-relaxed text-muted sm:text-[17px]">
            Want to inspect the privacy architecture, live smart contracts, or security test results?
            Everything is open and verifiable.
          </p>
        </div>
        {stats && (
          <Badge tone="emerald">
            <Sparkles className="h-3.5 w-3.5" /> {stats.totalEncryptedOps} Live Encrypted Ops Indexed
          </Badge>
        )}
      </div>

      <div className="mt-6 grid gap-4 md:grid-cols-3">
        <Link
          href="/about"
          className="glass-inset group flex flex-col justify-between gap-4 rounded-2xl p-5 transition-colors hover:border-linestrong sm:p-6"
        >
          <div className="space-y-2">
            <div className="num text-xs font-semibold uppercase tracking-[0.14em] text-gold">Mission</div>
            <h3 className="display text-xl font-semibold text-fg">About OffBook</h3>
            <p className="text-sm leading-relaxed text-muted sm:text-[15px]">
              Why private DeFi lending matters on BNB Chain and how OffBook protects everyday borrowers and treasuries.
            </p>
          </div>
          <span className="inline-flex items-center gap-1.5 text-sm font-medium text-fg group-hover:text-emerald">
            Read our story <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
          </span>
        </Link>

        <Link
          href="/docs"
          className="glass-inset group flex flex-col justify-between gap-4 rounded-2xl p-5 transition-colors hover:border-linestrong sm:p-6"
        >
          <div className="space-y-2">
            <div className="num text-xs font-semibold uppercase tracking-[0.14em] text-sky">Technical Deep Dive</div>
            <h3 className="display text-xl font-semibold text-fg">Documentation</h3>
            <p className="text-sm leading-relaxed text-muted sm:text-[15px]">
              Architecture diagrams, what stays private vs. public, contract specs, and API endpoints for developers.
            </p>
          </div>
          <span className="inline-flex items-center gap-1.5 text-sm font-medium text-fg group-hover:text-emerald">
            <BookOpen className="h-4 w-4" /> Explore Docs <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
          </span>
        </Link>

        <Link
          href="/security"
          className="glass-inset group flex flex-col justify-between gap-4 rounded-2xl p-5 transition-colors hover:border-linestrong sm:p-6"
        >
          <div className="space-y-2">
            <div className="num text-xs font-semibold uppercase tracking-[0.14em] text-emerald">Verification</div>
            <h3 className="display text-xl font-semibold text-fg">Contracts &amp; Security</h3>
            <p className="text-sm leading-relaxed text-muted sm:text-[15px]">
              Live 4-pillar health monitor, verified BSC Testnet contract addresses, and our 33/33 automated test suite.
            </p>
          </div>
          <span className="inline-flex items-center gap-1.5 text-sm font-medium text-fg group-hover:text-emerald">
            <ShieldCheck className="h-4 w-4" /> Inspect Security <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
          </span>
        </Link>
      </div>
    </ContentBoard>
  );
}
