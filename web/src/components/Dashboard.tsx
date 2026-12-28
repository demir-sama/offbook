"use client";

import { useState } from "react";
import { Eye, EyeOff, Lock, RefreshCw, ShieldAlert, Sparkles, Wallet } from "lucide-react";
import { useConnection } from "wagmi";
import { useWalletModal } from "./WalletModal";
import { ScrollScaleVisual } from "./KineticText";
import { useProtocolData, useWalletState, useVaultActivity } from "@/lib/use-offbook";
import { useSession } from "@/lib/session";
import { useTxLog } from "@/lib/tx-log";
import { addresses, contractsDeployed } from "@/lib/deployments";
import { ZERO_HANDLE } from "@/lib/constants";
import { formatBps, formatToken, formatUsdPrice, liquidationPrice, ltvBps, shortHex } from "@/lib/math";
import { AddressLink, Badge, Button, LtvGauge, Notice, Panel, Scramble, Stat, Stepper, TxLink, type Step } from "./ui";

const DEMO_COLLATERAL_HANDLE = "0x9c4e7f21a8b3d054e619c8a72f5e41d0b83a96c2e4170f5d8b2a6c9e31f47b12";
const DEMO_DEBT_HANDLE = "0x4a81b6e90c3f72d58a14e9b06c73f2a5d8e1094b7c26f3a8e50d1b9c64a7f203";

function handlesOf(d: ReturnType<typeof useProtocolData>["data"]) {
  return {
    collateralHandle: d?.collateralHandle,
    debtHandle: d?.debtHandle,
    cwbnbBalanceHandle: d?.cwbnbBalanceHandle,
    cusdcBalanceHandle: d?.cusdcBalanceHandle,
  };
}

export function PrivateView() {
  const { address } = useConnection();
  const { ready, isConnected } = useWalletState();
  const walletModal = useWalletModal();
  const data = useProtocolData();
  const { session, phase, error, decrypt, clearSession } = useSession();
  const d = data.data;

  const mine = session && address && session.owner.toLowerCase() === address.toLowerCase() ? session : null;
  const stale = !!mine && !!d && (mine.collateralHandle !== d.collateralHandle || mine.debtHandle !== d.debtHandle);
  const busy = phase === "permit" || phase === "relayer";

  const price = d?.price ?? 600_000_000n;
  const ltv = mine ? ltvBps(mine.collateral, mine.debt, price) : null;
  const liq = mine ? liquidationPrice(mine.collateral, mine.debt) : null;

  const steps: Step[] = [
    { label: "Sign EIP-712 permit", state: phase === "permit" ? "active" : phase === "rejected" ? "error" : phase === "relayer" || phase === "done" ? "done" : "idle" },
    { label: "Zama relayer re-encrypts", state: phase === "relayer" ? "active" : phase === "done" ? "done" : phase === "error" ? "error" : "idle" },
    { label: "Decrypt in browser", state: phase === "done" ? "done" : "idle" },
  ];

  return (
    <Panel
      eyebrow="Borrower private view"
      title={<span className="flex items-center gap-2"><Eye className="h-4 w-4 text-emerald" /> What you see</span>}
      subtitle="Only your wallet can decrypt these numbers locally in your browser."
      right={
        mine ? (
          <Badge tone="emerald">Decrypted · session only</Badge>
        ) : !isConnected ? (
          <Badge tone="sky"><Sparkles className="h-3 w-3" /> Example Preview</Badge>
        ) : (
          <Badge><Lock className="h-3 w-3" /> Encrypted</Badge>
        )
      }
      tone="warm"
      className="h-full"
    >
      {!isConnected ? (
        <div className="space-y-4">
          <Notice tone="sky">
            <strong>Example Preview · Connect wallet for your live vault.</strong> This shows how a decrypted position
            looks privately to the borrower while bots on the right see only ciphertext.
          </Notice>
          <div className="grid grid-cols-2 gap-2.5">
            <Stat label="Collateral" value={<>2.00 <span className="text-xs text-muted">cWBNB</span></>} sub="Encrypted ERC-7984" />
            <Stat label="Debt" value={<>$800.00 <span className="text-xs text-muted">cUSDC</span></>} sub="Borrowed privately" />
            <Stat label="Current LTV" value="66.7%" tone="emerald" sub={`Oracle ${formatUsdPrice(price)} / BNB`} />
            <Stat label="Est. liquidation price" value="$500.00" sub="Hidden from MEV bots" />
          </div>
          <LtvGauge ltv={66.7} />
          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
            <span className="text-xs text-muted">Ready to open your own encrypted vault?</span>
            <Button
              variant="primary"
              onClick={(e) => walletModal.open(e.currentTarget)}
            >
              <Wallet className="h-3.5 w-3.5" /> Connect Wallet
            </Button>
          </div>
        </div>
      ) : !mine ? (
        <div className="space-y-4">
          <div className="glass-inset relative overflow-hidden rounded-2xl px-4 py-9 text-center">
            <div
              className="pointer-events-none absolute inset-0 opacity-40"
              aria-hidden="true"
              style={{ background: "radial-gradient(60% 80% at 50% 0%, rgba(243,186,47,0.18), transparent 70%)" }}
            />
            <div className="glass-inset relative mx-auto flex h-12 w-12 items-center justify-center rounded-full">
              <Lock className="h-5 w-5 text-gold" />
            </div>
            <div className="mt-3 text-sm font-medium text-fg">Encrypted · EIP-712 signature required</div>
            <p className="mx-auto mt-1 max-w-sm text-xs text-muted">
              Only the wallet that owns this position can decrypt it. The decryption key stays in memory for this
              session and is never written to localStorage.
            </p>
            <div className="mt-4">
              <Button variant="primary" disabled={!ready} loading={busy} onClick={() => decrypt(handlesOf(d))}>
                Decrypt My Position
              </Button>
            </div>
          </div>
          {(busy || phase === "rejected" || phase === "error") && <Stepper steps={steps} />}
          {phase === "relayer" && <Notice tone="sky">Waiting on the Zama relayer. This can take a few seconds; keep this tab open.</Notice>}
          {error && (
            <Notice tone={phase === "rejected" ? "amber" : "crimson"}>
              {error}{" "}
              <button className="underline" onClick={() => decrypt(handlesOf(d))}>Retry</button>
            </Notice>
          )}
        </div>
      ) : (
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-2.5">
            <Stat label="Collateral" value={<><Scramble text={formatToken(mine.collateral)} /> <span className="text-xs text-muted">cWBNB</span></>} />
            <Stat label="Debt" value={<><Scramble text={formatToken(mine.debt)} /> <span className="text-xs text-muted">cUSDCMock</span></>} />
            <Stat
              label="Current LTV"
              value={formatBps(ltv)}
              tone={ltv !== null && ltv > 80 ? "crimson" : ltv !== null && ltv > 75 ? "amber" : "emerald"}
              sub={`Oracle ${formatUsdPrice(price)} / BNB`}
            />
            <Stat
              label="Est. liquidation price"
              value={mine.debt === 0n ? "No debt" : liq === null ? "—" : formatUsdPrice(liq)}
              sub="Price where LTV hits 80%"
            />
          </div>
          <LtvGauge ltv={ltv} />
          <div className="grid grid-cols-2 gap-2 text-xs text-muted">
            <div>Wallet cWBNB: <span className="num text-fg">{formatToken(mine.cwbnbBalance)}</span></div>
            <div>Wallet cUSDCMock: <span className="num text-fg">{formatToken(mine.cusdcBalance)}</span></div>
          </div>
          {stale && <Notice tone="amber">Your onchain position changed since this decryption. Refresh to see current values.</Notice>}
          {d?.pending && <Notice tone="amber">A liquidation check is pending for this position. Deposits, borrows, repays and withdrawals are locked until it settles.</Notice>}
          <div className="flex flex-wrap gap-2">
            <Button loading={busy} disabled={!ready} onClick={() => decrypt(handlesOf(d))}>
              <RefreshCw className="h-3.5 w-3.5" /> Refresh
            </Button>
            <Button variant="ghost" onClick={() => clearSession()}>Clear Session Key</Button>
          </div>
          {error && <Notice tone="crimson">{error}</Notice>}
        </div>
      )}
    </Panel>
  );
}

function HandleRow({ label, handle, preview }: { label: string; handle?: string; preview?: boolean }) {
  const empty = !handle || handle.toLowerCase() === ZERO_HANDLE;
  if (!contractsDeployed) {
    return (
      <div className="flex flex-col gap-1 border-b border-line py-2.5 last:border-0 sm:flex-row sm:items-center sm:justify-between">
        <span className="text-xs text-muted">{label}</span>
        <span className="num text-xs text-faint">awaiting deployment</span>
      </div>
    );
  }
  return (
    <div className="flex flex-col gap-1 border-b border-line py-2.5 last:border-0 sm:flex-row sm:items-center sm:justify-between">
      <span className="text-xs text-muted">{label}</span>
      <span className="num break-all text-xs text-fg">
        {empty ? (
          <span className="text-faint">no position (0x0…0)</span>
        ) : (
          <span className="inline-flex flex-wrap items-center justify-end gap-2">
            <span className="redacted w-16" aria-hidden="true" />
            <span className="font-medium text-amber">ENCRYPTED</span>
            <span className="text-muted">({shortHex(handle!, 8, 4)}){preview ? " · preview" : ""}</span>
          </span>
        )}
      </span>
    </div>
  );
}

export function PublicView() {
  const { address } = useConnection();
  const { isConnected } = useWalletState();
  const data = useProtocolData();
  const d = data.data;
  const log = useTxLog();
  const activity = useVaultActivity();
  const { decrypt, phase, error } = useSession();
  const [tested, setTested] = useState(false);

  const collateralHandle = isConnected ? d?.collateralHandle : DEMO_COLLATERAL_HANDLE;
  const debtHandle = isConnected ? d?.debtHandle : DEMO_DEBT_HANDLE;

  return (
    <Panel
      eyebrow="Public / bot scanner view"
      title={<span className="flex items-center gap-2"><EyeOff className="h-4 w-4 text-amber" /> What onchain trackers &amp; bots see</span>}
      subtitle="Every block explorer, whale tracker, and MEV bot sees only opaque ciphertext handles."
      right={<Badge tone="amber">Ciphertext only</Badge>}
      tone="smoked"
      className="h-full"
    >
      <div className="space-y-4">
        <div className="scanner-box flex items-center justify-between rounded-xl px-3 py-2">
          <span className="num text-[10px] uppercase tracking-[0.18em] text-faint">
            {isConnected ? "Scanner feed · live wallet" : "Scanner feed · example preview"}
          </span>
          <span className="num flex items-center gap-1.5 text-[10px] uppercase tracking-[0.14em] text-crimson">
            <span className="inline-flex h-1.5 w-1.5 rounded-full bg-crimson" />
            Watching
          </span>
        </div>

        <div>
          <HandleRow label="Collateral handle" handle={collateralHandle} preview={!isConnected} />
          <HandleRow label="Debt handle" handle={debtHandle} preview={!isConnected} />
          {[
            ["LTV", "HIDDEN"],
            ["Liquidation Price", "HIDDEN"],
            ["Distance to Liquidation", "UNKNOWN"],
          ].map(([k, v]) => (
            <div key={k} className="flex items-center justify-between border-b border-line py-2.5 last:border-0">
              <span className="text-xs text-muted">{k}</span>
              <span className="num inline-flex items-center gap-2 text-xs font-medium text-amber">
                <span className="redacted w-12" aria-hidden="true" />
                {v}
              </span>
            </div>
          ))}
          <div className="flex items-center justify-between py-2.5">
            <span className="text-xs text-muted">Pending liquidation check</span>
            <span className="num text-xs text-fg">{d ? (d.pending ? `true · request #${d.requestId}` : "false") : "false"}</span>
          </div>
        </div>

        <div className="scanner-box rounded-2xl p-3.5">
          <div className="flex items-center gap-2 text-xs font-medium text-fg">
            <ShieldAlert className="h-3.5 w-3.5 text-amber" /> Second wallet privacy test
          </div>
          <p className="mt-1 text-xs text-muted">
            Switch MetaMask to any other account and press Decrypt. The Zama ACL only grants these handles to
            OffBookVault and the owning borrower, so the relayer refuses and nothing is revealed.
          </p>
          <div className="mt-2.5 flex flex-wrap items-center gap-2">
            <Button
              disabled={!address || !contractsDeployed || phase === "permit" || phase === "relayer"}
              onClick={async () => {
                setTested(true);
                await decrypt({ collateralHandle: d?.collateralHandle, debtHandle: d?.debtHandle });
              }}
            >
              Try decrypting as {address ? shortHex(address, 6, 4) : "connected wallet"}
            </Button>
            {tested && error && <span className="text-xs text-emerald">Refused: {error}</span>}
          </div>
        </div>

        <div>
          <div className="mb-2 flex items-center justify-between">
            <span className="text-xs font-medium text-fg">Recent onchain transactions</span>
            {activity.isLive ? (
              <span className="num inline-flex items-center gap-1.5 rounded-full border border-emerald/35 bg-emerald/10 px-2 py-0.5 text-[11px] font-semibold uppercase tracking-[0.12em] text-emerald">
                <span className="live-dot" aria-hidden="true" /> Live Stream
              </span>
            ) : (
              <span className="num text-[11px] text-faint">Indexed in Neon Postgres</span>
            )}
          </div>
          {activity.data && activity.data.length > 0 && (
            <ul className="scanner-box mb-2 divide-y divide-line rounded-xl">
              {activity.data.slice(0, 6).map((e, i) => (
                <li key={e.hash + i} className="flex flex-col gap-1 px-3 py-2.5 text-xs sm:flex-row sm:items-center sm:justify-between sm:gap-2 sm:py-2">
                  <span className="text-muted">
                    {e.label}
                    {e.borrower && address && e.borrower.toLowerCase() === address.toLowerCase()
                      ? " · you"
                      : e.borrower
                        ? ` · ${shortHex(e.borrower, 6, 4)}`
                        : ""}
                  </span>
                  <span className="flex items-center gap-2 whitespace-nowrap">
                    <span className="num text-faint">#{e.block.toString()}</span>
                    <TxLink hash={e.hash} label={shortHex(e.hash, 8, 6)} />
                  </span>
                </li>
              ))}
            </ul>
          )}
          {activity.data && activity.data.length > 0 && log.entries.length > 0 && (
            <div className="mb-1 text-[11px] text-faint">Sent from this session</div>
          )}
          {log.entries.length === 0 ? (
            activity.data && activity.data.length > 0 ? null : (
              <div className="rounded-xl border border-dashed border-line px-3 py-4 text-center text-xs text-faint">
                {contractsDeployed ? "No recent vault transactions." : "Vault not deployed yet."}
              </div>
            )
          ) : (
            <ul className="scanner-box divide-y divide-line rounded-xl">
              {log.entries.map((e) => (
                <li key={e.hash} className="flex items-center justify-between gap-2 px-3 py-2 text-xs">
                  <span className="text-muted">{e.label}</span>
                  <span className="flex items-center gap-2">
                    <Badge tone={e.status === "confirmed" ? "emerald" : e.status === "reverted" ? "crimson" : "amber"}>
                      {e.status}
                    </Badge>
                    <TxLink hash={e.hash} />
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>

        {contractsDeployed && (
          <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted">
            <span>Vault <AddressLink address={addresses.vault} /></span>
            <span>cWBNB <AddressLink address={addresses.cwbnb} /></span>
            <span>Oracle <AddressLink address={addresses.oracle} /></span>
            <span>cUSDCMock <AddressLink address={addresses.cUSDCMock} /></span>
          </div>
        )}
      </div>
    </Panel>
  );
}

export function SplitDashboard() {
  return (
    <ScrollScaleVisual>
      <div className="grid gap-4 lg:grid-cols-2">
        <PrivateView />
        <PublicView />
      </div>
    </ScrollScaleVisual>
  );
}
