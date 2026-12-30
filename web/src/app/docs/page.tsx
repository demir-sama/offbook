"use client";

import Link from "next/link";
import { ArrowUpRight, BookOpen, Cpu, Database, Lock, Server, Shield } from "lucide-react";
import { Header } from "@/components/Header";
import { Footer } from "@/components/Footer";
import { Badge, Panel } from "@/components/ui";

const SECTIONS = [
  { id: "architecture", label: "Architecture" },
  { id: "confidentiality", label: "Confidentiality Matrix" },
  { id: "contracts", label: "Smart Contracts" },
  { id: "api", label: "Backend & API" },
  { id: "mainnet", label: "Mainnet Roadmap" },
] as const;

const MATRIX = [
  { field: "Collateral balance (cWBNB)", borrower: "Plaintext (EIP-712 session)", bot: "Encrypted bytes32 handle", db: "Handle metadata only (0 plaintext)" },
  { field: "Debt balance (cUSDCMock)", borrower: "Plaintext (EIP-712 session)", bot: "Encrypted bytes32 handle", db: "Handle metadata only (0 plaintext)" },
  { field: "Current LTV (%)", borrower: "Computed locally in browser", bot: "HIDDEN", db: "Never stored" },
  { field: "Liquidation Price ($)", borrower: "Computed locally in browser", bot: "HIDDEN", db: "Never stored" },
  { field: "Liquidation Check Result", borrower: "Single boolean (true/false)", bot: "Single boolean (only after check)", db: "Healthy / Liquidated event count" },
  { field: "BNB/USD Oracle Price", borrower: "Public", bot: "Public", db: "Indexed in oracle_snapshots" },
];

const ENDPOINTS = [
  {
    method: "GET",
    path: "/api/health",
    desc: "Live 4-pillar infrastructure health: BSC Testnet RPC (block & latency), Zama Relayer reachability, Neon Postgres indexer stats, and Upstash Redis status.",
  },
  {
    method: "GET",
    path: "/api/stats",
    desc: "Aggregated protocol telemetry from Neon Postgres (cached 15s): total encrypted operations, breakdown by event type, unique borrowers, and oracle price-shock history.",
  },
  {
    method: "GET",
    path: "/api/activity?limit=25",
    desc: "Filterable, paginated encrypted event feed (?event=...&borrower=...) served from Neon Postgres with lock-guarded incremental sync and RPC fallback.",
  },
  {
    method: "GET",
    path: "/api/keeper",
    desc: "Blind Liquidation Keeper monitor: inspects indexed LiquidationCheckRequested events and cross-checks onchain pendingLiquidationCheck(borrower) for KMS settlement.",
  },
  {
    method: "POST",
    path: "/api/indexer/sync",
    desc: "Triggers a rate-limited, lock-guarded incremental sync of OffBookVault and TestnetDemoOracle events from BSC Testnet into Neon Postgres.",
  },
  {
    method: "POST",
    path: "/api/rpc",
    desc: "Zod-validated JSON-RPC failover proxy (reads + eth_sendRawTransaction) across 8 BSC Testnet nodes with 600 req/60s sliding-window rate limiting and short caching for chainId, blockNumber, and gasPrice.",
  },
];

export default function DocsPage() {
  return (
    <div className="flex min-h-screen flex-col">
      <Header />
      <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-6">
        <div className="mb-6">
          <Badge tone="sky"><BookOpen className="h-3 w-3" /> Technical Documentation</Badge>
          <h1 className="display mt-2 text-[28px] font-semibold tracking-[-0.03em] text-fg sm:text-[38px]">
            OffBook Architecture, Contracts &amp; API Reference
          </h1>
          <p className="mt-2 max-w-2xl text-sm text-muted">
            Everything judges and developers need to verify how OffBook encrypts borrowing on BNB Chain and indexes
            public event telemetry without storing a single byte of plaintext user size.
          </p>
        </div>

        <div className="grid gap-6 lg:grid-cols-[220px_1fr]">
          {/* Sticky left anchor nav */}
          <aside className="hidden lg:block">
            <nav className="glass sticky top-[84px] rounded-2xl p-3" aria-label="Documentation sections">
              <div className="num px-2.5 pb-2 text-[10px] uppercase tracking-[0.2em] text-faint">On this page</div>
              <ul className="space-y-1">
                {SECTIONS.map((s) => (
                  <li key={s.id}>
                    <a
                      href={`#${s.id}`}
                      className="block rounded-xl px-2.5 py-2 text-xs font-medium text-muted transition-colors hover:bg-panel hover:text-fg"
                    >
                      {s.label}
                    </a>
                  </li>
                ))}
              </ul>
            </nav>
          </aside>

          {/* Main docs content */}
          <div className="min-w-0 space-y-6">
            {/* Architecture */}
            <div id="architecture" className="scroll-mt-24">
              <Panel
                eyebrow="01 · System design"
                title={<span className="flex items-center gap-2"><Cpu className="h-4 w-4 text-emerald" /> End-to-End Architecture</span>}
                subtitle="Client-side encryption, onchain FHEVM execution, KMS threshold decryption, and persistent Postgres indexing."
              >
                <div className="glass-inset overflow-x-auto rounded-2xl p-4">
                  <svg viewBox="0 0 880 210" className="min-w-[680px] w-full" role="img" aria-label="OffBook architecture flow diagram">
                    <defs>
                      <marker id="arrow" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
                        <path d="M 0 1 L 10 5 L 0 9 z" fill="var(--emerald)" />
                      </marker>
                    </defs>
                    {/* Box 1: Browser */}
                    <rect x="12" y="28" width="190" height="148" rx="16" fill="var(--glass-inset-bg)" stroke="var(--emerald)" strokeOpacity="0.45" />
                    <text x="28" y="54" fill="var(--emerald)" fontSize="10" fontFamily="var(--font-jetbrains-mono)">01 · BORROWER BROWSER</text>
                    <text x="28" y="78" fill="var(--text)" fontSize="13" fontWeight="600">Next.js + Zama SDK</text>
                    <text x="28" y="102" fill="var(--muted)" fontSize="11">• Encrypt inputs (ZK proof)</text>
                    <text x="28" y="122" fill="var(--muted)" fontSize="11">• Sign EIP-712 permit</text>
                    <text x="28" y="142" fill="var(--muted)" fontSize="11">• Decrypt in memory only</text>

                    {/* Arrow 1 -> 2 */}
                    <line x1="202" y1="102" x2="246" y2="102" stroke="var(--emerald)" strokeWidth="1.5" markerEnd="url(#arrow)" />

                    {/* Box 2: Backend API */}
                    <rect x="252" y="28" width="195" height="148" rx="16" fill="var(--glass-inset-bg)" stroke="var(--sky)" strokeOpacity="0.45" />
                    <text x="268" y="54" fill="var(--sky)" fontSize="10" fontFamily="var(--font-jetbrains-mono)">02 · BACKEND &amp; INDEXER</text>
                    <text x="268" y="78" fill="var(--text)" fontSize="13" fontWeight="600">API + Neon + Redis</text>
                    <text x="268" y="102" fill="var(--muted)" fontSize="11">• Multi-RPC failover /api/rpc</text>
                    <text x="268" y="122" fill="var(--muted)" fontSize="11">• Neon Postgres event store</text>
                    <text x="268" y="142" fill="var(--muted)" fontSize="11">• Blind Keeper + rate limits</text>

                    {/* Arrow 2 -> 3 */}
                    <line x1="447" y1="102" x2="491" y2="102" stroke="var(--emerald)" strokeWidth="1.5" markerEnd="url(#arrow)" />

                    {/* Box 3: BSC Testnet */}
                    <rect x="497" y="28" width="175" height="148" rx="16" fill="var(--glass-inset-bg)" stroke="var(--amber)" strokeOpacity="0.45" />
                    <text x="513" y="54" fill="var(--amber)" fontSize="10" fontFamily="var(--font-jetbrains-mono)">03 · BSC TESTNET (97)</text>
                    <text x="513" y="78" fill="var(--text)" fontSize="13" fontWeight="600">OffBookVault</text>
                    <text x="513" y="102" fill="var(--muted)" fontSize="11">• ERC-7984 cWBNB/cUSDC</text>
                    <text x="513" y="122" fill="var(--muted)" fontSize="11">• Branchless FHE.select</text>
                    <text x="513" y="142" fill="var(--muted)" fontSize="11">• euint128 LTV checks</text>

                    {/* Arrow 3 -> 4 */}
                    <line x1="672" y1="102" x2="710" y2="102" stroke="var(--emerald)" strokeWidth="1.5" markerEnd="url(#arrow)" />

                    {/* Box 4: Zama Coprocessor */}
                    <rect x="716" y="28" width="152" height="148" rx="16" fill="var(--glass-inset-bg)" stroke="var(--emerald)" strokeOpacity="0.45" />
                    <text x="730" y="54" fill="var(--emerald)" fontSize="10" fontFamily="var(--font-jetbrains-mono)">04 · ZAMA FHEVM</text>
                    <text x="730" y="78" fill="var(--text)" fontSize="13" fontWeight="600">Relayer &amp; KMS</text>
                    <text x="730" y="102" fill="var(--muted)" fontSize="11">• Re-encrypt to owner</text>
                    <text x="730" y="122" fill="var(--muted)" fontSize="11">• Public 1-bit KMS proof</text>
                    <text x="730" y="142" fill="var(--muted)" fontSize="11">• Enforces handle ACLs</text>
                  </svg>
                </div>
              </Panel>
            </div>

            {/* Confidentiality Matrix */}
            <div id="confidentiality" className="scroll-mt-24">
              <Panel
                eyebrow="02 · Privacy guarantees"
                title={<span className="flex items-center gap-2"><Lock className="h-4 w-4 text-gold" /> Confidentiality Matrix</span>}
                subtitle="Exact visibility of every protocol field across Borrower, Public MEV Bots, and our Backend Database."
              >
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[600px] border-collapse text-left text-xs">
                    <thead>
                      <tr className="border-b border-line text-[10px] uppercase tracking-[0.14em] text-faint">
                        <th className="py-2.5 pr-4">Field</th>
                        <th className="py-2.5 pr-4 text-emerald">Borrower (Owner)</th>
                        <th className="py-2.5 pr-4 text-amber">Public / MEV Bot</th>
                        <th className="py-2.5 text-sky">Backend DB (Neon / Redis)</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-line">
                      {MATRIX.map((row) => (
                        <tr key={row.field}>
                          <td className="py-3 pr-4 font-medium text-fg">{row.field}</td>
                          <td className="py-3 pr-4 text-muted">{row.borrower}</td>
                          <td className="num py-3 pr-4 text-amber">{row.bot}</td>
                          <td className="py-3 text-muted">{row.db}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </Panel>
            </div>

            {/* Smart Contracts Reference */}
            <div id="contracts" className="scroll-mt-24">
              <Panel
                eyebrow="03 · Onchain layer"
                title={<span className="flex items-center gap-2"><Shield className="h-4 w-4 text-emerald" /> Smart Contracts Reference</span>}
              >
                <div className="space-y-4 text-xs">
                  <div className="glass-inset rounded-2xl p-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="num text-sm font-semibold text-fg">OffBookVault.sol</span>
                      <div className="flex gap-1.5">
                        <Badge tone="emerald">MAX_LTV_BPS = 7500</Badge>
                        <Badge tone="amber">LIQUIDATION_LTV_BPS = 8000</Badge>
                      </div>
                    </div>
                    <ul className="mt-3 space-y-1.5 text-muted">
                      <li><code className="num text-fg">deposit(externalEuint64, bytes)</code> — Transfers encrypted cWBNB into the vault and increments the borrower&apos;s encrypted collateral handle.</li>
                      <li><code className="num text-fg">borrow(externalEuint64, bytes)</code> — Verifies 75% LTV in <code className="num text-fg">euint128</code> using branchless <code className="num text-fg">FHE.select</code>; unsafe requests transfer an encrypted 0.</li>
                      <li><code className="num text-fg">repay(externalEuint64, bytes)</code> — Caps repayment at current encrypted debt via <code className="num text-fg">FHE.min</code> so borrowers never overpay.</li>
                      <li><code className="num text-fg">withdraw(externalEuint64, bytes)</code> — Releases collateral only if remaining encrypted LTV stays ≤ 75%.</li>
                      <li><code className="num text-fg">checkLiquidation(address)</code> — Computes encrypted boolean <code className="num text-fg">LTV &gt; 80%</code>, marks it publicly decryptable, and locks position mutations until settled.</li>
                      <li><code className="num text-fg">settleLiquidation(address, uint256, bool, bytes)</code> — Verifies Zama KMS threshold proof with <code className="num text-fg">FHE.checkSignatures</code>; liquidates if true, unlocks cleanly if false.</li>
                    </ul>
                  </div>

                  <div className="grid gap-3 sm:grid-cols-2">
                    <div className="glass-inset rounded-2xl p-4">
                      <div className="num text-sm font-semibold text-fg">CWBNB.sol (ERC-7984)</div>
                      <p className="mt-1.5 leading-relaxed text-muted">
                        OpenZeppelin Confidential Token representing encrypted WBNB collateral (6 decimals). Includes a
                        testnet <code className="num text-fg">faucetMint</code> helper and time-bound operator approvals via <code className="num text-fg">setOperator</code>.
                      </p>
                    </div>
                    <div className="glass-inset rounded-2xl p-4">
                      <div className="num text-sm font-semibold text-fg">TestnetDemoOracle.sol (IPriceOracle)</div>
                      <p className="mt-1.5 leading-relaxed text-muted">
                        Implements <code className="num text-fg">IPriceOracle.getPrice()</code> (6-decimal USD). Permissionless crash
                        buttons (−10%, −25%, −40%, Reset $600) let judges test blind liquidations live on testnet.
                      </p>
                    </div>
                  </div>
                </div>
              </Panel>
            </div>

            {/* Backend & API Reference */}
            <div id="api" className="scroll-mt-24">
              <Panel
                eyebrow="04 · Server engineering"
                title={<span className="flex items-center gap-2"><Server className="h-4 w-4 text-sky" /> Backend &amp; API Reference</span>}
                subtitle="Backed by Neon Postgres persistent event indexing, multi-RPC failover, and sliding-window rate limiting."
              >
                <div className="grid gap-3 sm:grid-cols-2">
                  {ENDPOINTS.map((ep) => (
                    <div key={ep.path} className="glass-inset flex flex-col justify-between rounded-2xl p-4">
                      <div>
                        <div className="flex items-center justify-between gap-2">
                          <span className="num text-xs font-semibold text-fg">{ep.path}</span>
                          <Badge tone={ep.method === "POST" ? "amber" : "emerald"}>{ep.method}</Badge>
                        </div>
                        <p className="mt-2 text-xs leading-relaxed text-muted">{ep.desc}</p>
                      </div>
                      {ep.method === "GET" && (
                        <div className="mt-3">
                          <a
                            href={ep.path}
                            target="_blank"
                            rel="noreferrer"
                            className="num inline-flex items-center gap-1 text-[11px] text-sky hover:underline"
                          >
                            Open live JSON <ArrowUpRight className="h-3 w-3" />
                          </a>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              </Panel>
            </div>

            {/* Mainnet Readiness Roadmap */}
            <div id="mainnet" className="scroll-mt-24">
              <Panel
                eyebrow="05 · Production path"
                title={<span className="flex items-center gap-2"><Database className="h-4 w-4 text-amber" /> Mainnet Readiness Roadmap</span>}
              >
                <ul className="space-y-2.5 text-xs leading-relaxed text-muted">
                  <li>
                    <strong className="text-fg">1. Oracle Adapter Swap:</strong> Replace <code className="num text-fg">TestnetDemoOracle</code> behind
                    the <code className="num text-fg">IPriceOracle</code> interface with a Chainlink / Pyth BNB/USD feed adapter enforcing staleness bounds and circuit breakers.
                  </li>
                  <li>
                    <strong className="text-fg">2. Governance &amp; Emergency Controls:</strong> Transfer vault parameter management to a timelocked multisig with pause-only circuit breakers (never able to decrypt borrower handles).
                  </li>
                  <li>
                    <strong className="text-fg">3. Liquidation Auction &amp; Incentives:</strong> Add partial encrypted liquidation and keeper fee splits funded from seized collateral.
                  </li>
                  <li>
                    <strong className="text-fg">4. Security Audit:</strong> Formal verification of FHE arithmetic bounds, ACL grants, and KMS signature replay checks prior to BNB Mainnet launch.
                  </li>
                </ul>
                <div className="mt-4">
                  <Link href="/security" className="num inline-flex items-center gap-1 text-xs text-emerald hover:underline">
                    View verified contracts, invariants &amp; live health →
                  </Link>
                </div>
              </Panel>
            </div>
          </div>
        </div>
      </main>
      <Footer />
    </div>
  );
}
