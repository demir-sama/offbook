"use client";

import { useEffect, useRef, useState, type ButtonHTMLAttributes, type InputHTMLAttributes, type ReactNode } from "react";
import { ExternalLink, Loader2 } from "lucide-react";
import { motion } from "motion/react";
import { APPLE_LARGE_SPRING, APPLE_TAP_SPRING, usePrefersReducedMotion } from "@/lib/motion";
import { txUrl, addressUrl } from "@/lib/deployments";
import { shortHex, shortAddress } from "@/lib/math";
import { APP_I18N } from "@/lib/app-i18n";
import { useLanguage } from "./LanguageProvider";

export function cx(...parts: Array<string | false | null | undefined>) {
  return parts.filter(Boolean).join(" ");
}

export function Panel({
  children,
  className,
  title,
  eyebrow,
  subtitle,
  right,
  tone = "default",
}: {
  children: ReactNode;
  className?: string;
  title?: ReactNode;
  eyebrow?: ReactNode;
  subtitle?: ReactNode;
  right?: ReactNode;
  tone?: "default" | "warm" | "smoked";
}) {
  return (
    <section
      className={cx(
        "glass glass-lift overflow-hidden rounded-[24px]",
        tone === "warm" && "glass-warm",
        tone === "smoked" && "glass-smoked",
        className,
      )}
    >
      {(title || eyebrow || right) && (
        <header className="relative flex flex-wrap items-start justify-between gap-3 border-b border-line px-4 py-4 sm:px-6 sm:py-5">
          <div className="min-w-0">
            {eyebrow && <div className="num text-xs uppercase tracking-[0.16em] text-faint">{eyebrow}</div>}
            {title && <h2 className="display mt-0.5 text-lg font-semibold tracking-tight text-fg sm:text-xl">{title}</h2>}
            {subtitle && <p className="mt-1.5 text-sm leading-relaxed text-muted sm:text-[15px]">{subtitle}</p>}
          </div>
          {right && <div className="shrink-0">{right}</div>}
        </header>
      )}
      <div className="relative p-4 sm:p-6">{children}</div>
    </section>
  );
}

type Variant = "primary" | "secondary" | "ghost" | "danger" | "amber";
type Size = "sm" | "md" | "lg";

export function Button({
  variant = "secondary",
  size = "md",
  loading,
  className,
  children,
  disabled,
  ...rest
}: Omit<ButtonHTMLAttributes<HTMLButtonElement>, "onDrag" | "onDragStart" | "onDragEnd" | "onAnimationStart"> & {
  variant?: Variant;
  size?: Size;
  loading?: boolean;
}) {
  const styles: Record<Variant, string> = {
    primary:
      "border-emerald/50 text-[#03140c] bg-[linear-gradient(180deg,#6ff0bb,#2fc98d)] shadow-[inset_0_1px_0_rgba(255,255,255,0.55),0_8px_24px_-10px_rgba(62,224,161,0.65)] hover:brightness-105",
    secondary: "glass-btn-secondary text-fg hover:border-linestrong backdrop-blur-md",
    ghost: "bg-transparent text-muted hover:text-fg border-transparent hover:bg-line/50",
    danger: "bg-crimson/[0.08] text-crimson border-crimson/35 hover:bg-crimson/15",
    amber: "bg-amber/[0.09] text-amber border-amber/35 hover:bg-amber/15",
  };
  const sizes: Record<Size, string> = {
    sm: "min-h-[38px] px-3.5 py-2 text-xs sm:text-sm",
    md: "min-h-[44px] px-4 py-2.5 text-sm sm:text-[15px]",
    lg: "min-h-[50px] px-6 py-3 text-base",
  };
  const isDisabled = Boolean(disabled || loading);
  return (
    <motion.button
      {...rest}
      disabled={isDisabled}
      whileTap={isDisabled ? undefined : { scale: 0.97 }}
      transition={APPLE_TAP_SPRING}
      className={cx(
        "inline-flex items-center justify-center gap-2 rounded-full border font-medium transition-[filter,background-color,border-color,box-shadow] disabled:cursor-not-allowed disabled:opacity-45",
        sizes[size],
        styles[variant],
        className,
      )}
    >
      {loading && <Loader2 className="h-4 w-4 animate-spin" />}
      {children}
    </motion.button>
  );
}

export function Badge({
  children,
  tone = "neutral",
  className,
}: {
  children: ReactNode;
  tone?: "neutral" | "emerald" | "amber" | "gold" | "crimson" | "sky";
  className?: string;
}) {
  const tones = {
    neutral: "border-line text-muted bg-panel",
    emerald: "border-emerald/35 text-emerald bg-emerald/10",
    amber: "border-amber/35 text-amber bg-amber/10",
    gold: "border-gold/40 text-gold bg-gold/12",
    crimson: "border-crimson/35 text-crimson bg-crimson/10",
    sky: "border-sky/35 text-sky bg-sky/10",
  };
  return (
    <span
      className={cx(
        "num inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs uppercase tracking-[0.1em] backdrop-blur-md",
        tones[tone],
        className,
      )}
    >
      {children}
    </span>
  );
}

export function Field({
  label,
  suffix,
  hint,
  ...rest
}: InputHTMLAttributes<HTMLInputElement> & { label: string; suffix?: ReactNode; hint?: ReactNode }) {
  return (
    <label className="block">
      <div className="mb-2 flex items-baseline justify-between gap-2">
        <span className="text-sm font-medium text-fg sm:text-[15px]">{label}</span>
        {hint && <span className="num text-xs text-faint sm:text-sm">{hint}</span>}
      </div>
      <div className="glass-input flex items-center rounded-xl focus-within:border-emerald/60">
        <input
          {...rest}
          inputMode={rest.inputMode ?? "decimal"}
          autoComplete="off"
          className="num min-h-[48px] w-full bg-transparent px-4 py-3 text-base text-fg placeholder:text-faint focus:outline-none"
        />
        {suffix && <div className="num shrink-0 px-4 text-sm text-muted">{suffix}</div>}
      </div>
    </label>
  );
}

export function Stat({
  label,
  value,
  sub,
  tone,
}: {
  label: string;
  value: ReactNode;
  sub?: ReactNode;
  tone?: "emerald" | "amber" | "crimson" | "muted";
}) {
  const color =
    tone === "emerald"
      ? "text-emerald"
      : tone === "amber"
        ? "text-amber"
        : tone === "crimson"
          ? "text-crimson"
          : tone === "muted"
            ? "text-muted"
            : "text-fg";
  return (
    <div className="glass-inset rounded-2xl px-4 py-3.5">
      <div className="text-xs font-medium uppercase tracking-[0.12em] text-faint">{label}</div>
      <div className={cx("num mt-1 text-xl font-semibold", color)}>{value}</div>
      {sub && <div className="mt-1 text-xs sm:text-sm text-muted">{sub}</div>}
    </div>
  );
}

export function TxLink({ hash, label }: { hash: string; label?: string }) {
  return (
    <a href={txUrl(hash)} target="_blank" rel="noreferrer" className="num inline-flex items-center gap-1.5 text-sm text-sky hover:underline">
      {label ?? shortHex(hash, 10, 8)} <ExternalLink className="h-3.5 w-3.5" />
    </a>
  );
}

export function AddressLink({ address, label }: { address: string; label?: string }) {
  return (
    <a href={addressUrl(address)} target="_blank" rel="noreferrer" className="num inline-flex items-center gap-1.5 text-sm text-sky hover:underline">
      {label ?? shortAddress(address)} <ExternalLink className="h-3.5 w-3.5" />
    </a>
  );
}

export function Notice({
  tone = "neutral",
  title,
  children,
}: {
  tone?: "neutral" | "emerald" | "amber" | "crimson" | "sky";
  title?: ReactNode;
  children: ReactNode;
}) {
  const tones = {
    neutral: "border-line text-muted bg-panel",
    emerald: "border-emerald/35 bg-emerald/10 text-emerald",
    amber: "border-amber/35 bg-amber/10 text-amber",
    gold: "border-gold/40 bg-gold/12 text-gold",
    crimson: "border-crimson/35 bg-crimson/10 text-crimson",
    sky: "border-sky/35 bg-sky/10 text-sky",
  };
  return (
    <div className={cx("rounded-2xl border px-4 py-3 text-sm leading-relaxed backdrop-blur-md sm:text-[15px]", tones[tone])}>
      {title && <div className="mb-1 font-semibold">{title}</div>}
      {children}
    </div>
  );
}

export type Step = { label: string; state: "idle" | "active" | "done" | "error" };

export function Stepper({ steps }: { steps: Step[] }) {
  return (
    <ol className="grid gap-2.5 sm:grid-cols-3">
      {steps.map((s, i) => (
        <li
          key={s.label}
          className={cx(
            "flex items-center gap-2.5 rounded-xl border px-3.5 py-2.5 text-sm backdrop-blur-md",
            s.state === "done" && "border-emerald/40 bg-emerald/10 text-emerald",
            s.state === "active" && "border-amber/50 bg-amber/10 text-amber",
            s.state === "error" && "border-crimson/50 bg-crimson/10 text-crimson",
            s.state === "idle" && "border-line bg-panel text-faint",
          )}
        >
          <span className="num flex h-6 w-6 shrink-0 items-center justify-center rounded-full border border-current text-xs">
            {s.state === "active" ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : s.state === "done" ? "✓" : i + 1}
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
  const reduce = usePrefersReducedMotion();
  const [shown, setShown] = useState(text);
  const frame = useRef(0);
  useEffect(() => {
    if (reduce) return;
    let raf = 0;
    const start = performance.now();
    const dur = 650;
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
export function LtvGauge({ ltv, bare = false }: { ltv: number | null; bare?: boolean }) {
  const { lang } = useLanguage();
  const g = APP_I18N[lang].gauge;
  const pct = ltv === null ? 0 : Math.max(0, Math.min(100, ltv));
  const color = ltv === null ? "var(--faint)" : ltv > 80 ? "var(--crimson)" : ltv > 75 ? "var(--amber)" : "var(--emerald)";
  const R = 78;
  const C = Math.PI * R;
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
    <div className={bare ? "px-1 py-1" : "glass-inset rounded-2xl px-4 pb-3.5 pt-4"}>
      <div className="relative mx-auto w-full max-w-[260px]">
        <svg viewBox="0 0 200 112" className="w-full" role="img" aria-label={ltv === null ? g.hiddenAria : "LTV " + pct.toFixed(1) + "%"}>
          <path d="M22 96 A78 78 0 0 1 178 96" fill="none" stroke="var(--gauge-track)" strokeWidth="10" strokeLinecap="round" />
          <motion.path
            d="M22 96 A78 78 0 0 1 178 96"
            fill="none"
            stroke={color}
            strokeWidth="10"
            strokeLinecap="round"
            strokeDasharray={C}
            initial={{ strokeDashoffset: C }}
            animate={{ strokeDashoffset: C - dash }}
            transition={APPLE_LARGE_SPRING}
          />
          <line {...t75} stroke="var(--amber)" strokeWidth="2" strokeLinecap="round" />
          <line {...t80} stroke="var(--crimson)" strokeWidth="2" strokeLinecap="round" />
          <text x="22" y="110" fill="var(--faint)" fontSize="9" fontFamily="var(--font-jetbrains-mono)">0%</text>
          <text x="178" y="110" fill="var(--faint)" fontSize="9" textAnchor="end" fontFamily="var(--font-jetbrains-mono)">100%</text>
        </svg>
        <div className="pointer-events-none absolute inset-x-0 bottom-3 text-center">
          <div className="text-xs uppercase tracking-[0.16em] text-faint">LTV</div>
          <div className="num text-2xl font-semibold" style={{ color }}>
            {ltv === null ? "—" : <Scramble text={pct.toFixed(1) + "%"} />}
          </div>
        </div>
      </div>
      <div className="num mt-1.5 flex flex-wrap justify-center gap-x-4 gap-y-1 text-xs">
        <span className="text-amber"><span className="mr-1.5 inline-block h-2.5 w-0.5 bg-amber align-middle" />{g.maxBorrow}</span>
        <span className="text-crimson"><span className="mr-1.5 inline-block h-2.5 w-0.5 bg-crimson align-middle" />{g.liquidation}</span>
      </div>
    </div>
  );
}
