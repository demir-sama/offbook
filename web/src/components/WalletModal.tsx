"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from "react";
import { createPortal } from "react-dom";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { useConnect, useConnectors, type Connector } from "wagmi";
import { Check, Copy, ExternalLink, Smartphone, Wallet, X } from "lucide-react";
import { walletConnectEnabled } from "@/lib/wagmi";
import { Button, cx } from "./ui";

type WalletModalCtx = { open: () => void; close: () => void; isOpen: boolean };
const Ctx = createContext<WalletModalCtx>({ open: () => {}, close: () => {}, isOpen: false });

export function useWalletModal() {
  return useContext(Ctx);
}

export function WalletModalProvider({ children }: { children: ReactNode }) {
  const [isOpen, setOpen] = useState(false);
  const open = useCallback(() => setOpen(true), []);
  const close = useCallback(() => setOpen(false), []);
  const value = useMemo(() => ({ open, close, isOpen }), [open, close, isOpen]);
  return (
    <Ctx.Provider value={value}>
      {children}
      <WalletModal key={isOpen ? "open" : "closed"} open={isOpen} onClose={close} />
    </Ctx.Provider>
  );
}

const noopSubscribe = () => () => {};

/** SSR-safe read of browser-only values. */
function useIsClient() {
  return useSyncExternalStore(noopSubscribe, () => true, () => false);
}

function currentDappTarget() {
  // Mobile wallet browsers should land straight inside the live vault at /app.
  if (typeof window === "undefined") {
    return { hostPath: "offbook-eight.vercel.app/app", href: "https://offbook-eight.vercel.app/app" };
  }
  const path = window.location.pathname;
  const targetPath = path === "/app" || path.startsWith("/app/") ? path : "/app";
  return { hostPath: window.location.host + targetPath, href: window.location.origin + targetPath };
}

function isMobileBrowser() {
  if (typeof navigator === "undefined") return false;
  return /android|iphone|ipad|ipod|mobile/i.test(navigator.userAgent);
}

function hasMetaMaskInjected(connectors: readonly Connector[]) {
  if (connectors.some((c) => c.id === "io.metamask" || /metamask/i.test(c.name))) return true;
  if (typeof window === "undefined") return false;
  const eth = (window as unknown as { ethereum?: { isMetaMask?: boolean; providers?: { isMetaMask?: boolean }[] } }).ethereum;
  if (!eth) return false;
  if (eth.isMetaMask) return true;
  return Array.isArray(eth.providers) && eth.providers.some((p) => p?.isMetaMask);
}

function WalletIcon({ connector, fallback }: { connector?: Connector; fallback: ReactNode }) {
  const [broken, setBroken] = useState(false);
  if (connector?.icon && !broken) {
    // EIP-6963 icons are data: URIs supplied by the wallet itself.
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={connector.icon} alt="" width={28} height={28} className="h-7 w-7 rounded-lg" onError={() => setBroken(true)} />;
  }
  return <>{fallback}</>;
}

function LetterBadge({ letter, className }: { letter: string; className: string }) {
  return (
    <span className={cx("inline-flex h-7 w-7 items-center justify-center rounded-lg text-sm font-bold", className)} aria-hidden="true">
      {letter}
    </span>
  );
}

function Row({
  icon,
  title,
  subtitle,
  badge,
  onClick,
  href,
  busy,
  disabled,
}: {
  icon: ReactNode;
  title: string;
  subtitle: string;
  badge?: string;
  onClick?: () => void;
  href?: string;
  busy?: boolean;
  disabled?: boolean;
}) {
  const inner = (
    <>
      <span className="flex h-11 w-11 flex-none items-center justify-center rounded-xl border border-line bg-panel">{icon}</span>
      <span className="min-w-0 flex-1 text-left">
        <span className="flex flex-wrap items-center gap-2">
          <span className="text-[16px] font-semibold text-fg">{title}</span>
          {badge && (
            <span className="num rounded-full border border-line px-2 py-0.5 text-[11px] font-medium uppercase tracking-[0.1em] text-muted">
              {badge}
            </span>
          )}
        </span>
        <span className="mt-0.5 block text-sm leading-snug text-muted">{subtitle}</span>
      </span>
      {busy ? (
        <span className="h-4 w-4 flex-none animate-spin rounded-full border-2 border-emerald border-t-transparent" />
      ) : href ? (
        <ExternalLink className="h-4 w-4 flex-none text-faint" />
      ) : (
        <span className="text-faint" aria-hidden="true">›</span>
      )}
    </>
  );
  const cls =
    "wallet-row group flex w-full min-h-[64px] items-center gap-3.5 rounded-2xl border border-line px-3.5 py-3 transition-colors hover:border-linestrong disabled:opacity-60";
  if (href) {
    return (
      <a href={href} target="_blank" rel="noopener noreferrer" className={cls} onClick={onClick}>
        {inner}
      </a>
    );
  }
  return (
    <button type="button" className={cls} onClick={onClick} disabled={disabled}>
      {inner}
    </button>
  );
}

function WalletModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const isClient = useIsClient();
  const reduce = useReducedMotion() ?? false;
  const connectors = useConnectors();
  const { connectAsync, isPending } = useConnect();
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [pendingUid, setPendingUid] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = prev;
      window.removeEventListener("keydown", onKey);
    };
  }, [open, onClose]);


  const detected = useMemo(
    () => connectors.filter((c) => c.type === "injected" && c.id !== "injected"),
    [connectors],
  );
  const genericInjected = connectors.find((c) => c.id === "injected");
  const coinbase = connectors.find((c) => c.id === "coinbaseWalletSDK" || c.type === "coinbaseWallet");
  const wc = connectors.find((c) => c.id === "walletConnect");

  const metaMaskDetected = isClient && hasMetaMaskInjected(connectors);
  const metaMaskConnector =
    detected.find((c) => c.id === "io.metamask" || /metamask/i.test(c.name)) ??
    (metaMaskDetected ? genericInjected : undefined);
  const mobile = isClient && isMobileBrowser();
  const { hostPath, href } = currentDappTarget();
  const metaMaskDeepLink = "https://metamask.app.link/dapp/" + hostPath;
  const trustDeepLink =
    "https://link.trustwallet.com/open_url?coin_id=20000714&url=" + encodeURIComponent(href);

  // Other detected wallets (exclude MetaMask which gets its own pinned row)
  const others = detected.filter((c) => !(c.id === "io.metamask" || /metamask/i.test(c.name)));
  const showGenericInjected = detected.length === 0 && isClient && Boolean((window as unknown as { ethereum?: unknown }).ethereum) && !metaMaskDetected;

  async function doConnect(connector: Connector | undefined) {
    if (!connector) return;
    setError(null);
    setPendingUid(connector.uid);
    try {
      await connectAsync({ connector });
      onClose();
    } catch (e) {
      const msg = e instanceof Error ? e.message.split("\n")[0]! : "Connection failed";
      setError(/rejected|denied/i.test(msg) ? "Connection request was cancelled in the wallet." : msg);
    } finally {
      setPendingUid(null);
    }
  }

  async function copyUrl() {
    try {
      await navigator.clipboard.writeText(href);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setError("Could not copy automatically. Copy the address from your browser bar.");
    }
  }

  if (!isClient) return null;

  return createPortal(
    <AnimatePresence>
      {open && (
        <motion.div
          className="fixed inset-0 z-[80] flex items-end justify-center p-0 sm:items-center sm:p-4"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: reduce ? 0 : 0.2 }}
        >
          <button
            type="button"
            aria-label="Close wallet chooser"
            className="absolute inset-0 bg-black/55 backdrop-blur-md"
            onClick={onClose}
          />
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-labelledby="wallet-modal-title"
            initial={reduce ? false : { opacity: 0, y: 28, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={reduce ? undefined : { opacity: 0, y: 20, scale: 0.98 }}
            transition={{ type: "spring", stiffness: 380, damping: 32 }}
            className="wallet-modal glass relative z-10 max-h-[92vh] w-full max-w-[460px] overflow-y-auto rounded-t-[28px] p-5 sm:rounded-[28px] sm:p-6"
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <div className="num text-xs font-semibold uppercase tracking-[0.16em] text-emerald">Connect a wallet</div>
                <h2 id="wallet-modal-title" className="display mt-1 text-2xl font-semibold tracking-tight text-fg">
                  Choose how to connect
                </h2>
                <p className="mt-1.5 text-[15px] leading-relaxed text-muted">
                  {mobile
                    ? "On a phone, open OffBook inside your wallet's built-in browser to connect."
                    : "Pick an installed wallet, or continue with Coinbase Wallet."}
                </p>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="Close"
                className="glass-btn-secondary inline-flex h-10 w-10 flex-none items-center justify-center rounded-full border text-muted hover:text-fg"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="mt-5 space-y-2.5">
              {metaMaskConnector ? (
                <Row
                  icon={<WalletIcon connector={metaMaskConnector} fallback={<LetterBadge letter="M" className="bg-[#f6851b]/20 text-[#f6851b]" />} />}
                  title="MetaMask"
                  subtitle="Connect with the MetaMask extension or in-app browser"
                  badge="Detected"
                  busy={pendingUid === metaMaskConnector.uid && isPending}
                  disabled={isPending}
                  onClick={() => doConnect(metaMaskConnector)}
                />
              ) : (
                <Row
                  icon={<LetterBadge letter="M" className="bg-[#f6851b]/20 text-[#f6851b]" />}
                  title="MetaMask"
                  subtitle="Opens directly in MetaMask Mobile"
                  badge="Mobile"
                  href={metaMaskDeepLink}
                />
              )}

              {others.map((c) => (
                <Row
                  key={c.uid}
                  icon={<WalletIcon connector={c} fallback={<Wallet className="h-5 w-5 text-fg" />} />}
                  title={c.name}
                  subtitle="Detected in this browser"
                  badge="Detected"
                  busy={pendingUid === c.uid && isPending}
                  disabled={isPending}
                  onClick={() => doConnect(c)}
                />
              ))}

              {showGenericInjected && genericInjected && (
                <Row
                  icon={<Wallet className="h-5 w-5 text-fg" />}
                  title="Browser Wallet"
                  subtitle="Connect with the wallet injected in this browser"
                  badge="Detected"
                  busy={pendingUid === genericInjected.uid && isPending}
                  disabled={isPending}
                  onClick={() => doConnect(genericInjected)}
                />
              )}

              {coinbase && (
                <Row
                  icon={<WalletIcon connector={coinbase.icon ? coinbase : undefined} fallback={<LetterBadge letter="C" className="bg-[#0052ff]/20 text-[#3b82f6]" />} />}
                  title="Coinbase Wallet"
                  subtitle="Works on mobile and desktop"
                  busy={pendingUid === coinbase.uid && isPending}
                  disabled={isPending}
                  onClick={() => doConnect(coinbase)}
                />
              )}

              <Row
                icon={<LetterBadge letter="T" className="bg-[#3375bb]/20 text-[#4b9fff]" />}
                title="Trust Wallet"
                subtitle="Opens directly in the Trust Wallet app"
                badge="Mobile"
                href={trustDeepLink}
              />

              {walletConnectEnabled && wc && (
                <Row
                  icon={<Smartphone className="h-5 w-5 text-sky" />}
                  title="WalletConnect"
                  subtitle="Scan a QR code or pick any mobile wallet"
                  busy={pendingUid === wc.uid && isPending}
                  disabled={isPending}
                  onClick={() => doConnect(wc)}
                />
              )}
            </div>

            <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-line bg-panel px-4 py-3">
              <div className="min-w-0">
                <div className="text-sm font-medium text-fg">Using another wallet app?</div>
                <div className="num truncate text-xs text-muted">{hostPath}</div>
              </div>
              <Button size="sm" variant="secondary" onClick={copyUrl}>
                {copied ? <Check className="h-4 w-4 text-emerald" /> : <Copy className="h-4 w-4" />}
                {copied ? "Copied" : "Copy dApp URL"}
              </Button>
            </div>

            {error && (
              <p role="alert" className="mt-3 rounded-xl border border-crimson/30 bg-crimson/10 px-3 py-2 text-sm text-crimson">
                {error}
              </p>
            )}

            <p className="mt-4 text-xs leading-relaxed text-faint">
              OffBook never takes custody of your funds. Your wallet only signs encrypted transactions on BNB Smart Chain Testnet.
            </p>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body,
  );
}
