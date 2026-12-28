"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { AnimatePresence, motion } from "motion/react";
import {
  ArrowUpRight,
  Check,
  Copy,
  ExternalLink,
  RotateCcw,
  Send,
  Sparkles,
} from "lucide-react";
import { APPLE_SPRING, APPLE_TAP_SPRING, usePrefersReducedMotion } from "@/lib/motion";
import { useLanguage } from "./LanguageProvider";
import { useSound } from "./SoundProvider";
import { OffBookMark } from "./OffBookLogo";
import { cx } from "./ui";

export interface AgentAction {
  label: string;
  href: string;
  external?: boolean;
}

export interface AgentReply {
  answer: string;
  steps?: string[];
  actions?: AgentAction[];
  contracts?: Array<{ label: string; address: string }>;
  followUps: string[];
  liveSnapshot: { bnbPriceUsd: number; encryptedOps: number; chainId: number; maxLtvPct: number; liqLtvPct: number };
  skillTag: string;
  intent?: string;
  engine?: string;
  latencyMs?: number;
}

type ChatItem =
  | { id: string; role: "user"; text: string }
  | { id: string; role: "assistant"; reply: AgentReply };

const STARTERS = {
  en: [
    "How do I borrow step by step?",
    "How does OffBook keep my loan private?",
    "What happens if BNB drops in price?",
    "How do I connect MetaMask on my phone?",
    "Can I try OffBook for free right now?",
    "What are the live activity numbers?",
  ],
  zh: [
    "如何一步步借出数字美元？",
    "OffBook 如何保护我的借款隐私？",
    "如果 BNB 下跌了会发生什么？",
    "如何在手机上连接 MetaMask？",
    "我现在可以免费试用吗？",
    "当前有哪些实时数据？",
  ],
} as const;

function CopyChip({ label, address }: { label: string; address: string }) {
  const { t } = useLanguage();
  const sound = useSound();
  const [copied, setCopied] = useState(false);
  return (
    <motion.button
      type="button"
      data-sound="custom"
      whileTap={{ scale: 0.97 }}
      transition={APPLE_TAP_SPRING}
      onClick={() => {
        sound.playClick();
        navigator.clipboard?.writeText(address).catch(() => undefined);
        setCopied(true);
        window.setTimeout(() => setCopied(false), 1600);
      }}
      title={address}
      className="group inline-flex max-w-full cursor-pointer items-center gap-2 rounded-xl border border-line bg-panel/70 px-3 py-2 text-left transition-colors hover:border-linestrong"
    >
      <span className="min-w-0">
        <span className="block truncate text-[11px] font-semibold text-muted">{label}</span>
        <span className="num block break-all text-[11.5px] leading-snug text-fg">{address}</span>
      </span>
      <span className={cx("inline-flex shrink-0 items-center gap-1 text-[11px] font-semibold", copied ? "text-emerald" : "text-faint group-hover:text-fg")}>
        {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
        <span className="hidden sm:inline">{copied ? t.assistant.copied : t.assistant.copy}</span>
      </span>
    </motion.button>
  );
}

function TypingIndicator({ label }: { label: string }) {
  return (
    <div className="flex items-center gap-2 px-1 text-xs text-muted" aria-live="polite">
      <span className="flex items-center gap-1">
        {[0, 1, 2].map((i) => (
          <motion.span
            key={i}
            className="h-1.5 w-1.5 rounded-full bg-emerald"
            animate={{ opacity: [0.3, 1, 0.3], y: [0, -2, 0] }}
            transition={{ duration: 0.9, repeat: Infinity, delay: i * 0.15 }}
          />
        ))}
      </span>
      <span>{label}</span>
    </div>
  );
}

export function SkillAgentPanel({
  variant = "section",
  className,
  autoFocus = false,
}: {
  variant?: "section" | "drawer";
  className?: string;
  autoFocus?: boolean;
}) {
  const { lang, t } = useLanguage();
  const a = t.assistant;
  const sound = useSound();
  const reduce = usePrefersReducedMotion();

  const [items, setItems] = useState<ChatItem[]>([]);
  const [input, setInput] = useState("");
  const [pending, setPending] = useState(false);
  const [activeSkill, setActiveSkill] = useState<string | null>(null);
  const [snapshot, setSnapshot] = useState<AgentReply["liveSnapshot"] | null>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const counter = useRef(0);

  const nextId = () => {
    counter.current += 1;
    return "m" + counter.current;
  };

  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    el.scrollTo({ top: el.scrollHeight, behavior: reduce ? "auto" : "smooth" });
  }, [items, pending, reduce]);

  useEffect(() => {
    if (autoFocus) inputRef.current?.focus({ preventScroll: true });
  }, [autoFocus]);

  const ask = useCallback(
    async (raw: string) => {
      const message = raw.trim();
      if (!message || pending) return;
      sound.playToggle(true);
      const history = items.slice(-8).map((it) =>
        it.role === "user" ? { role: "user" as const, content: it.text } : { role: "assistant" as const, content: it.reply.answer },
      );
      setItems((prev) => [...prev, { id: nextId(), role: "user", text: message }]);
      setInput("");
      setPending(true);
      const started = Date.now();
      let reply: AgentReply;
      try {
        const res = await fetch("/api/assistant", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ message, lang, history }),
        });
        const data = (await res.json()) as Partial<AgentReply> & { ok?: boolean; error?: string };
        if (!res.ok || !data.answer) throw new Error(data.error || "assistant error");
        reply = {
          answer: data.answer,
          steps: data.steps,
          actions: data.actions,
          contracts: data.contracts,
          followUps: data.followUps ?? [],
          liveSnapshot: data.liveSnapshot ?? { bnbPriceUsd: 600, encryptedOps: 0, chainId: 97, maxLtvPct: 75, liqLtvPct: 80 },
          skillTag: data.skillTag ?? "",
          intent: data.intent,
          engine: data.engine,
          latencyMs: data.latencyMs ?? Date.now() - started,
        };
      } catch {
        reply = {
          answer: a.errorText,
          followUps: [...STARTERS[lang]].slice(0, 3),
          liveSnapshot: snapshot ?? { bnbPriceUsd: 600, encryptedOps: 0, chainId: 97, maxLtvPct: 75, liqLtvPct: 80 },
          skillTag: a.guidedSkill,
        };
      }
      // Keep the typing indicator visible briefly for a natural conversational rhythm.
      const elapsed = Date.now() - started;
      if (elapsed < 380 && !reduce) await new Promise((r) => setTimeout(r, 380 - elapsed));
      setItems((prev) => [...prev, { id: nextId(), role: "assistant", reply }]);
      setActiveSkill(reply.skillTag || null);
      setSnapshot(reply.liveSnapshot);
      setPending(false);
    },
    [pending, items, lang, sound, a.errorText, a.guidedSkill, snapshot, reduce],
  );

  function reset() {
    sound.playDrawer(false);
    setItems([]);
    setActiveSkill(null);
    setInput("");
    inputRef.current?.focus({ preventScroll: true });
  }

  const starters = STARTERS[lang];
  const isDrawer = variant === "drawer";

  return (
    <div
      className={cx(
        "flex min-h-0 flex-col overflow-hidden",
        isDrawer ? "h-full" : "glass-inner rounded-[24px] border border-line",
        className,
      )}
      data-skill-agent={variant}
    >
      {/* Header bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line bg-panel/60 px-4 py-3 sm:px-5">
        <div className="flex min-w-0 items-center gap-2.5">
          <OffBookMark size={28} />
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-sm font-semibold text-fg">{a.agentName}</span>
              <span className="num inline-flex items-center gap-1.5 rounded-full border border-emerald/35 bg-emerald/10 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-[0.12em] text-emerald">
                <span className="relative flex h-1.5 w-1.5">
                  <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald opacity-60" />
                  <span className="relative inline-flex h-1.5 w-1.5 rounded-full bg-emerald" />
                </span>
                {a.livePill}
              </span>
            </div>
            <AnimatePresence mode="wait" initial={false}>
              <motion.div
                key={activeSkill ?? "idle"}
                initial={{ opacity: 0, y: 4 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -4 }}
                transition={APPLE_SPRING}
                className="num mt-0.5 truncate text-[11px] text-gold"
              >
                {activeSkill ?? a.idleSkill}
              </motion.div>
            </AnimatePresence>
          </div>
        </div>
        <motion.button
          type="button"
          data-sound="custom"
          whileTap={{ scale: 0.95 }}
          transition={APPLE_TAP_SPRING}
          onClick={reset}
          disabled={items.length === 0}
          className="glass-btn-secondary inline-flex min-h-[34px] cursor-pointer items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold text-muted transition-colors hover:text-fg disabled:cursor-default disabled:opacity-45"
        >
          <RotateCcw className="h-3.5 w-3.5" />
          <span>{a.reset}</span>
        </motion.button>
      </div>

      {/* Message stream */}
      <div
        ref={scrollRef}
        className={cx(
          "flex-1 space-y-4 overflow-y-auto overscroll-contain px-4 py-4 sm:px-5",
          isDrawer ? "min-h-0" : "max-h-[560px] min-h-[340px]",
        )}
        aria-live="polite"
      >
        {items.length === 0 && (
          <motion.div
            initial={reduce ? { opacity: 0 } : { opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={APPLE_SPRING}
            className="space-y-4"
          >
            <div className="flex gap-3">
              <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-gold/30 bg-gold/10">
                <Sparkles className="h-4 w-4 text-gold" />
              </div>
              <div className="glass-inner max-w-[92%] rounded-2xl rounded-tl-md px-4 py-3 text-sm leading-[1.65] text-fg sm:text-[15px]">
                {a.greeting}
              </div>
            </div>
            <div>
              <div className="num mb-2 px-1 text-[11px] font-semibold uppercase tracking-[0.14em] text-faint">{a.tryAsking}</div>
              <div className="grid grid-cols-1 gap-2 min-[400px]:grid-cols-2 sm:flex sm:flex-wrap">
                {starters.map((s) => (
                  <motion.button
                    key={s}
                    type="button"
                    data-sound="custom"
                    whileTap={{ scale: 0.97 }}
                    transition={APPLE_TAP_SPRING}
                    onClick={() => void ask(s)}
                    className="inline-flex min-h-[42px] w-full cursor-pointer items-center rounded-2xl border border-line bg-panel/70 px-3.5 py-2 text-left text-[13px] font-medium leading-snug text-fg transition-colors hover:border-emerald/45 hover:bg-emerald/10 sm:w-auto sm:rounded-full sm:py-1.5"
                  >
                    {s}
                  </motion.button>
                ))}
              </div>
            </div>
          </motion.div>
        )}

        <AnimatePresence initial={false}>
          {items.map((item) =>
            item.role === "user" ? (
              <motion.div
                key={item.id}
                initial={reduce ? { opacity: 0 } : { opacity: 0, y: 12, scale: 0.98 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                transition={APPLE_SPRING}
                className="flex justify-end"
              >
                <div className="max-w-[85%] rounded-2xl rounded-tr-md border border-emerald/35 bg-emerald/15 px-4 py-2.5 text-sm leading-[1.6] text-fg sm:text-[15px]">
                  {item.text}
                </div>
              </motion.div>
            ) : (
              <motion.div
                key={item.id}
                initial={reduce ? { opacity: 0 } : { opacity: 0, y: 14, scale: 0.985 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                transition={APPLE_SPRING}
                className="flex gap-3"
              >
                <div className="mt-0.5 hidden h-8 w-8 shrink-0 items-center justify-center rounded-full border border-gold/30 bg-gold/10 sm:flex">
                  <Sparkles className="h-4 w-4 text-gold" />
                </div>
                <div className="min-w-0 flex-1 space-y-3">
                  <div className="glass-inner rounded-2xl rounded-tl-md px-4 py-3.5">
                    {item.reply.skillTag && (
                      <div className="num mb-2 inline-flex items-center rounded-full border border-gold/30 bg-gold/10 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-[0.12em] text-gold">
                        {item.reply.skillTag}
                      </div>
                    )}
                    <p className="whitespace-pre-line text-sm leading-[1.7] text-fg sm:text-[15px]">{item.reply.answer}</p>

                    {item.reply.steps && item.reply.steps.length > 0 && (
                      <ol className="mt-3 space-y-2">
                        {item.reply.steps.map((step, idx) => (
                          <motion.li
                            key={idx}
                            initial={reduce ? false : { opacity: 0, x: -6 }}
                            animate={{ opacity: 1, x: 0 }}
                            transition={{ ...APPLE_SPRING, delay: reduce ? 0 : 0.04 * idx }}
                            className="flex gap-3 rounded-xl border border-line bg-panel/60 px-3 py-2.5"
                          >
                            <span className="num mt-0.5 inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-lg border border-gold/35 bg-gold/10 text-[11px] font-semibold text-gold">
                              {idx + 1}
                            </span>
                            <span className="text-[13px] leading-[1.6] text-fg sm:text-sm">{step}</span>
                          </motion.li>
                        ))}
                      </ol>
                    )}

                    {item.reply.contracts && item.reply.contracts.length > 0 && (
                      <div className="mt-3 grid gap-2 sm:grid-cols-2">
                        {item.reply.contracts.map((c) => (
                          <CopyChip key={c.address + c.label} label={c.label} address={c.address} />
                        ))}
                      </div>
                    )}

                    {item.reply.actions && item.reply.actions.length > 0 && (
                      <div className="mt-3 flex flex-wrap gap-2">
                        {item.reply.actions.map((act) =>
                          act.external ? (
                            <a
                              key={act.href + act.label}
                              href={act.href}
                              target="_blank"
                              rel="noreferrer"
                              className="inline-flex min-h-[34px] items-center gap-1.5 rounded-full border border-sky/35 bg-sky/10 px-3 py-1 text-xs font-semibold text-sky transition-colors hover:bg-sky/20"
                            >
                              {act.label}
                              <ExternalLink className="h-3 w-3" />
                            </a>
                          ) : (
                            <Link
                              key={act.href + act.label}
                              href={act.href}
                              className="inline-flex min-h-[34px] items-center gap-1.5 rounded-full border border-emerald/40 bg-emerald/12 px-3 py-1 text-xs font-semibold text-emerald transition-colors hover:bg-emerald/20"
                            >
                              {act.label}
                              <ArrowUpRight className="h-3 w-3" />
                            </Link>
                          ),
                        )}
                      </div>
                    )}

                    <div className="num mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 border-t border-line pt-2.5 text-[10.5px] text-faint">
                      <span>BNB ${item.reply.liveSnapshot.bnbPriceUsd.toFixed(2)}</span>
                      <span>${item.reply.liveSnapshot.encryptedOps.toLocaleString("en-US")} {a.opsLabel}</span>
                      <span>{a.chainLabel} ${item.reply.liveSnapshot.chainId}</span>
                      <span>{a.maxLtvLabel} ${item.reply.liveSnapshot.maxLtvPct}%</span>
                      <span>{a.liqLabel} ${item.reply.liveSnapshot.liqLtvPct}%</span>
                      <span className="text-emerald">0 Bytes</span>
                    </div>
                  </div>

                  {item.reply.followUps.length > 0 && (
                    <div className="flex flex-wrap gap-2">
                      {item.reply.followUps.map((f) => (
                        <motion.button
                          key={f}
                          type="button"
                          data-sound="custom"
                          whileTap={{ scale: 0.97 }}
                          transition={APPLE_TAP_SPRING}
                          onClick={() => void ask(f)}
                          className="inline-flex min-h-[34px] cursor-pointer items-center rounded-full border border-line bg-panel/60 px-3 py-1 text-left text-xs font-medium text-muted transition-colors hover:border-gold/40 hover:text-fg"
                        >
                          {f}
                        </motion.button>
                      ))}
                    </div>
                  )}
                </div>
              </motion.div>
            ),
          )}
        </AnimatePresence>

        {pending && <TypingIndicator label={a.thinking} />}
      </div>

      {/* Input bar */}
      <form
        className="border-t border-line bg-panel/60 px-3 py-3 sm:px-4"
        onSubmit={(e) => {
          e.preventDefault();
          void ask(input);
        }}
      >
        <div className="glass-input flex items-center gap-2 rounded-full border border-line py-1.5 pl-4 pr-1.5 focus-within:border-emerald/45">
          <input
            ref={inputRef}
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder={a.placeholder}
            aria-label={a.placeholder}
            maxLength={1000}
            enterKeyHint="send"
            className="min-w-0 flex-1 bg-transparent py-1.5 text-sm text-fg outline-none placeholder:text-faint sm:text-[15px]"
          />
          <motion.button
            type="submit"
            data-sound="custom"
            whileTap={{ scale: 0.97 }}
            transition={APPLE_TAP_SPRING}
            disabled={!input.trim() || pending}
            aria-label={a.send}
            className="inline-flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded-full border border-emerald/50 bg-[linear-gradient(180deg,#6ff0bb,#2fc98d)] text-[#03140c] shadow-[inset_0_1px_0_rgba(255,255,255,0.55),0_10px_24px_-12px_rgba(62,224,161,0.8)] transition-[filter] hover:brightness-105 disabled:cursor-default disabled:opacity-45"
          >
            <Send className="h-4 w-4" />
          </motion.button>
        </div>
        <div className="num mt-2 px-2 text-[10.5px] text-faint">{a.disclaimer}</div>
      </form>
    </div>
  );
}
