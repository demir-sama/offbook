"use client";

import type { ButtonHTMLAttributes, InputHTMLAttributes, ReactNode } from "react";
import { ExternalLink, Loader2 } from "lucide-react";
import { txUrl, addressUrl } from "@/lib/deployments";
import { shortHex, shortAddress } from "@/lib/math";

export function cx(...parts: Array<string | false | null | undefined>) {
  return parts.filter(Boolean).join(" ");
}

export function Panel({ children, className, title, eyebrow, right }: { children: ReactNode; className?: string; title?: ReactNode; eyebrow?: ReactNode; right?: ReactNode }) {
  return (
    <section className={cx("rounded-md border border-line bg-panel", className)}>
      {(title || eyebrow || right) && (
        <header className="flex items-start justify-between gap-3 border-b border-line px-4 py-3">
          <div>
            {eyebrow && <div className="num text-[10px] uppercase tracking-[0.18em] text-faint">{eyebrow}</div>}
            {title && <h2 className="text-sm font-medium text-fg">{title}</h2>}
          </div>
          {right}
        </header>
      )}
      <div className="p-4">{children}</div>
    </section>
  );
}

type Variant = "primary" | "secondary" | "ghost" | "danger" | "amber";

export function Button({ variant = "secondary", loading, className, children, disabled, ...rest }: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant; loading?: boolean }) {
  const styles: Record<Variant, string> = {
    primary: "bg-emerald text-[#04140d] hover:bg-[#4fe0a8] border-emerald",
    secondary: "bg-panel2 text-fg hover:border-linestrong border-line",
    ghost: "bg-transparent text-muted hover:text-fg border-transparent",
    danger: "bg-transparent text-crimson border-crimson/40 hover:bg-crimson/10",
    amber: "bg-transparent text-amber border-amber/40 hover:bg-amber/10",
  };
  return (
    <button
      {...rest}
      disabled={disabled || loading}
      className={cx(
        "inline-flex items-center justify-center gap-2 rounded border px-3 py-2 text-xs font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-45",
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
    neutral: "border-line text-muted",
    emerald: "border-emerald/40 text-emerald bg-emerald/5",
    amber: "border-amber/40 text-amber bg-amber/5",
    crimson: "border-crimson/40 text-crimson bg-crimson/5",
    sky: "border-sky/40 text-sky bg-sky/5",
  };
  return (
    <span className={cx("num inline-flex items-center gap-1 rounded-sm border px-1.5 py-0.5 text-[10px] uppercase tracking-[0.12em]", tones[tone], className)}>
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
      <div className="flex items-center rounded border border-line bg-bg focus-within:border-linestrong">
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
    <div className="rounded border border-line bg-bg/60 px-3 py-2.5">
      <div className="text-[11px] uppercase tracking-[0.12em] text-faint">{label}</div>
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
    neutral: "border-line text-muted",
    emerald: "border-emerald/30 bg-emerald/5 text-emerald",
    amber: "border-amber/30 bg-amber/5 text-amber",
    crimson: "border-crimson/30 bg-crimson/5 text-crimson",
    sky: "border-sky/30 bg-sky/5 text-sky",
  };
  return <div className={cx("rounded border px-3 py-2 text-xs leading-relaxed", tones[tone])}>{children}</div>;
}

export type Step = { label: string; state: "idle" | "active" | "done" | "error" };

export function Stepper({ steps }: { steps: Step[] }) {
  return (
    <ol className="grid gap-2 sm:grid-cols-3">
      {steps.map((s, i) => (
        <li
          key={s.label}
          className={cx(
            "flex items-center gap-2 rounded border px-3 py-2 text-xs",
            s.state === "done" && "border-emerald/40 text-emerald",
            s.state === "active" && "border-amber/50 text-amber",
            s.state === "error" && "border-crimson/50 text-crimson",
            s.state === "idle" && "border-line text-faint",
          )}
        >
          <span className="num flex h-5 w-5 shrink-0 items-center justify-center rounded-sm border border-current text-[10px]">
            {s.state === "active" ? <Loader2 className="h-3 w-3 animate-spin" /> : s.state === "done" ? "✓" : i + 1}
          </span>
          <span>{s.label}</span>
        </li>
      ))}
    </ol>
  );
}

/** LTV gauge with markers at 75% max borrow and 80% liquidation. Scale 0–100%. */
export function LtvGauge({ ltv }: { ltv: number | null }) {
  const pct = ltv === null ? 0 : Math.max(0, Math.min(100, ltv));
  const tone = ltv === null ? "bg-faint" : ltv > 80 ? "bg-crimson" : ltv > 75 ? "bg-amber" : "bg-emerald";
  return (
    <div>
      <div className="relative h-2 w-full overflow-hidden rounded-sm bg-bg">
        <div className={cx("h-full transition-all", tone)} style={{ width: `${pct}%` }} />
      </div>
      <div className="relative mt-1 h-3">
        <span className="absolute top-0 h-3 w-px bg-amber" style={{ left: "75%" }} />
        <span className="absolute top-0 h-3 w-px bg-crimson" style={{ left: "80%" }} />
      </div>
      <div className="num mt-1 flex flex-wrap gap-x-4 gap-y-0.5 text-[10px]">
        <span className="text-faint">0%</span>
        <span className="text-amber"><span className="mr-1 inline-block h-2 w-px bg-amber align-middle" />75% max borrow</span>
        <span className="text-crimson"><span className="mr-1 inline-block h-2 w-px bg-crimson align-middle" />80% liquidation</span>
        <span className="ml-auto text-faint">100%</span>
      </div>
    </div>
  );
}
