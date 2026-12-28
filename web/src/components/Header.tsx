"use client";

import { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { motion, useMotionValueEvent, useScroll } from "motion/react";
import { useDisconnect } from "wagmi";
import {ArrowRight, Menu, Wallet, X, Volume2, VolumeX } from "lucide-react";
import { useSwitchToBscTestnet } from "@/lib/use-switch-bsc";
import { useWalletState } from "@/lib/use-offbook";
import { APPLE_SPRING, APPLE_TAP_SPRING } from "@/lib/motion";
import { shortAddress } from "@/lib/math";
import { useWalletModal } from "./WalletModal";
import { useLanguage } from "./LanguageProvider";
import { LanguageSwitch } from "./LanguageSwitch";
import { ThemeSwitch } from "./ThemeSwitch";
import { CornerSidebar } from "./CornerSidebar";
import { useSound } from "./SoundProvider";
import { Button, cx } from "./ui";
import { OffBookMark, OffBookWordmark } from "./OffBookLogo";

export function Header() {
  const pathname = usePathname();
  const inApp = pathname === "/app" || Boolean(pathname?.startsWith("/app/"));
  const { address, chainId, isConnected, wrongChain } = useWalletState();
  const { disconnect } = useDisconnect();
  const { switchToBscTestnet, isPending: switching } = useSwitchToBscTestnet();
  const walletModal = useWalletModal();
  const { lang, toggleLang, t } = useLanguage();

  const [sidebarOpen, setSidebarOpen] = useState(false);
  const sound = useSound();

  const { scrollY } = useScroll();
  const [scrolled, setScrolled] = useState(false);
  useMotionValueEvent(scrollY, "change", (latest) => {
    const next = latest > 20;
    if (next !== scrolled) setScrolled(next);
  });

  const navLinks = [
    { href: "/", label: t.nav.home },
    { href: "/markets", label: t.nav.markets },
    { href: "/analytics", label: t.nav.analytics },
    { href: "/docs", label: t.nav.docs },
    { href: "/security", label: t.nav.security },
    { href: "/about", label: t.nav.about },
  ];

  return (
    <>
      <header
        className={cx(
          "sticky top-0 z-30 px-3 transition-[padding] duration-300 ease-[var(--apple-ease)] sm:px-4",
          scrolled ? "pt-2" : "pt-3",
        )}
      >
        <div
          className={cx(
            "glass-header mx-auto flex max-w-7xl items-center justify-between gap-2 rounded-2xl px-3 sm:gap-3 sm:px-5",
            scrolled ? "glass-header-scrolled py-1.5" : "py-2.5 sm:py-3",
          )}
        >
          {/* Left: Brand Logo */}
          <div className="flex shrink-0 items-center gap-2.5">
            <Link href="/" className="group flex items-center gap-2.5 focus:outline-none">
              <OffBookMark size={scrolled ? 28 : 32} />
              <OffBookWordmark />
            </Link>
          </div>

          {/* Center: Wide Desktop Nav (xl+) */}
          <nav aria-label="Primary" className="hidden items-center gap-1 xl:flex">
            {navLinks.map((item) => {
              const active = item.href === "/" ? pathname === "/" : Boolean(pathname?.startsWith(item.href));
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={cx(
                    "relative inline-flex min-h-[38px] items-center rounded-full px-3 py-1.5 text-sm font-medium transition-colors",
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

          {/* Right: Language + Theme + App/Wallet CTA + Corner Sidebar Toggle */}
          <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
            <div className="hidden sm:inline-flex"><LanguageSwitch layoutScope="header" /></div>
            <motion.button
              type="button"
              whileTap={{ scale: 0.95 }}
              transition={APPLE_TAP_SPRING}
              onClick={() => toggleLang()}
              aria-label="Toggle language"
              className="num inline-flex h-[38px] cursor-pointer items-center justify-center rounded-full border border-line bg-panel px-2.5 text-xs font-semibold text-fg sm:hidden"
            >
              {lang === "en" ? "中文" : "EN"}
            </motion.button>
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
                "hidden h-[38px] w-[38px] cursor-pointer items-center justify-center rounded-full border transition-colors sm:inline-flex",
                sound.enabled
                  ? "border-line bg-panel text-emerald hover:border-linestrong"
                  : "border-line bg-panel text-faint hover:border-linestrong hover:text-muted",
              )}
            >
              {sound.enabled ? <Volume2 className="h-4 w-4" /> : <VolumeX className="h-4 w-4" />}
            </motion.button>
            <ThemeSwitch />

            {inApp && (
              <span
                className={cx(
                  "num hidden min-h-[36px] items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium lg:inline-flex",
                  wrongChain ? "border-amber/40 bg-amber/10 text-amber" : "border-line bg-panel text-muted",
                )}
                title="BNB Smart Chain Testnet"
              >
                <span className={cx("h-2 w-2 rounded-full", wrongChain ? "bg-amber" : "bg-emerald shadow-[0_0_8px_var(--emerald)]")} />
                BSC · {wrongChain && chainId ? chainId : 97}
              </span>
            )}

            {inApp && wrongChain && (
              <Button size="sm" variant="amber" loading={switching} onClick={() => void switchToBscTestnet()}>
                {t.nav.switchTo97}
              </Button>
            )}

            {inApp ? (
              isConnected ? (
                <Button size="sm" onClick={() => disconnect()} title={t.nav.disconnect}>
                  <Wallet className="h-4 w-4" />
                  <span className="num hidden sm:inline">{shortAddress(address)}</span>
                </Button>
              ) : (
                <Button size="sm" variant="primary" onClick={(e) => walletModal.open(e.currentTarget)}>
                  <Wallet className="h-4 w-4" />
                  <span className="hidden sm:inline">{t.nav.connectWallet}</span>
                  <span className="sm:hidden">{t.nav.connectShort}</span>
                </Button>
              )
            ) : (
              <>
                {isConnected && (
                  <Button size="sm" onClick={() => disconnect()} title={t.nav.disconnect} className="hidden md:inline-flex">
                    <Wallet className="h-4 w-4" />
                    <span className="num">{shortAddress(address)}</span>
                  </Button>
                )}
                <motion.span whileTap={{ scale: 0.97 }} transition={APPLE_TAP_SPRING} className="hidden sm:inline-flex">
                  <Link
                    href="/app"
                    className="group inline-flex min-h-[38px] items-center gap-1.5 rounded-full border border-emerald/50 bg-[linear-gradient(180deg,#6ff0bb,#2fc98d)] px-3 py-1.5 text-xs font-semibold text-[#03140c] shadow-[inset_0_1px_0_rgba(255,255,255,0.55),0_10px_26px_-12px_rgba(62,224,161,0.8)] transition-[filter] hover:brightness-105 sm:min-h-[40px] sm:px-4 sm:text-sm"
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
              className="inline-flex h-[38px] w-[38px] cursor-pointer items-center justify-center rounded-full border border-line bg-panel text-fg transition-colors hover:border-line-strong sm:h-[40px] sm:w-[40px]"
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
