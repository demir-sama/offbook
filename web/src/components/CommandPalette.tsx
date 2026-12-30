"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { AnimatePresence, motion } from "motion/react";
import {
  ArrowDownToLine,
  ArrowUpFromLine,
  BarChart3,
  BookOpen,
  Globe,
  Home,
  Info,
  Layers,
  LayoutDashboard,
  MessageSquare,
  Moon,
  Search,
  ShieldAlert,
  ShieldCheck,
  Sun,
  Vault,
  Volume2,
  VolumeX,
  Wallet,
} from "lucide-react";
import { useLanguage } from "./LanguageProvider";
import { useTheme } from "./ThemeProvider";
import { useSound } from "./SoundProvider";
import { useWalletModal } from "./WalletModal";
import { APPLE_EASE, usePrefersReducedMotion } from "@/lib/motion";
import { cx } from "./ui";

const CMDK_EVENT = "offbook:open-cmdk";

export function openCommandPalette() {
  if (typeof window !== "undefined") {
    window.dispatchEvent(new CustomEvent(CMDK_EVENT));
  }
}

type CommandItem = {
  id: string;
  group: "nav" | "vault" | "prefs";
  label: string;
  keywords: string;
  icon: React.ComponentType<{ className?: string }>;
  run: () => void;
};

export function CommandPalette() {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [activeIndex, setActiveIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);

  const router = useRouter();
  const { t, lang, setLang } = useLanguage();
  const { theme, setTheme } = useTheme();
  const sound = useSound();
  const walletModal = useWalletModal();
  const reduce = usePrefersReducedMotion();

  const items = useMemo<CommandItem[]>(() => {
    const go = (href: string) => {
      setOpen(false);
      router.push(href);
    };
    return [
      { id: "nav-home", group: "nav", label: t.nav.home, keywords: "home landing 首页", icon: Home, run: () => go("/") },
      { id: "nav-dashboard", group: "nav", label: t.nav.dashboard, keywords: "dashboard loan position history 仪表盘 借贷", icon: LayoutDashboard, run: () => go("/dashboard") },
      { id: "nav-app", group: "nav", label: t.nav.app, keywords: "vault app borrow repay 金库 应用", icon: Vault, run: () => go("/app") },
      { id: "nav-markets", group: "nav", label: t.nav.markets, keywords: "markets planner cwbnb cusdc 市场", icon: Layers, run: () => go("/markets") },
      { id: "nav-analytics", group: "nav", label: t.nav.analytics, keywords: "analytics charts stats neon postgres 数据 分析", icon: BarChart3, run: () => go("/analytics") },
      { id: "nav-docs", group: "nav", label: t.nav.docs, keywords: "docs api contracts architecture 文档", icon: BookOpen, run: () => go("/docs") },
      { id: "nav-security", group: "nav", label: t.nav.security, keywords: "security privacy fhe audit 安全 隐私", icon: ShieldCheck, run: () => go("/security") },
      { id: "nav-about", group: "nav", label: t.nav.about, keywords: "about bnb chain zama 关于", icon: Info, run: () => go("/about") },

      { id: "vault-borrow", group: "vault", label: t.cmdk.tabBorrow, keywords: "deposit borrow collateral f1 存入 借款", icon: ArrowDownToLine, run: () => go("/app?tab=borrow") },
      { id: "vault-liq", group: "vault", label: t.cmdk.tabLiquidation, keywords: "liquidation oracle check f2 清算 预言机", icon: ShieldAlert, run: () => go("/app?tab=liquidation") },
      { id: "vault-repay", group: "vault", label: t.cmdk.tabRepay, keywords: "repay withdraw f3 还款 提取", icon: ArrowUpFromLine, run: () => go("/app?tab=repay") },

      {
        id: "pref-wallet",
        group: "prefs",
        label: t.cmdk.actionConnect,
        keywords: "wallet connect metamask coinbase 钱包 连接",
        icon: Wallet,
        run: () => {
          setOpen(false);
          walletModal.open();
        },
      },
      {
        id: "pref-theme",
        group: "prefs",
        label: t.cmdk.actionTheme,
        keywords: "theme dark light mode 主题 浅色 深色",
        icon: theme === "dark" ? Sun : Moon,
        run: () => {
          const next = theme === "dark" ? "light" : "dark";
          setTheme(next);
          sound.playToggle(next === "light");
          setOpen(false);
        },
      },
      {
        id: "pref-lang",
        group: "prefs",
        label: t.cmdk.actionLang,
        keywords: "language english chinese zh en 语言 中文 英文",
        icon: Globe,
        run: () => {
          const next = lang === "en" ? "zh" : "en";
          setLang(next);
          sound.playToggle(next === "en");
          setOpen(false);
        },
      },
      {
        id: "pref-sound",
        group: "prefs",
        label: t.cmdk.actionSound,
        keywords: "sound mute audio click 音效 静音",
        icon: sound.enabled ? Volume2 : VolumeX,
        run: () => {
          sound.toggle();
          setOpen(false);
        },
      },
      {
        id: "pref-agent",
        group: "prefs",
        label: t.cmdk.actionAgent,
        keywords: "assistant agent help chat 助手 问答",
        icon: MessageSquare,
        run: () => {
          setOpen(false);
          window.dispatchEvent(new CustomEvent("offbook:open-agent"));
        },
      },
    ];
  }, [lang, router, setLang, setTheme, sound, t, theme, walletModal]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return items;
    return items.filter(
      (i) => i.label.toLowerCase().includes(q) || i.keywords.toLowerCase().includes(q),
    );
  }, [items, query]);

  const safeIndex = filtered.length === 0 ? 0 : Math.min(activeIndex, filtered.length - 1);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setOpen((prev) => {
          const next = !prev;
          if (next) {
            setQuery("");
            setActiveIndex(0);
          }
          return next;
        });
      }
    };
    const onCustomOpen = () => {
      setQuery("");
      setActiveIndex(0);
      setOpen(true);
    };
    window.addEventListener("keydown", onKeyDown);
    window.addEventListener(CMDK_EVENT, onCustomOpen);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener(CMDK_EVENT, onCustomOpen);
    };
  }, []);

  useEffect(() => {
    if (!open) return;
    const id = window.setTimeout(() => inputRef.current?.focus(), 20);
    return () => window.clearTimeout(id);
  }, [open]);

  function handleKeyDown(e: React.KeyboardEvent) {
    if (e.key === "Escape") {
      e.preventDefault();
      setOpen(false);
    } else if (e.key === "ArrowDown") {
      e.preventDefault();
      setActiveIndex((i) => (filtered.length === 0 ? 0 : (i + 1) % filtered.length));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActiveIndex((i) => (filtered.length === 0 ? 0 : (i - 1 + filtered.length) % filtered.length));
    } else if (e.key === "Enter" && filtered[safeIndex]) {
      e.preventDefault();
      filtered[safeIndex].run();
    }
  }

  const groupLabels: Record<CommandItem["group"], string> = {
    nav: t.cmdk.navGroup,
    vault: t.cmdk.vaultGroup,
    prefs: t.cmdk.prefsGroup,
  };

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.16 }}
          onClick={() => setOpen(false)}
          className="fixed inset-0 z-50 flex items-start justify-center bg-black/55 px-3 pt-[12vh] backdrop-blur-md"
          role="dialog"
          aria-modal="true"
          aria-label={t.cmdk.searchButton}
        >
          <motion.div
            initial={reduce ? { opacity: 0 } : { opacity: 0, scale: 0.97, y: -6 }}
            animate={reduce ? { opacity: 1 } : { opacity: 1, scale: 1, y: 0 }}
            exit={reduce ? { opacity: 0 } : { opacity: 0, scale: 0.98, y: -4 }}
            transition={{ duration: 0.14, ease: APPLE_EASE }}
            onClick={(e) => e.stopPropagation()}
            onKeyDown={handleKeyDown}
            style={{ backgroundColor: "var(--bg)", borderColor: "var(--line-strong)" }}
            className="w-full max-w-xl overflow-hidden rounded-2xl border shadow-[0_28px_80px_-16px_rgba(0,0,0,0.78)]"
          >
            <div className="flex items-center gap-3 border-b border-line px-4 py-3.5 transition-colors focus-within:border-emerald/45">
              <Search className="h-4 w-4 shrink-0 text-muted" />
              <input
                ref={inputRef}
                type="text"
                value={query}
                onChange={(e) => {
                  setQuery(e.target.value);
                  setActiveIndex(0);
                }}
                placeholder={t.cmdk.placeholder}
                className="cmdk-input w-full bg-transparent text-base text-fg placeholder:text-faint focus:outline-none sm:text-sm"
              />
              <kbd className="num hidden rounded-md border border-line bg-panel px-1.5 py-0.5 text-[11px] text-faint sm:inline-block">
                ESC
              </kbd>
            </div>

            <div className="max-h-[58vh] overflow-y-auto p-2">
              {filtered.length === 0 ? (
                <div className="px-4 py-8 text-center text-sm text-muted">{t.cmdk.empty}</div>
              ) : (
                (["nav", "vault", "prefs"] as const).map((group) => {
                  const groupItems = filtered.filter((item) => item.group === group);
                  if (groupItems.length === 0) return null;
                  return (
                    <div key={group} className="mb-2 last:mb-0">
                      <div className="num px-3 py-1.5 text-[10px] font-semibold uppercase tracking-[0.16em] text-faint">
                        {groupLabels[group]}
                      </div>
                      {groupItems.map((item) => {
                        const globalIdx = filtered.indexOf(item);
                        const active = globalIdx === safeIndex;
                        const Icon = item.icon;
                        return (
                          <button
                            key={item.id}
                            type="button"
                            onMouseEnter={() => setActiveIndex(globalIdx)}
                            onClick={() => item.run()}
                            className={cx(
                              "flex w-full cursor-pointer items-center gap-3 rounded-xl px-3 py-2.5 text-left text-sm",
                              active ? "bg-emerald/15 text-fg" : "text-muted hover:text-fg",
                            )}
                          >
                            <Icon className={cx("h-4 w-4 shrink-0", active ? "text-emerald" : "text-faint")} />
                            <span className="flex-1 truncate font-medium">{item.label}</span>
                          </button>
                        );
                      })}
                    </div>
                  );
                })
              )}
            </div>

            <div className="hidden items-center justify-between border-t border-line px-4 py-2 text-[11px] text-faint sm:flex">
              <div className="flex items-center gap-3">
                <span>↑↓ {t.cmdk.hintNavigate}</span>
                <span>↵ {t.cmdk.hintSelect}</span>
                <span>ESC {t.cmdk.hintClose}</span>
              </div>
              <span className="num">OffBook</span>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
