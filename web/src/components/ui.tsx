"use client";

import { useEffect, useRef, useState, type ButtonHTMLAttributes, type InputHTMLAttributes, type ReactNode } from "react";
import { ExternalLink, Loader2 } from "lucide-react";
import { motion, useReducedMotion } from "motion/react";
import { txUrl, addressUrl } from "@/lib/deployments";
import { shortHex, shortAddress } from "@/lib/math";

export function cx(...parts: Array<string | false | null | undefined>) {
  return parts.filter(Boolean).join(" ");
}

export function Panel({
  children,
  className,
  title,
  eyebrow,
  right,
  tone = "default",
}: {
  children: ReactNode;
  className?: string;
  title?: ReactNode;
  eyebrow?: ReactNode;
  right?: ReactNode;
  tone?: "default" | "warm" | "smoked";
}) {
  return (
    <section
      className={cx(
        "glass overflow-hidden rounded-[22px]",
        tone === "warm" && "glass-warm",
        tone === "smoked" && "glass-smoked scanline",
        className,
      )}
    >
      {(title || eyebrow || right) && (
        <header className="relative flex items-start justify-between gap-3 border-b border-white/[0.07] px-5 py-4">
          <div>
            {eyebrow && <div className="num text-[10px] uppercase tracking-[0.2em] text-faint">{eyebrow}</div>}
            {title && <h2 className="display mt-0.5 text-[15px] font-semibold tracking-tight text-fg">{title}</h2>}
          </div>
          {right}
        </header>
      )}
      <div className="relative p-5">{children}</div>
    </section>
  );
}

type Variant = "primary" | "secondary" | "ghost" | "danger" | "amber";

export function Button({ variant = "secondary", loading, className, children, disabled, ...rest }: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant; loading?: boolean }) {
  const styles: Record<Variant, string> = {
    primary:
      "border-emerald/50 text-[#03140c] bg-[linear-gradient(180deg,#6ff0bb,#2fc98d)] shadow-[inset_0_1px_0_rgba(255,255,255,0.55),0_8px_24px_-10px_rgba(62,224,161,0.7)] hover:brightness-110",
    secondary:
      "border-white/12 text-fg bg-[linear-gradient(180deg,rgba(255,255,255,0.10),rgba(255,255,255,0.035))] shadow-[inset_0_1px_0_rgba(255,255,255,0.18)] hover:border-white/25 hover:bg-white/[0.09] backdrop-blur-md",
    ghost: "bg-transparent text-muted hover:text-fg border-transparent hover:bg-white/[0.05]",
    danger: "bg-crimson/[0.06] text-crimson border-crimson/35 hover:bg-crimson/15 shadow-[inset_0_1px_0_rgba(255,255,255,0.08)]",
    amber: "bg-amber/[0.07] text-amber border-amber/35 hover:bg-amber/15 shadow-[inset_0_1px_0_rgba(255,255,255,0.08)]",
  };
  return (
    <button
      {...rest}
      disabled={disabled || loading}
      className={cx(
        "inline-flex items-center justify-center gap-2 rounded-full border px-4 py-2 text-xs font-medium transition-[filter,background-color,border-color,transform] active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-45",
        styles[variant],
        className,
      )}
    >
      {loading && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
      {children}
    </button>
  );
}

export function Badge({ children, tone = "neutral", className }: { children: ReactNode; tone?: "neutral" | "emerald" | "amber" | "crimson" | "sky"; className?: string }) {
  const tones = {
    neutral: "border-white/12 text-muted bg-white/[0.05]",
    emerald: "border-emerald/35 text-emerald bg-emerald/10",
    amber: "border-amber/35 text-amber bg-amber/10",
    crimson: "border-crimson/35 text-crimson bg-crimson/10",
    sky: "border-sky/35 text-sky bg-sky/10",
  };
  return (
    <span className={cx("num inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] uppercase tracking-[0.12em] shadow-[inset_0_1px_0_rgba(255,255,255,0.12)] backdrop-blur-md", tones[tone], className)}>
      {children}
    </span>
  );
}

export function Field({ label, suffix, hint, ...rest }: InputHTMLAttributes<HTMLInputElement> & { label: string; suffix?: ReactNode; hint?: ReactNode }) {
  return (
    <label className="block">
      <div className="mb-1.5 flex items-center justify-between">
        <span className="text-xs text-muted">{label}</span>
        {hint && <span className="num text-[11px] text-faint">{hint}</span>}
      </div>
      <div className="flex items-center rounded-xl border border-white/10 bg-black/25 shadow-[inset_0_1px_0_rgba(255,255,255,0.06)] focus-within:border-emerald/50">
        <input
          {...rest}
          inputMode="decimal"
          autoComplete="off"
          className="num w-full bg-transparent px-3 py-2.5 text-sm text-fg placeholder:text-faint focus:outline-none"
        />
        {suffix && <div className="num shrink-0 px-3 text-xs text-muted">{suffix}</div>}
      </div>
    </label>
  );
}

export function Stat({ label, value, sub, tone }: { label: string; value: ReactNode; sub?: ReactNode; tone?: "emerald" | "amber" | "crimson" | "muted" }) {
  const color = tone === "emerald" ? "text-emerald" : tone === "amber" ? "text-amber" : tone === "crimson" ? "text-crimson" : tone === "muted" ? "text-muted" : "text-fg";
  return (
    <div className="glass-inset rounded-2xl px-3.5 py-3">
      <div className="text-[10px] uppercase tracking-[0.14em] text-faint">{label}</div>
      <div className={cx("num mt-1 text-lg", color)}>{value}</div>
      {sub && <div className="mt-0.5 text-[11px] text-muted">{sub}</div>}
    </div>
  );
}

export function TxLink({ hash, label }: { hash: string; label?: string }) {
  return (
    <a href={txUrl(hash)} target="_blank" rel="noreferrer" className="num inline-flex items-center gap-1 text-sky hover:underline">
      {label ?? shortHex(hash, 10, 8)} <ExternalLink className="h-3 w-3" />
    </a>
  );
}

export function AddressLink({ address }: { address: string }) {
  return (
    <a href={addressUrl(address)} target="_blank" rel="noreferrer" className="num inline-flex items-center gap-1 text-sky hover:underline">
      {shortAddress(address)} <ExternalLink className="h-3 w-3" />
    </a>
  );
}

export function Notice({ tone = "neutral", children }: { tone?: "neutral" | "emerald" | "amber" | "crimson" | "sky"; children: ReactNode }) {
  const tones = {
    neutral: "border-white/10 text-muted bg-white/[0.03]",
    emerald: "border-emerald/30 bg-emerald/[0.08] text-emerald",
    amber: "border-amber/30 bg-amber/[0.08] text-amber",
    crimson: "border-crimson/30 bg-crimson/[0.08] text-crimson",
    sky: "border-sky/30 bg-sky/[0.08] text-sky",
  };
  return <div className={cx("rounded-xl border px-3 py-2 text-xs leading-relaxed backdrop-blur-md", tones[tone])}>{children}</div>;
}

export type Step = { label: string; state: "idle" | "active" | "done" | "error" };

export function Stepper({ steps }: { steps: Step[] }) {
  return (
    <ol className="grid gap-2 sm:grid-cols-3">
      {steps.map((s, i) => (
        <li
          key={s.label}
          className={cx(
            "flex items-center gap-2 rounded-xl border px-3 py-2 text-xs backdrop-blur-md shadow-[inset_0_1px_0_rgba(255,255,255,0.08)]",
            s.state === "done" && "border-emerald/40 text-emerald bg-emerald/[0.06]",
            s.state === "active" && "border-amber/50 text-amber bg-amber/[0.07]",
            s.state === "error" && "border-crimson/50 text-crimson bg-crimson/[0.07]",
            s.state === "idle" && "border-white/10 text-faint bg-white/[0.03]",
          )}
        >
          <span className="num flex h-5 w-5 shrink-0 items-center justify-center rounded-full border border-current text-[10px]">
            {s.state === "active" ? <Loader2 className="h-3 w-3 animate-spin" /> : s.state === "done" ? "✓" : i + 1}
          </span>
          <span>{s.label}</span>
        </li>
      ))}
    </ol>
  );
}

const GLYPHS = "0123456789abcdef";

/** Scrambles ciphertext glyphs, then resolves to the plaintext value once. */
export function Scramble({ text, className }: { text: string; className?: string }) {
  const reduce = useReducedMotion();
  const [shown, setShown] = useState(text);
  const frame = useRef(0);
  useEffect(() => {
    if (reduce) return;
    let raf = 0;
    const start = performance.now();
    const dur = 700;
    const tick = (now: number) => {
      const t = Math.min(1, (now - start) / dur);
      const reveal = Math.floor(t * text.length);
      let out = "";
      for (let i = 0; i < text.length; i++) {
        const ch = text[i];
        if (i < reveal || !/[0-9a-fA-F]/.test(ch)) out += ch;
        else out += GLYPHS[(frame.current + i * 7) % GLYPHS.length];
      }
      frame.current++;
      setShown(t >= 1 ? text : out);
      if (t < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [text, reduce]);
  return <span className={className}>{reduce ? text : shown}</span>;
}

/** Radial LTV arc. Scale 0–100%, markers at 75% max borrow and 80% liquidation. */
export function LtvGauge({ ltv }: { ltv: number | null }) {
  const pct = ltv === null ? 0 : Math.max(0, Math.min(100, ltv));
  const color = ltv === null ? "#6f7b8a" : ltv > 80 ? "#ff6b76" : ltv > 75 ? "#f0b429" : "#3ee0a1";
  const R = 78;
  const C = Math.PI * R; // semicircle length
  const dash = (pct / 100) * C;
  const angle = (p: number) => Math.PI - (p / 100) * Math.PI;
  const tick = (p: number, len: number) => {
    const a = angle(p);
    const x1 = 100 + Math.cos(a) * (R - len);
    const y1 = 96 - Math.sin(a) * (R - len);
    const x2 = 100 + Math.cos(a) * (R + 8);
    const y2 = 96 - Math.sin(a) * (R + 8);
    return { x1, y1, x2, y2 };
  };
  const t75 = tick(75, 10);
  const t80 = tick(80, 10);
  return (
    <div className="glass-inset rounded-2xl px-4 pb-3 pt-4">
      <div className="relative mx-auto w-full max-w-[260px]">
        <svg viewBox="0 0 200 112" className="w-full" role="img" aria-label={ltv === null ? "LTV hidden" : "LTV " + pct.toFixed(1) + "%"}>
          <path d="M22 96 A78 78 0 0 1 178 96" fill="none" stroke="rgba(255,255,255,0.08)" strokeWidth="10" strokeLinecap="round" />
          <motion.path
            d="M22 96 A78 78 0 0 1 178 96"
            fill="none"
            stroke={color}
            strokeWidth="10"
            strokeLinecap="round"
            strokeDasharray={C}
            initial={{ strokeDashoffset: C }}
            animate={{ strokeDashoffset: C - dash }}
            transition={{ duration: 0.9, ease: [0.22, 1, 0.36, 1] }}
            style={{ filter: "drop-shadow(0 0 6px " + color + "88)" }}
          />
          <line {...t75} stroke="#f0b429" strokeWidth="2" strokeLinecap="round" />
          <line {...t80} stroke="#ff6b76" strokeWidth="2" strokeLinecap="round" />
          <text x="22" y="110" fill="#6f7b8a" fontSize="8" fontFamily="var(--font-jetbrains-mono)">0%</text>
          <text x="178" y="110" fill="#6f7b8a" fontSize="8" textAnchor="end" fontFamily="var(--font-jetbrains-mono)">100%</text>
        </svg>
        <div className="pointer-events-none absolute inset-x-0 bottom-3 text-center">
          <div className="text-[10px] uppercase tracking-[0.16em] text-faint">LTV</div>
          <div className="num text-2xl" style={{ color }}>
            {ltv === null ? "—" : <Scramble text={pct.toFixed(1) + "%"} />}
          </div>
        </div>
      </div>
      <div className="num mt-1 flex flex-wrap justify-center gap-x-4 gap-y-0.5 text-[10px]">
        <span className="text-amber"><span className="mr-1 inline-block h-2 w-px bg-amber align-middle" />75% max borrow</span>
        <span className="text-crimson"><span className="mr-1 inline-block h-2 w-px bg-crimson align-middle" />80% liquidation</span>
      </div>
    </div>
  );
}
