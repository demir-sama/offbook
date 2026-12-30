"use client";

import { useEffect, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { CheckCircle2, ExternalLink, Loader2, X, XCircle } from "lucide-react";
import { useTxLog } from "@/lib/tx-log";
import { useLanguage } from "./LanguageProvider";
import { translateTxLabel } from "@/lib/app-i18n";
import { txUrl } from "@/lib/deployments";
import { APPLE_SPRING, usePrefersReducedMotion } from "@/lib/motion";

export function TxToastHost() {
  const { entries } = useTxLog();
  const { t, lang } = useLanguage();
  const reduce = usePrefersReducedMotion();
  const [dismissed, setDismissed] = useState<Record<string, boolean>>({});

  // Auto-dismiss confirmed toasts after 7 seconds
  const visible = entries.filter((e) => !dismissed[e.hash]).slice(0, 3);
  const confirmedKey = visible
    .filter((e) => e.status === "confirmed")
    .map((e) => e.hash)
    .join(",");

  useEffect(() => {
    if (!confirmedKey) return;
    const hashes = confirmedKey.split(",");
    const timers = hashes.map((hash) =>
      window.setTimeout(() => {
        setDismissed((prev) => ({ ...prev, [hash]: true }));
      }, 7000),
    );
    return () => {
      for (const id of timers) window.clearTimeout(id);
    };
  }, [confirmedKey]);

  if (visible.length === 0) return null;

  return (
    <div
      aria-live="polite"
      className="pointer-events-none fixed right-3 bottom-3 z-40 flex w-[calc(100%-1.5rem)] max-w-sm flex-col gap-2 sm:right-5 sm:bottom-5"
    >
      <AnimatePresence initial={false}>
        {visible.map((entry) => {
          const statusLabel =
            entry.status === "confirmed"
              ? t.txToast.confirmed
              : entry.status === "reverted"
                ? t.txToast.reverted
                : t.txToast.pending;
          return (
            <motion.div
              key={entry.hash}
              initial={reduce ? { opacity: 0 } : { opacity: 0, y: 18, scale: 0.96 }}
              animate={reduce ? { opacity: 1 } : { opacity: 1, y: 0, scale: 1 }}
              exit={reduce ? { opacity: 0 } : { opacity: 0, y: 10, scale: 0.97 }}
              transition={reduce ? { duration: 0.14 } : APPLE_SPRING}
              style={{ backgroundColor: "var(--bg)", borderColor: "var(--line-strong)" }}
              className="pointer-events-auto flex items-start gap-3 rounded-2xl border p-3.5 shadow-[0_20px_56px_-14px_rgba(0,0,0,0.7)]"
            >
              <div className="mt-0.5 shrink-0">
                {entry.status === "confirmed" ? (
                  <CheckCircle2 className="h-4 w-4 text-emerald" />
                ) : entry.status === "reverted" ? (
                  <XCircle className="h-4 w-4 text-crimson" />
                ) : (
                  <Loader2 className="h-4 w-4 animate-spin text-amber" />
                )}
              </div>
              <div className="min-w-0 flex-1 space-y-1">
                <div className="text-xs font-semibold text-fg">{statusLabel}</div>
                <div className="truncate text-xs text-muted">{translateTxLabel(entry.label, lang)}</div>
                <a
                  href={txUrl(entry.hash)}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 text-[11px] font-medium text-sky hover:underline"
                >
                  {t.txToast.viewTx} <ExternalLink className="h-3 w-3" />
                </a>
              </div>
              <button
                type="button"
                aria-label={t.txToast.dismiss}
                onClick={() => setDismissed((prev) => ({ ...prev, [entry.hash]: true }))}
                className="inline-flex h-6 w-6 shrink-0 cursor-pointer items-center justify-center rounded-full text-faint hover:bg-panel hover:text-fg"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </motion.div>
          );
        })}
      </AnimatePresence>
    </div>
  );
}
