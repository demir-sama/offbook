"use client";

import { useEffect } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { AnimatePresence, motion, type PanInfo } from "motion/react";
import {
  Activity,
  BarChart3,
  BookOpen,
  ExternalLink,
  Home,
  Info,
  Layers,
  LayoutDashboard,
  MessageCircleQuestion,
  ShieldCheck,
  Vault,
  Volume2,
  VolumeX,
  X,
} from "lucide-react";
import { APPLE_DRAG_SPRING, APPLE_SPRING, APPLE_TAP_SPRING, usePrefersReducedMotion } from "@/lib/motion";
import { addresses, addressUrl } from "@/lib/deployments";
import { useLanguage } from "./LanguageProvider";
import { LanguageSwitch } from "./LanguageSwitch";
import { ThemeSwitch } from "./ThemeSwitch";
import { useSound } from "./SoundProvider";
import { OffBookMark, OffBookWordmark } from "./OffBookLogo";
import { cx } from "./ui";
import { openSkillAgent } from "./SkillAgentDrawer";

export function CornerSidebar({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  const pathname = usePathname();
  const { t } = useLanguage();
  const sound = useSound();
  const reduce = usePrefersReducedMotion();

  // Close on Escape
  useEffect(() => {
    if (!open) return;
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") onClose();
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  const protocolLinks = [
    { href: "/", label: t.nav.home, icon: Home },
    { href: "/app", label: t.nav.app, icon: Vault, accent: true },
    { href: "/dashboard", label: t.nav.dashboard, icon: LayoutDashboard },
    { href: "/markets", label: t.nav.markets, icon: Layers },
    { href: "/analytics", label: t.nav.analytics, icon: BarChart3 },
  ];

  const resourceLinks = [
    { href: "/docs", label: t.nav.docs, icon: BookOpen },
    { href: "/security", label: t.nav.security, icon: ShieldCheck },
    { href: "/about", label: t.nav.about, icon: Info },
  ];

  function handleDragEnd(_: MouseEvent | TouchEvent | PointerEvent, info: PanInfo) {
    if (info.offset.x > 80 || info.velocity.x > 360) {
      onClose();
    }
  }

  return (
    <AnimatePresence>
      {open && (
        <div className="fixed inset-0 z-50" role="dialog" aria-modal="true" aria-label={t.nav.menu}>
          {/* Subtle backdrop scrim */}
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.22 }}
            onClick={onClose}
            className="fixed inset-0 bg-black/45 backdrop-blur-[4px]"
          />

          {/* Floating frosted liquid-glass corner sidebar */}
          <motion.aside
            initial={reduce ? { opacity: 0 } : { opacity: 0, scale: 0.92, x: 24, y: -12 }}
            animate={reduce ? { opacity: 1 } : { opacity: 1, scale: 1, x: 0, y: 0 }}
            exit={reduce ? { opacity: 0 } : { opacity: 0, scale: 0.94, x: 28, y: -10 }}
            transition={APPLE_SPRING}
            style={{ transformOrigin: "top right", position: "fixed", top: 12, right: 12, bottom: 12, left: "auto" }}
            drag={reduce ? false : "x"}
            dragConstraints={{ left: 0, right: 320 }}
            dragElastic={{ left: 0.06, right: 0.4 }}
            dragTransition={{ bounceStiffness: APPLE_DRAG_SPRING.stiffness, bounceDamping: APPLE_DRAG_SPRING.damping }}
            onDragEnd={handleDragEnd}
            className="glass fixed top-3 right-3 bottom-3 flex w-[304px] max-w-[calc(100vw-24px)] flex-col overflow-hidden rounded-[26px] border border-line-strong shadow-[0_28px_80px_-20px_rgba(0,0,0,0.65)]"
          >
            {/* Header */}
            <div className="flex items-center justify-between border-b border-line px-5 py-4">
              <Link href="/" onClick={onClose} className="flex items-center gap-2.5 focus:outline-none">
                <OffBookMark size={30} />
                <OffBookWordmark />
              </Link>
              <motion.button
                type="button"
                whileTap={{ scale: 0.95 }}
                transition={APPLE_TAP_SPRING}
                onClick={onClose}
                aria-label="Close navigation"
                className="inline-flex h-9 w-9 cursor-pointer items-center justify-center rounded-full border border-line bg-panel text-muted transition-colors hover:border-line-strong hover:text-fg"
              >
                <X className="h-4 w-4" />
              </motion.button>
            </div>

            {/* Scrollable nav body */}
            <div className="flex-1 space-y-5 overflow-y-auto px-4 py-4">
              <div>
                <div className="num px-3 text-[11px] font-semibold uppercase tracking-[0.16em] text-faint">
                  {t.nav.protocolGroup}
                </div>
                <nav className="mt-2 space-y-1">
                  {protocolLinks.map((item) => {
                    const Icon = item.icon;
                    const active = item.href === "/" ? pathname === "/" : Boolean(pathname?.startsWith(item.href));
                    return (
                      <Link
                        key={item.href}
                        href={item.href}
                        onClick={onClose}
                        className={cx(
                          "relative flex min-h-[44px] items-center gap-3 rounded-2xl px-3.5 py-2.5 text-[15px] font-medium transition-colors",
                          active ? "text-fg" : "text-muted hover:bg-panel/60 hover:text-fg",
                        )}
                      >
                        {active && (
                          <motion.span
                            layoutId="corner-sidebar-pill"
                            transition={APPLE_SPRING}
                            className="glass-pill-active absolute inset-0 rounded-2xl"
                          />
                        )}
                        <Icon className={cx("relative z-10 h-4 w-4 shrink-0", item.accent ? "text-emerald" : active ? "text-gold" : "text-faint")} />
                        <span className="relative z-10 flex-1">{item.label}</span>
                        {item.accent && (
                          <span className="num relative z-10 rounded-full border border-emerald/35 bg-emerald/15 px-2 py-0.5 text-[10px] font-semibold text-emerald">
                            LIVE
                          </span>
                        )}
                      </Link>
                    );
                  })}
                </nav>
              </div>

              <div>
                <div className="num px-3 text-[11px] font-semibold uppercase tracking-[0.16em] text-faint">
                  {t.nav.resourcesGroup}
                </div>
                <nav className="mt-2 space-y-1">
                  {resourceLinks.map((item) => {
                    const Icon = item.icon;
                    const active = Boolean(pathname?.startsWith(item.href));
                    return (
                      <Link
                        key={item.href}
                        href={item.href}
                        onClick={onClose}
                        className={cx(
                          "relative flex min-h-[44px] items-center gap-3 rounded-2xl px-3.5 py-2.5 text-[15px] font-medium transition-colors",
                          active ? "text-fg" : "text-muted hover:bg-panel/60 hover:text-fg",
                        )}
                      >
                        {active && (
                          <motion.span
                            layoutId="corner-sidebar-pill"
                            transition={APPLE_SPRING}
                            className="glass-pill-active absolute inset-0 rounded-2xl"
                          />
                        )}
                        <Icon className={cx("relative z-10 h-4 w-4 shrink-0", active ? "text-gold" : "text-faint")} />
                        <span className="relative z-10">{item.label}</span>
                      </Link>
                    );
                  })}
                </nav>
              </div>

              {/* Ask the Skill Agent */}
              <motion.button
                type="button"
                data-sound="custom"
                whileTap={{ scale: 0.97 }}
                transition={APPLE_TAP_SPRING}
                onClick={() => {
                  onClose();
                  window.setTimeout(() => openSkillAgent(), 180);
                }}
                className="flex min-h-[52px] w-full cursor-pointer items-center gap-3 rounded-2xl border border-emerald/35 bg-emerald/10 px-3.5 py-2.5 text-left transition-colors hover:bg-emerald/15"
              >
                <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-emerald/35 bg-emerald/15">
                  <MessageCircleQuestion className="h-4 w-4 text-emerald" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block text-[15px] font-semibold text-fg">{t.assistant.askAgent}</span>
                  <span className="block truncate text-[11px] text-muted">{t.assistant.askAgentHint}</span>
                </span>
                <span className="h-2 w-2 shrink-0 rounded-full bg-emerald shadow-[0_0_8px_var(--emerald)]" />
              </motion.button>

              {/* Quick controls */}
              <div className="rounded-2xl border border-line bg-panel/65 p-3.5">
                <div className="num text-[11px] font-semibold uppercase tracking-[0.16em] text-faint">
                  {t.nav.quickControls}
                </div>
                <div className="mt-3 flex items-center justify-between gap-2">
                  <LanguageSwitch layoutScope="sidebar" />
                  <ThemeSwitch />
                </div>
                <motion.button
                  type="button"
                  data-sound="custom"
                  role="switch"
                  aria-checked={sound.enabled}
                  whileTap={{ scale: 0.97 }}
                  transition={APPLE_TAP_SPRING}
                  onClick={() => sound.toggle()}
                  className="mt-3 flex min-h-[40px] w-full cursor-pointer items-center justify-between rounded-xl border border-line bg-panel px-3 py-2 text-xs font-semibold text-fg transition-colors hover:border-linestrong"
                >
                  <span className="inline-flex items-center gap-2">
                    {sound.enabled ? (
                      <Volume2 className="h-4 w-4 text-emerald" />
                    ) : (
                      <VolumeX className="h-4 w-4 text-faint" />
                    )}
                    <span>{t.nav.soundLabel}</span>
                  </span>
                  <span
                    className={cx(
                      "num rounded-full border px-2 py-0.5 text-[10px] font-semibold uppercase tracking-[0.12em]",
                      sound.enabled
                        ? "border-emerald/40 bg-emerald/15 text-emerald"
                        : "border-line bg-bg/60 text-faint",
                    )}
                  >
                    {sound.enabled ? t.nav.soundOn : t.nav.soundOff}
                  </span>
                </motion.button>
              </div>
            </div>

            {/* Bottom status card */}
            <div className="border-t border-line bg-panel/50 px-4 py-3.5">
              <div className="flex items-center justify-between gap-2 rounded-xl border border-line bg-panel px-3 py-2">
                <span className="num inline-flex items-center gap-2 text-xs font-medium text-fg">
                  <span className="h-2 w-2 rounded-full bg-emerald shadow-[0_0_8px_var(--emerald)]" />
                  {t.nav.networkLabel}
                </span>
                <Activity className="h-3.5 w-3.5 text-emerald" />
              </div>
              <div className="mt-2.5 flex items-center justify-between gap-2 text-xs text-muted">
                <a
                  href={addressUrl(addresses.vault)}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 transition-colors hover:text-fg"
                >
                  {t.nav.viewVault} <ExternalLink className="h-3 w-3" />
                </a>
                <a
                  href="https://github.com/demir-sama/offbook"
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 transition-colors hover:text-fg"
                >
                  {t.nav.githubRepo} <ExternalLink className="h-3 w-3" />
                </a>
              </div>
              <div className="mt-2 text-center text-[11px] text-faint">{t.nav.swipeHint}</div>
            </div>
          </motion.aside>
        </div>
      )}
    </AnimatePresence>
  );
}
