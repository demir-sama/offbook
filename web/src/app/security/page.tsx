"use client";

import { useEffect, useState } from "react";
import { Check, CheckCircle2, Copy, Database, ExternalLink, Radio, ShieldCheck, Zap } from "lucide-react";
import { Header } from "@/components/Header";
import { Footer } from "@/components/Footer";
import { addresses, addressUrl } from "@/lib/deployments";
import { Badge, Panel, TxLink } from "@/components/ui";

const CONTRACTS = [
  { name: "OffBookVault", role: "Core confidential lending & blind liquidation vault", address: addresses.vault },
  { name: "CWBNB", role: "ERC-7984 confidential wrapped BNB collateral token", address: addresses.cwbnb },
  { name: "TestnetDemoOracle", role: "IPriceOracle testnet BNB/USD feed ($600 default)", address: addresses.oracle },
  { name: "cUSDCMock", role: "Confidential ERC-7984 debt stablecoin", address: addresses.cUSDCMock },
  { name: "USDCMock", role: "Standard ERC-20 wrapper source for testnet minting", address: addresses.usdcMock },
] as const;

const INVARIANTS = [
  {
    title: "1. Branchless FHE.select (Zero Revert Side-Channel)",
    body: "Unsafe borrows (>75% LTV) and unsafe withdrawals never revert on ciphertext comparisons. Instead, FHE.select substitutes an encrypted 0 so observers cannot binary-search a borrower's position size via revert patterns.",
  },
  {
    title: "2. Strict Borrower + Vault ACLs",
    body: "Every updated collateral and debt handle only grants FHE.allow to OffBookVault and the owning borrower address. Any second wallet attempting to decrypt via the Zama Relayer is cryptographically refused.",
  },
  {
    title: "3. KMS Threshold Proof & Replay / Reentrancy Lock",
    body: "checkLiquidation sets pendingLiquidationCheck[borrower] = true and increments a monotonic requestId, locking deposits, borrows, repays, and withdrawals until settleLiquidation verifies FHE.checkSignatures on the exact handle.",
  },
  {
    title: "4. Overflow-Free euint128 Cross-Multiplied Math",
    body: "Solvency checks promote 6-decimal collateral, debt, and oracle price into euint128 and compare debt * 10_000 <= collateral * price * 7_500 / 1_000_000 without division-by-zero or precision truncation.",
  },
  {
    title: "5. Isolated Testnet Demo Oracle",
    body: "Price crash controls live strictly inside TestnetDemoOracle behind the IPriceOracle interface, never in OffBookVault, so swapping to Chainlink/Pyth for mainnet requires zero changes to core FHE math.",
  },
];

const SMOKE_TXS = [
  { step: "F1 · Deposit 2 cWBNB (encrypted)", result: "success", hash: "0xcf0d4afd855d89c0503e72bb8725c2f2d9ad6fac66b8188cccc45927830c1381" },
  { step: "F1 · Borrow 800 cUSDCMock (66.7% LTV)", result: "debt = 800", hash: "0x5e676290e5f1bc43ffb89fec1a7eee8a74ab28c0190054840da3498b4a6959b5" },
  { step: "F1 · Oversized borrow 500 cUSDCMock (~108% LTV)", result: "branchless no-op (debt stayed 800)", hash: "0x3d5af06d9162fb482e2e7170cb009775da022f27bdb286818e159968ca4d6605" },
  { step: "F3 · Repay 100 cUSDCMock", result: "debt = 700", hash: "0xe5217a4a01faab2f4260a71127ad46d7ead519365b5eb2e23c5340a1973a1aca" },
  { step: "F3 · Withdraw 0.2 cWBNB (64.8% LTV)", result: "collateral = 1.8", hash: "0xd39459d725831f7b40fc35039cc1c35b65c9602d71f5ec2d9897eee28e417460" },
  { step: "F2 · Blind liquidation check (healthy)", result: "relayer revealed false", hash: "0x90c50edc502fd326ff1e71d46fdeb7df742194a6530c973c48ab5c9187e0a407" },
  { step: "F2 · Settle healthy check with KMS proof", result: "unlocked, no liquidation", hash: "0x5f7b1a77a8bb475f800c9e1d51296452964c7bd29e9f9f6cb3b9007196f4b0df" },
  { step: "F2 · Demo oracle −25% ($600 → $450)", result: "price = $450", hash: "0xbedaff832f38e7390ebb3cef5062eaace7ea5ef6d2c394d945641aeb8aa567d1" },
  { step: "F2 · Blind check after −25% drop", result: "relayer revealed true", hash: "0xc7e4b4f8aa9f8f7ab3babcca4ffb77190f7e557d7c096ca2a4192064544e6483" },
  { step: "F2 · Settle VaultLiquidated with KMS proof", result: "collateral seized, position reset", hash: "0xc39bdac08d9abb972a63a1143fbc03c892cf19c8d3e699fffc1ea41b570b9471" },
];

type HealthData = {
  ok?: boolean;
  oracle?: { priceUsd: number } | null;
  bscTestnetRpc?: { connected: boolean; blockNumber?: string; latencyMs?: number };
  zamaRelayer?: { reachable: boolean; httpStatus?: number; latencyMs?: number };
  neonPostgres?: { connected: boolean; totalIndexedEvents?: number; lastSyncedBlock?: string | null; latencyMs?: number };
  upstashRedis?: { connected: boolean; mode?: string; latencyMs?: number; note?: string };
};

function CopyAddress({ address }: { address: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <button
      type="button"
      onClick={() => {
        navigator.clipboard?.writeText(address);
        setCopied(true);
        setTimeout(() => setCopied(false), 1500);
      }}
      className="glass-btn-secondary inline-flex min-h-[36px] items-center gap-1.5 rounded-full border px-3 py-1.5 text-[11px] text-muted hover:text-fg"
      title="Copy address"
    >
      {copied ? <Check className="h-3 w-3 text-emerald" /> : <Copy className="h-3 w-3" />}
      {copied ? "Copied" : "Copy"}
    </button>
  );
}

export default function SecurityPage() {
  const [health, setHealth] = useState<HealthData | null>(null);

  useEffect(() => {
    fetch("/api/health", { cache: "no-store" })
      .then((r) => r.json())
      .then((d: HealthData) => setHealth(d))
      .catch(() => undefined);
  }, []);

  return (
    <div className="flex min-h-screen flex-col">
      <Header />
      <main className="mx-auto w-full max-w-7xl flex-1 space-y-6 px-4 py-6">
        <div>
          <Badge tone="emerald"><ShieldCheck className="h-3 w-3" /> Contracts &amp; Security</Badge>
          <h1 className="display mt-2 text-[28px] font-semibold tracking-[-0.03em] text-fg sm:text-[38px]">
            Verified Contracts, Security Invariants &amp; Live Status
          </h1>
          <p className="mt-2 max-w-2xl text-sm text-muted">
            Inspect every deployed BSC Testnet contract, our five enforced FHE security invariants, automated test
            coverage, and real-time infrastructure health.
          </p>
        </div>

        {/* Live 4-Pillar Infrastructure Status */}
        <Panel
          eyebrow="Live infrastructure"
          title="4-Pillar Production Backend Status"
          subtitle="Queried live from /api/health."
          right={
            <Badge tone={health?.ok ? "emerald" : "amber"}>
              {health ? (health.ok ? "All core systems operational" : "Degraded") : "Checking…"}
            </Badge>
          }
        >
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <div className="glass-inset rounded-2xl p-4">
              <div className="flex items-center justify-between">
                <span className="flex items-center gap-1.5 text-xs font-medium text-fg"><Radio className="h-3.5 w-3.5 text-emerald" /> BSC Testnet RPC</span>
                <Badge tone={health?.bscTestnetRpc?.connected ? "emerald" : "amber"}>
                  {health?.bscTestnetRpc?.connected ? "Online" : "Checking"}
                </Badge>
              </div>
              <div className="num mt-2 text-xs text-muted">
                Block #{health?.bscTestnetRpc?.blockNumber ?? "—"}
              </div>
              <div className="num mt-0.5 text-[11px] text-faint">
                {health?.bscTestnetRpc?.latencyMs !== undefined ? `${health.bscTestnetRpc.latencyMs}ms` : "—"}
                {health?.oracle ? ` · BNB $${health.oracle.priceUsd.toFixed(2)}` : ""}
              </div>
            </div>

            <div className="glass-inset rounded-2xl p-4">
              <div className="flex items-center justify-between">
                <span className="flex items-center gap-1.5 text-xs font-medium text-fg"><Zap className="h-3.5 w-3.5 text-gold" /> Zama Relayer</span>
                <Badge tone={health?.zamaRelayer?.reachable ? "emerald" : "amber"}>
                  {health?.zamaRelayer?.reachable ? "Reachable" : "Checking"}
                </Badge>
              </div>
              <div className="num mt-2 text-xs text-muted">relayer.testnet.zama.org</div>
              <div className="num mt-0.5 text-[11px] text-faint">
                HTTP {health?.zamaRelayer?.httpStatus ?? "—"} · {health?.zamaRelayer?.latencyMs !== undefined ? `${health.zamaRelayer.latencyMs}ms` : "—"}
              </div>
            </div>

            <div className="glass-inset rounded-2xl p-4">
              <div className="flex items-center justify-between">
                <span className="flex items-center gap-1.5 text-xs font-medium text-fg"><Database className="h-3.5 w-3.5 text-sky" /> Neon Postgres</span>
                <Badge tone={health?.neonPostgres?.connected ? "emerald" : "crimson"}>
                  {health?.neonPostgres?.connected ? "Connected" : "Checking"}
                </Badge>
              </div>
              <div className="num mt-2 text-xs text-muted">
                {health?.neonPostgres?.totalIndexedEvents !== undefined ? `${health.neonPostgres.totalIndexedEvents} indexed events` : "—"}
              </div>
              <div className="num mt-0.5 text-[11px] text-faint">
                {health?.neonPostgres?.latencyMs !== undefined ? `${health.neonPostgres.latencyMs}ms` : "—"}
                {health?.neonPostgres?.lastSyncedBlock ? ` · #${health.neonPostgres.lastSyncedBlock}` : ""}
              </div>
            </div>

            <div className="glass-inset rounded-2xl p-4">
              <div className="flex items-center justify-between">
                <span className="flex items-center gap-1.5 text-xs font-medium text-fg"><ShieldCheck className="h-3.5 w-3.5 text-amber" /> Rate Limit &amp; Cache</span>
                <Badge tone={health?.upstashRedis?.connected ? "emerald" : "sky"}>
                  {health?.upstashRedis?.connected ? "Upstash Redis" : "Active (Local)"}
                </Badge>
              </div>
              <div className="num mt-2 text-xs text-muted">
                {health?.upstashRedis?.mode ?? "sliding-window"}
              </div>
              <div className="num mt-0.5 text-[11px] text-faint">
                60 rpc/min · 30 api/min
              </div>
            </div>
          </div>
        </Panel>

        {/* Live Verified Contract Cards */}
        <Panel eyebrow="BNB Smart Chain Testnet · Chain ID 97" title="Deployed Contract Addresses">
          <div className="grid gap-3 md:grid-cols-2">
            {CONTRACTS.map((c) => (
              <div key={c.name} className="glass-inset flex flex-col justify-between gap-3 rounded-2xl p-4">
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="display text-sm font-semibold text-fg">{c.name}</span>
                    <a
                      href={addressUrl(c.address)}
                      target="_blank"
                      rel="noreferrer"
                      className="num inline-flex items-center gap-1 text-[11px] text-sky hover:underline"
                    >
                      BscScan <ExternalLink className="h-3 w-3" />
                    </a>
                  </div>
                  <p className="mt-1 text-xs text-muted">{c.role}</p>
                </div>
                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line pt-2.5">
                  <code className="num break-all text-[11px] text-fg">{c.address}</code>
                  <CopyAddress address={c.address} />
                </div>
              </div>
            ))}
          </div>
        </Panel>

        {/* 5 Enforced Security Invariants */}
        <Panel eyebrow="Smart contract design" title="5 Enforced Security Invariants">
          <div className="grid gap-3 md:grid-cols-2">
            {INVARIANTS.map((inv) => (
              <div key={inv.title} className="glass-inset rounded-2xl p-4">
                <div className="flex items-center gap-2 text-xs font-semibold text-fg">
                  <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald" />
                  <span>{inv.title}</span>
                </div>
                <p className="mt-2 text-xs leading-relaxed text-muted">{inv.body}</p>
              </div>
            ))}
          </div>
        </Panel>

        {/* Test Coverage & Verified Smoke Txs */}
        <Panel
          eyebrow="Verification"
          title="33/33 FHEVM Tests &amp; Live BSC Testnet Proof Transactions"
          right={<Badge tone="emerald">33 / 33 passing</Badge>}
        >
          <p className="mb-4 text-xs leading-relaxed text-muted">
            Automated Hardhat FHEVM test suite verifies 74.9% / 75.0% / 75.1% borrow boundaries, 80.0% liquidation
            thresholds, second-wallet ACL refusal, KMS proof validation, and pending-check lock enforcement. Below are
            live proof transactions executed on BSC Testnet:
          </p>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[540px] border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-line text-[10px] uppercase tracking-[0.14em] text-faint">
                  <th className="py-2 pr-4">Flow &amp; Action</th>
                  <th className="py-2 pr-4">Verified Outcome</th>
                  <th className="py-2">BscScan Tx</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {SMOKE_TXS.map((t) => (
                  <tr key={t.hash}>
                    <td className="py-2.5 pr-4 font-medium text-fg">{t.step}</td>
                    <td className="num py-2.5 pr-4 text-muted">{t.result}</td>
                    <td className="py-2.5">
                      <TxLink hash={t.hash} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Panel>
      </main>
      <Footer />
    </div>
  );
}
