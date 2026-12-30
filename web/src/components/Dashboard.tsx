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
import { useLanguage } from "./LanguageProvider";
import { APP_I18N, translateTxLabel } from "@/lib/app-i18n";
import { describeErrorLocalized } from "@/lib/errors";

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
  const { session, phase, error, errorRejected, decrypt, clearSession } = useSession();
  const { lang } = useLanguage();
  const x = APP_I18N[lang].dash;
  const errText = errorRejected
    ? APP_I18N[lang].errors.signatureRejected
    : error
      ? describeErrorLocalized(error, lang)
      : null;
  const d = data.data;

  const mine = session && address && session.owner.toLowerCase() === address.toLowerCase() ? session : null;
  const stale = !!mine && !!d && (mine.collateralHandle !== d.collateralHandle || mine.debtHandle !== d.debtHandle);
  const busy = phase === "permit" || phase === "relayer";

  const price = d?.price ?? 600_000_000n;
  const ltv = mine ? ltvBps(mine.collateral, mine.debt, price) : null;
  const liq = mine ? liquidationPrice(mine.collateral, mine.debt) : null;

  const steps: Step[] = [
    { label: x.stepSign, state: phase === "permit" ? "active" : phase === "rejected" ? "error" : phase === "relayer" || phase === "done" ? "done" : "idle" },
    { label: x.stepRelayer, state: phase === "relayer" ? "active" : phase === "done" ? "done" : phase === "error" ? "error" : "idle" },
    { label: x.stepDecrypt, state: phase === "done" ? "done" : "idle" },
  ];

  return (
    <Panel
      eyebrow={x.privateEyebrow}
      title={<span className="flex items-center gap-2"><Eye className="h-4 w-4 text-emerald" /> {x.whatYouSee}</span>}
      subtitle={x.privateSubtitle}
      right={
        mine ? (
          <Badge tone="emerald">{x.decryptedBadge}</Badge>
        ) : !isConnected ? (
          <Badge tone="sky"><Sparkles className="h-3 w-3" /> {x.exampleBadge}</Badge>
        ) : (
          <Badge><Lock className="h-3 w-3" /> {x.encryptedBadge}</Badge>
        )
      }
      tone="warm"
      className="h-full"
    >
      {!isConnected ? (
        <div className="space-y-4">
          <Notice tone="sky">
            <strong>{x.exampleTitle}</strong> {x.exampleBody}
          </Notice>
          <div className="grid grid-cols-2 gap-2.5">
            <Stat label={x.collateral} value={<>2.00 <span className="text-xs text-muted">cWBNB</span></>} sub={x.encryptedErc} />
            <Stat label={x.debt} value={<>$800.00 <span className="text-xs text-muted">cUSDC</span></>} sub={x.borrowedPrivately} />
            <Stat label={x.currentLtv} value="66.7%" tone="emerald" sub={`${x.oracle} ${formatUsdPrice(price)} / BNB`} />
            <Stat label={x.estLiqPrice} value="$500.00" sub={x.hiddenFromMev} />
          </div>
          <LtvGauge ltv={66.7} />
          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
            <span className="text-xs text-muted">{x.readyPrompt}</span>
            <Button
              variant="primary"
              onClick={(e) => walletModal.open(e.currentTarget)}
            >
              <Wallet className="h-3.5 w-3.5" /> {x.connectWallet}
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
            <div className="mt-3 text-sm font-medium text-fg">{x.lockedTitle}</div>
            <p className="mx-auto mt-1 max-w-sm text-xs text-muted">
              {x.lockedBody}
            </p>
            <div className="mt-4">
              <Button variant="primary" disabled={!ready} loading={busy} onClick={() => decrypt(handlesOf(d))}>
                {x.decryptMine}
              </Button>
            </div>
          </div>
          {(busy || phase === "rejected" || phase === "error") && <Stepper steps={steps} />}
          {phase === "relayer" && <Notice tone="sky">{x.relayerWait}</Notice>}
          {error != null && (
            <Notice tone={phase === "rejected" ? "amber" : "crimson"}>
              {errText}{" "}
              <button className="underline" onClick={() => decrypt(handlesOf(d))}>{x.retry}</button>
            </Notice>
          )}
        </div>
      ) : (
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-2.5">
            <Stat label={x.collateral} value={<><Scramble text={formatToken(mine.collateral)} /> <span className="text-xs text-muted">cWBNB</span></>} />
            <Stat label={x.debt} value={<><Scramble text={formatToken(mine.debt)} /> <span className="text-xs text-muted">cUSDCMock</span></>} />
            <Stat
              label={x.currentLtv}
              value={formatBps(ltv)}
              tone={ltv !== null && ltv > 80 ? "crimson" : ltv !== null && ltv > 75 ? "amber" : "emerald"}
              sub={`${x.oracle} ${formatUsdPrice(price)} / BNB`}
            />
            <Stat
              label={x.estLiqPrice}
              value={mine.debt === 0n ? APP_I18N[lang].common.noDebt : liq === null ? "—" : formatUsdPrice(liq)}
              sub={x.liqPriceSub}
            />
          </div>
          <LtvGauge ltv={ltv} />
          <div className="grid grid-cols-2 gap-2 text-xs text-muted">
            <div>{x.walletCwbnb} <span className="num text-fg">{formatToken(mine.cwbnbBalance)}</span></div>
            <div>{x.walletCusdc} <span className="num text-fg">{formatToken(mine.cusdcBalance)}</span></div>
          </div>
          {stale && <Notice tone="amber">{x.stale}</Notice>}
          {d?.pending && <Notice tone="amber">{x.pendingPrivate}</Notice>}
          <div className="flex flex-wrap gap-2">
            <Button loading={busy} disabled={!ready} onClick={() => decrypt(handlesOf(d))}>
              <RefreshCw className="h-3.5 w-3.5" /> {x.refresh}
            </Button>
            <Button variant="ghost" onClick={() => clearSession()}>{x.clearSession}</Button>
          </div>
          {error ? <Notice tone="crimson">{errText}</Notice> : null}
        </div>
      )}
    </Panel>
  );
}

function HandleRow({ label, handle, preview }: { label: string; handle?: string; preview?: boolean }) {
  const { lang } = useLanguage();
  const x = APP_I18N[lang].dash;
  const empty = !handle || handle.toLowerCase() === ZERO_HANDLE;
  if (!contractsDeployed) {
    return (
      <div className="flex flex-col gap-1 border-b border-line py-2.5 last:border-0 sm:flex-row sm:items-center sm:justify-between">
        <span className="text-xs text-muted">{label}</span>
        <span className="num text-xs text-faint">{x.awaitingDeployment}</span>
      </div>
    );
  }
  return (
    <div className="flex flex-col gap-1 border-b border-line py-2.5 last:border-0 sm:flex-row sm:items-center sm:justify-between">
      <span className="text-xs text-muted">{label}</span>
      <span className="num break-all text-xs text-fg">
        {empty ? (
          <span className="text-faint">{x.noPosition}</span>
        ) : (
          <span className="inline-flex flex-wrap items-center justify-end gap-2">
            <span className="redacted w-16" aria-hidden="true" />
            <span className="font-medium text-amber">{x.encryptedCaps}</span>
            <span className="text-muted">({shortHex(handle!, 8, 4)}){preview ? x.previewSuffix : ""}</span>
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
  const { decrypt, phase, error, errorRejected } = useSession();
  const { lang } = useLanguage();
  const x = APP_I18N[lang].dash;
  const errText = errorRejected
    ? APP_I18N[lang].errors.signatureRejected
    : error
      ? describeErrorLocalized(error, lang)
      : null;
  const [tested, setTested] = useState(false);

  const sessionEntries = address
    ? log.entries.filter((e) => !e.from || e.from.toLowerCase() === address.toLowerCase())
    : [];

  const collateralHandle = isConnected ? d?.collateralHandle : DEMO_COLLATERAL_HANDLE;
  const debtHandle = isConnected ? d?.debtHandle : DEMO_DEBT_HANDLE;

  return (
    <Panel
      eyebrow={x.publicEyebrow}
      title={<span className="flex items-center gap-2"><EyeOff className="h-4 w-4 text-amber" /> {x.whatBotsSee}</span>}
      subtitle={x.publicSubtitle}
      right={<Badge tone="amber">{x.ciphertextOnly}</Badge>}
      tone="smoked"
      className="h-full"
    >
      <div className="space-y-4">
        <div className="scanner-box flex items-center justify-between rounded-xl px-3 py-2">
          <span className="num text-[10px] uppercase tracking-[0.18em] text-faint">
            {isConnected ? x.feedLive : x.feedExample}
          </span>
          <span className="num flex items-center gap-1.5 text-[10px] uppercase tracking-[0.14em] text-crimson">
            <span className="inline-flex h-1.5 w-1.5 rounded-full bg-crimson" />
            {x.watching}
          </span>
        </div>

        <div>
          <HandleRow label={x.collateralHandle} handle={collateralHandle} preview={!isConnected} />
          <HandleRow label={x.debtHandle} handle={debtHandle} preview={!isConnected} />
          {[
            [x.ltv, x.hidden],
            [x.liquidationPrice, x.hidden],
            [x.distanceToLiq, x.unknown],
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
            <span className="text-xs text-muted">{x.pendingCheck}</span>
            <span className="num text-xs text-fg">{d ? (d.pending ? `${x.boolTrue} · ${x.requestWord} #${d.requestId}` : x.boolFalse) : x.boolFalse}</span>
          </div>
        </div>

        <div className="scanner-box rounded-2xl p-3.5">
          <div className="flex items-center gap-2 text-xs font-medium text-fg">
            <ShieldAlert className="h-3.5 w-3.5 text-amber" /> {x.secondWalletTitle}
          </div>
          <p className="mt-1 text-xs text-muted">
            {x.secondWalletBody}
          </p>
          <div className="mt-2.5 flex flex-wrap items-center gap-2">
            <Button
              disabled={!address || !contractsDeployed || phase === "permit" || phase === "relayer"}
              onClick={async () => {
                setTested(true);
                await decrypt({ collateralHandle: d?.collateralHandle, debtHandle: d?.debtHandle });
              }}
            >
              {x.tryDecryptAs} {address ? shortHex(address, 6, 4) : x.connectedWallet}
            </Button>
            {tested && error != null && !errorRejected && <span className="text-xs text-emerald">{x.refused} {errText}</span>}
            {tested && errorRejected && <span className="text-xs text-amber">{errText}</span>}
          </div>
        </div>

        <div>
          <div className="mb-2 flex items-center justify-between">
            <span className="text-xs font-medium text-fg">{x.recentTx}</span>
            {activity.isLive ? (
              <span className="num inline-flex items-center gap-1.5 rounded-full border border-emerald/35 bg-emerald/10 px-2 py-0.5 text-[11px] font-semibold uppercase tracking-[0.12em] text-emerald">
                <span className="live-dot" aria-hidden="true" /> {x.liveStream}
              </span>
            ) : (
              <span className="num text-[11px] text-faint">{x.indexed}</span>
            )}
          </div>
          {activity.data && activity.data.length > 0 && (
            <ul className="scanner-box mb-2 divide-y divide-line rounded-xl">
              {activity.data.slice(0, 6).map((e, i) => (
                <li key={e.hash + i} className="flex flex-col gap-1 px-3 py-2.5 text-xs sm:flex-row sm:items-center sm:justify-between sm:gap-2 sm:py-2">
                  <span className="text-muted">
                    {translateTxLabel(e.label, lang)}
                    {e.borrower && address && e.borrower.toLowerCase() === address.toLowerCase()
                      ? x.you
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
          {activity.data && activity.data.length > 0 && sessionEntries.length > 0 && (
            <div className="mb-1 text-[11px] text-faint">{x.sentFromSession}</div>
          )}
          {sessionEntries.length === 0 ? (
            activity.data && activity.data.length > 0 ? null : (
              <div className="rounded-xl border border-dashed border-line px-3 py-4 text-center text-xs text-faint">
                {contractsDeployed ? x.noRecentTx : x.vaultNotDeployed}
              </div>
            )
          ) : (
            <ul className="scanner-box divide-y divide-line rounded-xl">
              {sessionEntries.map((e) => (
                <li key={e.hash} className="flex items-center justify-between gap-2 px-3 py-2 text-xs">
                  <span className="text-muted">{translateTxLabel(e.label, lang)}</span>
                  <span className="flex items-center gap-2">
                    <Badge tone={e.status === "confirmed" ? "emerald" : e.status === "reverted" ? "crimson" : "amber"}>
                      {APP_I18N[lang].status[e.status]}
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
            <span>{x.vault} <AddressLink address={addresses.vault} /></span>
            <span>cWBNB <AddressLink address={addresses.cwbnb} /></span>
            <span>{x.oracleLink} <AddressLink address={addresses.oracle} /></span>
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
