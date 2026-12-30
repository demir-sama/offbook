"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { AnimatePresence, motion, useMotionValueEvent, useScroll } from "motion/react";
import { useDisconnect } from "wagmi";
import {
  ArrowRight,
  Check,
  ChevronDown,
  Copy,
  ExternalLink,
  LayoutDashboard,
  LogOut,
  Menu,
  Search,
  Vault,
  Volume2,
  VolumeX,
  Wallet,
  X,
} from "lucide-react";
import { useSwitchToBscTestnet } from "@/lib/use-switch-bsc";
import { useWalletState } from "@/lib/use-offbook";
import { APPLE_SPRING, APPLE_TAP_SPRING, usePrefersReducedMotion } from "@/lib/motion";
import { addressUrl } from "@/lib/deployments";
import { shortAddress } from "@/lib/math";
import { useWalletModal } from "./WalletModal";
import { useLanguage } from "./LanguageProvider";
import { APP_I18N } from "@/lib/app-i18n";
import { LanguageSwitch } from "./LanguageSwitch";
import { ThemeSwitch } from "./ThemeSwitch";
import { CornerSidebar } from "./CornerSidebar";
import { openCommandPalette } from "./CommandPalette";
import { useSound } from "./SoundProvider";
import { Button, cx } from "./ui";
import { OffBookMark, OffBookWordmark } from "./OffBookLogo";

export function Header() {
  const pathname = usePathname();
  const inApp = pathname === "/app" || Boolean(pathname?.startsWith("/app/"));
  const inDashboard = pathname === "/dashboard" || Boolean(pathname?.startsWith("/dashboard/"));
  const showWallet = inApp || inDashboard;
  const { address, chainId, isConnected, wrongChain } = useWalletState();
  const { disconnect } = useDisconnect();
  const { switchToBscTestnet, isPending: switching } = useSwitchToBscTestnet();
  const walletModal = useWalletModal();
  const { t, lang } = useLanguage();
  const reduce = usePrefersReducedMotion();

  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [accountOpen, setAccountOpen] = useState(false);
  const [copied, setCopied] = useState(false);
  const accountMenuRef = useRef<HTMLDivElement>(null);
  const sound = useSound();

  const { scrollY } = useScroll();
  const [scrolled, setScrolled] = useState(false);
  useMotionValueEvent(scrollY, "change", (latest) => {
    const next = latest > 20;
    if (next !== scrolled) setScrolled(next);
  });

  useEffect(() => {
    if (!accountOpen) return;
    const onDown = (e: MouseEvent) => {
      if (accountMenuRef.current && !accountMenuRef.current.contains(e.target as Node)) {
        setAccountOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setAccountOpen(false);
    };
    document.addEventListener("mousedown", onDown);
    window.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      window.removeEventListener("keydown", onKey);
    };
  }, [accountOpen]);

  const navLinks = [
    { href: "/", label: t.nav.home },
    { href: "/dashboard", label: t.nav.dashboard },
    { href: "/markets", label: t.nav.markets },
    { href: "/analytics", label: t.nav.analytics },
    { href: "/docs", label: t.nav.docs },
    { href: "/security", label: t.nav.security },
    { href: "/about", label: t.nav.about },
  ];

  async function handleCopy() {
    if (!address) return;
    try {
      await navigator.clipboard.writeText(address);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // ignore clipboard errors
    }
  }

  const accountDropdown = isConnected && address && (
    <div ref={accountMenuRef} className="relative">
      <Button
        size="sm"
        aria-haspopup="menu"
        aria-expanded={accountOpen}
        onClick={() => setAccountOpen((v) => !v)}
      >
        <span
          className={cx(
            "h-2 w-2 rounded-full",
            wrongChain ? "bg-amber" : "bg-emerald shadow-[0_0_8px_var(--emerald)]",
          )}
        />
        <span className="num hidden sm:inline">{shortAddress(address)}</span>
        <Wallet className="h-4 w-4 sm:hidden" />
        <ChevronDown className={cx("hidden h-3.5 w-3.5 text-muted transition-transform sm:inline", accountOpen && "rotate-180")} />
      </Button>

      <AnimatePresence>
        {accountOpen && (
          <motion.div
            role="menu"
            initial={reduce ? { opacity: 0 } : { opacity: 0, scale: 0.96, y: -4 }}
            animate={reduce ? { opacity: 1 } : { opacity: 1, scale: 1, y: 0 }}
            exit={reduce ? { opacity: 0 } : { opacity: 0, scale: 0.97, y: -4 }}
            transition={reduce ? { duration: 0.12 } : APPLE_SPRING}
            style={{ transformOrigin: "top right" }}
            className="absolute right-0 top-full z-50 mt-2 w-64"
          >
            <div
              style={{ backgroundColor: "var(--bg)", borderColor: "var(--line-strong)" }}
              className="overflow-hidden rounded-2xl border p-2 shadow-[0_24px_64px_-16px_rgba(0,0,0,0.75)]"
            >
            <div className="rounded-xl bg-panel/70 px-3 py-2.5">
              <div className="flex items-center justify-between gap-2 text-[11px] text-faint">
                <span>{t.accountMenu.connectedAs}</span>
                <span className={cx("num font-medium", wrongChain ? "text-amber" : "text-emerald")}>
                  {wrongChain ? t.accountMenu.networkWrong : t.accountMenu.networkOk}
                </span>
              </div>
              <div className="num mt-1 truncate text-xs font-medium text-fg">{shortAddress(address)}</div>
            </div>

            <div className="mt-1.5 space-y-0.5 text-sm">
              <button
                type="button"
                role="menuitem"
                onClick={() => void handleCopy()}
                className="flex w-full cursor-pointer items-center gap-2.5 rounded-xl px-3 py-2 text-left text-xs font-medium text-muted transition-colors hover:bg-panel hover:text-fg"
              >
                {copied ? <Check className="h-3.5 w-3.5 text-emerald" /> : <Copy className="h-3.5 w-3.5" />}
                <span>{copied ? t.accountMenu.copied : t.accountMenu.copyAddress}</span>
              </button>

              <a
                role="menuitem"
                href={addressUrl(address)}
                target="_blank"
                rel="noreferrer"
                onClick={() => setAccountOpen(false)}
                className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-medium text-muted transition-colors hover:bg-panel hover:text-fg"
              >
                <ExternalLink className="h-3.5 w-3.5" />
                <span>{t.accountMenu.viewExplorer}</span>
              </a>

              <Link
                role="menuitem"
                href="/dashboard"
                onClick={() => setAccountOpen(false)}
                className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-medium text-muted transition-colors hover:bg-panel hover:text-fg"
              >
                <LayoutDashboard className="h-3.5 w-3.5" />
                <span>{t.accountMenu.openDashboard}</span>
              </Link>

              <Link
                role="menuitem"
                href="/app"
                onClick={() => setAccountOpen(false)}
                className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-medium text-muted transition-colors hover:bg-panel hover:text-fg"
              >
                <Vault className="h-3.5 w-3.5" />
                <span>{t.accountMenu.openVault}</span>
              </Link>

              <div className="my-1 border-t border-line" />

              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setAccountOpen(false);
                  disconnect();
                }}
                className="flex w-full cursor-pointer items-center gap-2.5 rounded-xl px-3 py-2 text-left text-xs font-medium text-crimson transition-colors hover:bg-crimson/10"
              >
                <LogOut className="h-3.5 w-3.5" />
                <span>{t.accountMenu.disconnect}</span>
              </button>
            </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );

  return (
    <>
      <header
        className={cx(
          "sticky top-0 z-40 px-3 transition-[padding] duration-300 ease-[var(--apple-ease)] sm:px-6",
          scrolled ? "pt-2" : "pt-3",
        )}
      >
        <div
          className={cx(
            "glass-header mx-auto flex min-h-[56px] w-full min-w-0 max-w-7xl items-center justify-between gap-2 rounded-2xl px-3 sm:min-h-[64px] sm:gap-3 sm:px-5",
            scrolled ? "glass-header-scrolled py-1.5" : "py-2.5 sm:py-3",
          )}
        >
          {/* Left: Brand Logo */}
          <div className="flex min-w-0 shrink-0 items-center gap-2.5">
            <Link href="/" className="group flex items-center gap-2 focus:outline-none sm:gap-2.5">
              <OffBookMark size={scrolled ? 28 : 32} />
              <OffBookWordmark />
            </Link>
          </div>

          {/* Center: Wide Desktop Nav (xl+) */}
          <nav aria-label={APP_I18N[lang].a11y.primaryNav} className="hidden items-center gap-0.5 xl:flex">
            {navLinks.map((item) => {
              const active = item.href === "/" ? pathname === "/" : Boolean(pathname?.startsWith(item.href));
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={cx(
                    "relative inline-flex min-h-[36px] items-center whitespace-nowrap rounded-full px-2.5 py-1.5 text-[13px] font-medium transition-colors 2xl:px-3 2xl:text-sm",
                    active ? "text-fg" : "text-muted hover:text-fg",
                  )}
                >
                  {active && (
                    <motion.span
                      layoutId="header-nav-pill"
                      transition={APPLE_SPRING}
                      className="glass-pill-active absolute inset-0 rounded-full"
                    />
                  )}
                  <span className="relative z-10">{item.label}</span>
                </Link>
              );
            })}
          </nav>

          {/* Right: Cmd+K + Language + Sound + Theme + App/Wallet CTA + Corner Sidebar Toggle */}
          <div className="flex min-w-0 shrink-0 items-center justify-end gap-1.5 sm:gap-2">
            <motion.button
              type="button"
              whileTap={{ scale: 0.95 }}
              transition={APPLE_TAP_SPRING}
              onClick={() => openCommandPalette()}
              aria-label={t.cmdk.searchButton}
              title={`${t.cmdk.searchButton} (⌘K)`}
              className="hidden h-[36px] cursor-pointer items-center gap-1.5 rounded-full border border-line bg-panel px-2.5 text-xs text-muted transition-colors hover:border-line-strong hover:text-fg md:inline-flex"
            >
              <Search className="h-3.5 w-3.5" />
              <kbd className="num hidden text-[10px] text-faint 2xl:inline">⌘K</kbd>
            </motion.button>

            <div className="hidden sm:inline-flex"><LanguageSwitch layoutScope="header" /></div>
            <motion.button
              type="button"
              data-sound="custom"
              role="switch"
              aria-checked={sound.enabled}
              aria-label={sound.enabled ? t.nav.soundOn : t.nav.soundOff}
              title={sound.enabled ? t.nav.soundOn : t.nav.soundOff}
              whileTap={{ scale: 0.95 }}
              transition={APPLE_TAP_SPRING}
              onClick={() => sound.toggle()}
              className={cx(
                "hidden h-[36px] w-[36px] cursor-pointer items-center justify-center rounded-full border transition-colors sm:inline-flex",
                sound.enabled
                  ? "border-line bg-panel text-emerald hover:border-line-strong"
                  : "border-line bg-panel text-faint hover:border-line-strong hover:text-muted",
              )}
            >
              {sound.enabled ? <Volume2 className="h-4 w-4" /> : <VolumeX className="h-4 w-4" />}
            </motion.button>
            <div className="hidden sm:inline-flex"><ThemeSwitch /></div>

            {showWallet && (
              <span
                className={cx(
                  "num hidden min-h-[36px] items-center gap-1.5 whitespace-nowrap rounded-full border px-2.5 py-1 text-xs font-medium 2xl:inline-flex",
                  wrongChain ? "border-amber/40 bg-amber/10 text-amber" : "border-line bg-panel text-muted",
                )}
                title="BNB Smart Chain Testnet"
              >
                <span className={cx("h-2 w-2 rounded-full", wrongChain ? "bg-amber" : "bg-emerald shadow-[0_0_8px_var(--emerald)]")} />
                BSC · {wrongChain && chainId ? chainId : 97}
              </span>
            )}

            {showWallet && wrongChain && (
              <Button size="sm" variant="amber" loading={switching} onClick={() => void switchToBscTestnet()}>
                {t.nav.switchTo97}
              </Button>
            )}

            {showWallet ? (
              isConnected ? (
                accountDropdown
              ) : (
                <Button size="sm" variant="primary" onClick={(e) => walletModal.open(e.currentTarget)}>
                  <Wallet className="h-4 w-4" />
                  <span className="hidden sm:inline">{t.nav.connectWallet}</span>
                  <span className="sm:hidden">{t.nav.connectShort}</span>
                </Button>
              )
            ) : (
              <>
                {isConnected && <div className="hidden md:block">{accountDropdown}</div>}
                <motion.span whileTap={{ scale: 0.97 }} transition={APPLE_TAP_SPRING} className="inline-flex shrink-0">
                  <Link
                    href="/app"
                    className="group inline-flex min-h-[36px] items-center gap-1.5 whitespace-nowrap rounded-full border border-emerald/50 bg-[linear-gradient(180deg,#6ff0bb,#2fc98d)] px-3 py-1.5 text-xs font-semibold text-[#03140c] shadow-[inset_0_1px_0_rgba(255,255,255,0.55),0_10px_26px_-12px_rgba(62,224,161,0.8)] transition-[filter] hover:brightness-105 sm:min-h-[38px] sm:px-3.5 sm:text-sm"
                  >
                    {t.nav.openApp}
                    <ArrowRight className="h-3.5 w-3.5 transition-transform duration-300 ease-[var(--apple-ease)] group-hover:translate-x-0.5 sm:h-4 sm:w-4" />
                  </Link>
                </motion.span>
              </>
            )}

            {/* Corner Sidebar Toggle Button */}
            <motion.button
              type="button"
              whileTap={{ scale: 0.95 }}
              transition={APPLE_TAP_SPRING}
              data-sound="custom"
              onClick={() => {
                sound.playDrawer(!sidebarOpen);
                setSidebarOpen((v) => !v);
              }}
              aria-label={t.nav.menu}
              aria-expanded={sidebarOpen}
              className="inline-flex h-[38px] w-[38px] shrink-0 cursor-pointer items-center justify-center rounded-full border border-line bg-panel text-fg transition-colors hover:border-line-strong"
            >
              {sidebarOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
            </motion.button>
          </div>
        </div>
      </header>

      <CornerSidebar open={sidebarOpen} onClose={() => { sound.playDrawer(false); setSidebarOpen(false); }} />
    </>
  );
}
