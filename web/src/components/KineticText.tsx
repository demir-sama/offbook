"use client";

import { useEffect, useState, type ReactNode } from "react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { cx } from "./ui";

/**
 * Staggered word-by-word blur-to-sharp display headline reveal.
 * SSR-safe: renders full words cleanly on initial paint and animates smoothly on mount.
 */
export function RevealHeadline({
  words,
  className,
}: {
  words: string[];
  className?: string;
}) {
  const reduce = useReducedMotion();

  if (reduce) {
    return <span className={className}>{words.join(" ")}</span>;
  }

  return (
    <span className={cx("inline", className)}>
      {words.map((word, idx) => (
        <motion.span
          key={`${word}-${idx}`}
          initial={{ opacity: 0.15, y: 12, filter: "blur(5px)" }}
          animate={{ opacity: 1, y: 0, filter: "blur(0px)" }}
          transition={{
            duration: 0.48,
            delay: idx * 0.055,
            ease: [0.22, 1, 0.36, 1],
          }}
          className="mr-[0.26em] inline-block"
        >
          {word}
        </motion.span>
      ))}
    </span>
  );
}

/**
 * Animated rotating highlight phrase for the main hero headline.
 * Cycles cleanly between everyday borrowing concerns so non-technical users instantly get the hook.
 */
export function RotatingAccentPhrase({
  phrases,
  intervalMs = 3200,
}: {
  phrases: readonly string[];
  intervalMs?: number;
}) {
  const reduce = useReducedMotion();
  const [index, setIndex] = useState(0);

  useEffect(() => {
    if (reduce || phrases.length <= 1) return;
    const id = window.setInterval(() => {
      setIndex((prev) => (prev + 1) % phrases.length);
    }, intervalMs);
    return () => window.clearInterval(id);
  }, [phrases.length, intervalMs, reduce]);

  const current = phrases[index] ?? phrases[0];

  if (reduce) {
    return (
      <span className="inline-block bg-gradient-to-r from-gold via-amber to-emerald bg-clip-text text-transparent">
        {current}
      </span>
    );
  }

  return (
    <span className="relative inline-flex min-h-[1.18em] items-baseline align-baseline">
      <AnimatePresence mode="wait" initial={false}>
        <motion.span
          key={current}
          initial={{ opacity: 0, y: 14, filter: "blur(6px)" }}
          animate={{ opacity: 1, y: 0, filter: "blur(0px)" }}
          exit={{ opacity: 0, y: -12, filter: "blur(5px)" }}
          transition={{ duration: 0.42, ease: [0.22, 1, 0.36, 1] }}
          className="inline-block bg-gradient-to-r from-gold via-amber to-emerald bg-clip-text text-transparent"
        >
          {current}
        </motion.span>
      </AnimatePresence>
    </span>
  );
}

/**
 * Layered editorial content board with scroll-triggered reveal and optional numbered chapter tag.
 */
export function ContentBoard({
  id,
  chapter,
  label,
  tone = "default",
  className,
  children,
}: {
  id?: string;
  chapter?: string;
  label?: string;
  tone?: "default" | "warm" | "smoked";
  className?: string;
  children: ReactNode;
}) {
  const reduce = useReducedMotion();

  const inner = (
    <section
      id={id}
      className={cx(
        "glass relative scroll-mt-24 overflow-hidden rounded-[28px] p-6 sm:p-8 lg:p-10",
        tone === "warm" && "glass-warm",
        tone === "smoked" && "glass-smoked",
        className,
      )}
    >
      {(chapter || label) && (
        <div className="mb-5 flex flex-wrap items-center gap-2.5">
          {chapter && (
            <span className="num inline-flex items-center rounded-full border border-gold/35 bg-gold/10 px-3 py-1 text-xs font-semibold tracking-[0.14em] text-gold">
              {chapter}
            </span>
          )}
          {label && (
            <span className="num text-xs sm:text-sm font-medium uppercase tracking-[0.16em] text-muted">
              {label}
            </span>
          )}
        </div>
      )}
      {children}
    </section>
  );

  if (reduce) return inner;

  return (
    <motion.div
      initial={{ opacity: 0, y: 22 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, margin: "-60px" }}
      transition={{ duration: 0.55, ease: [0.22, 1, 0.36, 1] }}
    >
      {inner}
    </motion.div>
  );
}
