"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { AnimatePresence, motion, useScroll, useTransform } from "motion/react";
import { APPLE_EASE, APPLE_SPRING, APPLE_STAGGER, usePrefersReducedMotion } from "@/lib/motion";
import { cx } from "./ui";

/**
 * Staggered word-by-word reveal: fades in, rises 16px, and sharpens from 8px blur,
 * staggered 50ms apart with Apple spring physics.
 * SSR-safe: identical DOM tree under prefers-reduced-motion (simple fade only, zero #418).
 */
export function RevealHeadline({
  words,
  className,
}: {
  words: string[];
  className?: string;
}) {
  const reduce = usePrefersReducedMotion();

  return (
    <span className={cx("inline", className)}>
      {words.map((word, idx) => (
        <motion.span
          key={`${word}-${idx}`}
          initial={reduce ? { opacity: 0 } : { opacity: 0, y: 16, filter: "blur(8px)" }}
          animate={reduce ? { opacity: 1 } : { opacity: 1, y: 0, filter: "blur(0px)" }}
          transition={
            reduce
              ? { duration: 0.2, ease: APPLE_EASE }
              : { ...APPLE_SPRING, delay: idx * APPLE_STAGGER }
          }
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
 * SSR-safe: renders the same wrapper structure whether reduced motion is on or off.
 */
export function RotatingAccentPhrase({
  phrases,
  intervalMs = 3400,
}: {
  phrases: readonly string[];
  intervalMs?: number;
}) {
  const reduce = usePrefersReducedMotion();
  const [index, setIndex] = useState(0);

  useEffect(() => {
    if (reduce || phrases.length <= 1) return;
    const id = window.setInterval(() => {
      setIndex((prev) => (prev + 1) % phrases.length);
    }, intervalMs);
    return () => window.clearInterval(id);
  }, [phrases.length, intervalMs, reduce]);

  const current = phrases[index] ?? phrases[0];

  return (
    <span className="relative inline-flex min-h-[1.18em] items-baseline align-baseline">
      <AnimatePresence mode="wait" initial={false}>
        <motion.span
          key={current}
          initial={reduce ? { opacity: 0 } : { opacity: 0, y: 16, filter: "blur(8px)" }}
          animate={reduce ? { opacity: 1 } : { opacity: 1, y: 0, filter: "blur(0px)" }}
          exit={reduce ? { opacity: 0 } : { opacity: 0, y: -12, filter: "blur(6px)" }}
          transition={reduce ? { duration: 0.18, ease: APPLE_EASE } : APPLE_SPRING}
          className="inline-block bg-gradient-to-r from-gold via-amber to-emerald bg-clip-text text-transparent"
        >
          {current}
        </motion.span>
      </AnimatePresence>
    </span>
  );
}

/**
 * Staggered 50ms entrance item: fades in, rises 16px, and sharpens from 8px blur.
 */
export function StaggerItem({
  index = 0,
  className,
  children,
}: {
  index?: number;
  className?: string;
  children: ReactNode;
}) {
  const reduce = usePrefersReducedMotion();

  return (
    <motion.div
      initial={reduce ? { opacity: 0 } : { opacity: 0, y: 16, filter: "blur(8px)" }}
      whileInView={reduce ? { opacity: 1 } : { opacity: 1, y: 0, filter: "blur(0px)" }}
      viewport={{ once: true, margin: "-40px" }}
      transition={
        reduce
          ? { duration: 0.2, ease: APPLE_EASE }
          : { ...APPLE_SPRING, delay: index * APPLE_STAGGER }
      }
      className={className}
    >
      {children}
    </motion.div>
  );
}

/**
 * Large showcase visual that scales (0.95 -> 1) and fades (0.75 -> 1) directly in step with scroll position.
 * Respects prefers-reduced-motion by staying cleanly at scale 1, opacity 1.
 */
export function ScrollScaleVisual({
  className,
  children,
}: {
  className?: string;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const reduce = usePrefersReducedMotion();
  const { scrollYProgress } = useScroll({
    target: ref,
    offset: ["start end", "center center"],
  });

  const scale = useTransform(scrollYProgress, [0, 1], [0.95, 1]);
  const opacity = useTransform(scrollYProgress, [0, 1], [0.75, 1]);

  return (
    <div ref={ref} className={className}>
      <motion.div style={reduce ? undefined : { scale, opacity }}>
        {children}
      </motion.div>
    </div>
  );
}

/**
 * Layered editorial content board with Apple-style 16px rise + 8px blur entrance.
 * SSR-safe: identical DOM structure under prefers-reduced-motion.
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
  const reduce = usePrefersReducedMotion();

  return (
    <motion.div
      initial={reduce ? { opacity: 0 } : { opacity: 0, y: 16, filter: "blur(8px)" }}
      whileInView={reduce ? { opacity: 1 } : { opacity: 1, y: 0, filter: "blur(0px)" }}
      viewport={{ once: true, margin: "-50px" }}
      transition={reduce ? { duration: 0.2, ease: APPLE_EASE } : APPLE_SPRING}
    >
      <section
        id={id}
        className={cx(
          "glass relative scroll-mt-24 overflow-hidden rounded-[26px] p-5 sm:rounded-[28px] sm:p-8 lg:p-10",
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
              <span className="num text-xs font-medium uppercase tracking-[0.16em] text-muted sm:text-sm">
                {label}
              </span>
            )}
          </div>
        )}
        {children}
      </section>
    </motion.div>
  );
}
