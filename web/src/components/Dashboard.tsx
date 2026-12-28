"use client";

import { useState } from "react";
import { Eye, EyeOff, Lock, RefreshCw, ShieldAlert } from "lucide-react";
import { useConnection } from "wagmi";
import { useProtocolData, useWalletState, useVaultActivity } from "@/lib/use-offbook";
import { useSession } from "@/lib/session";
import { useTxLog } from "@/lib/tx-log";
import { addresses, contractsDeployed } from "@/lib/deployments";
import { ZERO_HANDLE } from "@/lib/constants";
import { formatBps, formatToken, formatUsdPrice, liquidationPrice, ltvBps, shortHex } from "@/lib/math";
import { AddressLink, Badge, Button, LtvGauge, Notice, Panel, Scramble, Stat, Stepper, TxLink, type Step } from "./ui";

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
  const { ready } = useWalletState();
  const data = useProtocolData();
  const { session, phase, error, decrypt, clearSession } = useSession();
  const d = data.data;

  const mine = session && address && session.owner.toLowerCase() === address.toLowerCase() ? session : null;
  const stale = !!mine && !!d && (mine.collateralHandle !== d.collateralHandle || mine.debtHandle !== d.debtHandle);
  const busy = phase === "permit" || phase === "relayer";

  const price = d?.price ?? 0n;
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
      right={mine ? <Badge tone="emerald">Decrypted · session only</Badge> : <Badge><Lock className="h-3 w-3" /> Encrypted</Badge>}
      tone="warm"
      className="h-full"
    >
      {!mine ? (
        <div className="space-y-4">
          <div className="glass-inset relative overflow-hidden rounded-2xl px-4 py-9 text-center">
            <div className="pointer-events-none absolute inset-0 opacity-40" aria-hidden="true" style={{ background: "radial-gradient(60% 80% at 50% 0%, rgba(243,186,47,0.16), transparent 70%)" }} />
            <div className="relative mx-auto flex h-12 w-12 items-center justify-center rounded-full border border-white/15 bg-white/[0.06] shadow-[inset_0_1px_0_rgba(255,255,255,0.3)]">
              <Lock className="h-5 w-5 text-gold" />
            </div>
            <div className="mt-2 text-sm text-fg">Encrypted · EIP-712 signature required</div>
            <p className="mx-auto mt-1 max-w-sm text-xs text-muted">
              Only the wallet that owns this position can decrypt it. The decryption key stays in memory for this session and is never written to localStorage.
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
          <div className="grid grid-cols-2 gap-2">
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

function HandleRow({ label, handle }: { label: string; handle?: string }) {
  const empty = !handle || handle.toLowerCase() === ZERO_HANDLE;
  if (!contractsDeployed) {
    return (
      <div className="flex flex-col gap-1 border-b border-line py-2 last:border-0 sm:flex-row sm:items-center sm:justify-between">
        <span className="text-xs text-muted">{label}</span>
        <span className="num text-xs text-faint">awaiting deployment</span>
      </div>
    );
  }
  return (
    <div className="flex flex-col gap-1 border-b border-line py-2 last:border-0 sm:flex-row sm:items-center sm:justify-between">
      <span className="text-xs text-muted">{label}</span>
      <span className="num break-all text-xs text-fg">
        {empty ? <span className="text-faint">no position (0x0…0)</span> : (
            <span className="inline-flex flex-wrap items-center justify-end gap-2">
              <span className="redacted w-16" aria-hidden="true" />
              <span className="text-amber">ENCRYPTED</span>
              <span className="text-muted">({shortHex(handle!, 10, 6)})</span>
            </span>
          )}
      </span>
    </div>
  );
}

export function PublicView() {
  const { address } = useConnection();
  const data = useProtocolData();
  const d = data.data;
  const log = useTxLog();
  const activity = useVaultActivity();
  const { decrypt, phase, error } = useSession();
  const [tested, setTested] = useState(false);

  return (
    <Panel
      eyebrow="Public / bot view"
      title={<span className="flex items-center gap-2"><EyeOff className="h-4 w-4 text-amber" /> What onchain trackers & bots see</span>}
      right={<Badge tone="amber">Ciphertext only</Badge>}
      tone="smoked"
      className="h-full"
    >
      <div className="space-y-4">
        <div className="flex items-center justify-between rounded-xl border border-white/[0.07] bg-black/30 px-3 py-2">
          <span className="num text-[10px] uppercase tracking-[0.18em] text-faint">Scanner feed · read-only</span>
          <span className="num flex items-center gap-1.5 text-[10px] uppercase tracking-[0.14em] text-crimson">
            <span className="relative flex h-1.5 w-1.5"><span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-crimson opacity-60" /><span className="relative inline-flex h-1.5 w-1.5 rounded-full bg-crimson" /></span>
            Watching
          </span>
        </div>
        <div>
          <HandleRow label="Collateral handle" handle={d?.collateralHandle} />
          <HandleRow label="Debt handle" handle={d?.debtHandle} />
          {[
            ["LTV", "HIDDEN"],
            ["Liquidation Price", "HIDDEN"],
            ["Distance to Liquidation", "UNKNOWN"],
          ].map(([k, v]) => (
            <div key={k} className="flex items-center justify-between border-b border-line py-2 last:border-0">
              <span className="text-xs text-muted">{k}</span>
              <span className="num inline-flex items-center gap-2 text-xs text-amber"><span className="redacted w-12" aria-hidden="true" />{v}</span>
            </div>
          ))}
          <div className="flex items-center justify-between py-2">
            <span className="text-xs text-muted">Pending liquidation check</span>
            <span className="num text-xs text-fg">{d ? (d.pending ? `true · request #${d.requestId}` : "false") : "—"}</span>
          </div>
        </div>

        <div className="rounded-2xl border border-white/[0.08] bg-black/30 p-3.5">
          <div className="flex items-center gap-2 text-xs font-medium text-fg">
            <ShieldAlert className="h-3.5 w-3.5 text-amber" /> Second wallet privacy test
          </div>
          <p className="mt-1 text-xs text-muted">
            Switch MetaMask to a different account and press Decrypt. The Zama ACL only grants these handles to OffBookVault and the owning borrower, so the relayer refuses and nothing is revealed.
          </p>
          <div className="mt-2 flex flex-wrap items-center gap-2">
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
            <span className="text-xs font-medium text-fg">Recent transactions</span>
            <span className="text-[11px] text-faint">BSC Testnet · onchain</span>
          </div>
          {activity.data && activity.data.length > 0 && (
            <ul className="mb-2 divide-y divide-white/[0.06] rounded-xl border border-white/[0.08] bg-black/20">
              {activity.data.map((e, i) => (
                <li key={e.hash + i} className="flex items-center justify-between gap-2 px-3 py-2 text-xs">
                  <span className="text-muted">
                    {e.label}
                    {e.borrower && address && e.borrower.toLowerCase() === address.toLowerCase() ? " · you" : e.borrower ? ` · ${shortHex(e.borrower, 6, 4)}` : ""}
                  </span>
                  <span className="flex items-center gap-2">
                    <span className="num text-faint">#{e.block.toString()}</span>
                    <TxLink hash={e.hash} />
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
            <div className="rounded-xl border border-dashed border-white/10 px-3 py-4 text-center text-xs text-faint">{contractsDeployed ? "No recent vault transactions." : "Vault not deployed yet."}</div>
          )
          ) : (
            <ul className="divide-y divide-white/[0.06] rounded-xl border border-white/[0.08] bg-black/20">
              {log.entries.map((e) => (
                <li key={e.hash} className="flex items-center justify-between gap-2 px-3 py-2 text-xs">
                  <span className="text-muted">{e.label}</span>
                  <span className="flex items-center gap-2">
                    <Badge tone={e.status === "confirmed" ? "emerald" : e.status === "reverted" ? "crimson" : "amber"}>{e.status}</Badge>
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
    <div className="grid gap-4 lg:grid-cols-2">
      <PrivateView />
      <PublicView />
    </div>
  );
}
