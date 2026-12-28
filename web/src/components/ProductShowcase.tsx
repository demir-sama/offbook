"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { AnimatePresence, motion } from "motion/react";
import { ArrowRight, BarChart3, Layers, Pause, Play, ShieldAlert } from "lucide-react";
import { APPLE_EASE, APPLE_SPRING, APPLE_TAP_SPRING, usePrefersReducedMotion } from "@/lib/motion";
import { ContentBoard, ScrollScaleVisual } from "./KineticText";
import { useLanguage } from "./LanguageProvider";
import { useSound } from "./SoundProvider";
import { cx } from "./ui";

interface ChapterDef {
  id: "analytics" | "simulator" | "markets";
  num: string;
  src: string;
  poster: string;
  urlLabel: string;
  href: string;
  icon: typeof BarChart3;
}

const CHAPTERS: readonly ChapterDef[] = [
  {
    id: "analytics",
    num: "01",
    src: "/videos/analytics-demo.mp4",
    poster: "/videos/analytics-poster.jpg",
    urlLabel: "offbook-eight.vercel.app/analytics",
    href: "/analytics",
    icon: BarChart3,
  },
  {
    id: "simulator",
    num: "02",
    src: "/videos/simulator-demo.mp4",
    poster: "/videos/simulator-poster.jpg",
    urlLabel: "offbook-eight.vercel.app/#crash-simulator",
    href: "/#crash-simulator",
    icon: ShieldAlert,
  },
  {
    id: "markets",
    num: "03",
    src: "/videos/markets-demo.mp4",
    poster: "/videos/markets-poster.jpg",
    urlLabel: "offbook-eight.vercel.app/markets",
    href: "/markets",
    icon: Layers,
  },
] as const;

export function ProductShowcase() {
  const { t } = useLanguage();
  const sc = t.showcase;
  const reduce = usePrefersReducedMotion();
  const sound = useSound();

  const [activeIdx, setActiveIdx] = useState(0);
  const [userPaused, setUserPaused] = useState(false);
  const [inView, setInView] = useState(false);
  const [isPlaying, setIsPlaying] = useState(false);

  const stageRef = useRef<HTMLDivElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);

  const active = CHAPTERS[activeIdx] ?? CHAPTERS[0];
  const copy = sc.chapters[activeIdx] ?? sc.chapters[0];

  // Pause automatically when scrolled off-screen, resume when visible (60fps + mobile battery friendly).
  useEffect(() => {
    const node = stageRef.current;
    if (!node || typeof IntersectionObserver === "undefined") return;
    const obs = new IntersectionObserver(
      (entries) => {
        const entry = entries[0];
        setInView(Boolean(entry?.isIntersecting));
      },
      { threshold: 0.25 },
    );
    obs.observe(node);
    return () => obs.disconnect();
  }, []);

  // Sync playback state with visibility, reduced-motion preference, and manual play/pause.
  useEffect(() => {
    const vid = videoRef.current;
    if (!vid) return;
    const shouldPlay = inView && !userPaused && !reduce;
    if (shouldPlay) {
      const p = vid.play();
      if (p && typeof p.catch === "function") {
        p.catch(() => {});
      }
    } else {
      vid.pause();
    }
  }, [inView, userPaused, reduce, active.id]);

  function handleSelectChapter(idx: number) {
    if (idx === activeIdx) return;
    sound.playToggle(idx > activeIdx);
    setActiveIdx(idx);
    setUserPaused(false);
  }

  function handleTogglePlay() {
    const vid = videoRef.current;
    if (!vid) return;
    if (vid.paused) {
      sound.playToggle(true);
      setUserPaused(false);
      void vid.play().catch(() => {});
    } else {
      sound.playToggle(false);
      setUserPaused(true);
      vid.pause();
    }
  }

  return (
    <ContentBoard id="live-showcase" chapter={sc.chapter} label={sc.label}>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="max-w-3xl">
          <h2 className="display text-3xl font-semibold tracking-tight text-fg sm:text-4xl">
            {sc.title}
          </h2>
          <p className="mt-3 text-[16px] leading-[1.7] text-muted sm:text-[17px]">
            {sc.subtitle}
          </p>
        </div>
        <span className="num inline-flex items-center gap-2 rounded-full border border-emerald/35 bg-emerald/10 px-3.5 py-1.5 text-xs font-semibold uppercase tracking-[0.14em] text-emerald">
          <span className="h-2 w-2 rounded-full bg-emerald shadow-[0_0_8px_var(--emerald)]" />
          {sc.liveRecordingBadge}
        </span>
      </div>

      {/* Apple-style Liquid-Glass Cinema Frame */}
      <ScrollScaleVisual className="mt-7">
        <div
          ref={stageRef}
          className="glass relative overflow-hidden rounded-[26px] border border-linestrong shadow-[inset_0_1px_0_rgba(255,255,255,0.2),0_32px_90px_-34px_rgba(0,0,0,0.85)]"
        >
          {/* macOS-inspired translucent glass chrome bar */}
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line bg-panel/75 px-4 py-3 backdrop-blur-xl sm:px-5">
            <div className="flex min-w-0 items-center gap-3">
              <div className="hidden items-center gap-1.5 sm:flex" aria-hidden="true">
                <span className="h-2.5 w-2.5 rounded-full bg-crimson/70" />
                <span className="h-2.5 w-2.5 rounded-full bg-amber/75" />
                <span className="h-2.5 w-2.5 rounded-full bg-emerald/80" />
              </div>
              <div className="num flex min-w-0 items-center gap-2 rounded-full border border-line bg-bg/55 px-3 py-1 text-xs text-muted">
                <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-emerald shadow-[0_0_6px_var(--emerald)]" />
                <span className="truncate">{active.urlLabel}</span>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <span className="num hidden rounded-full border border-gold/30 bg-gold/10 px-2.5 py-1 text-[11px] font-semibold tracking-[0.12em] text-gold md:inline-flex">
                1280×720 · LIVE CAPTURE
              </span>
              <motion.button
                type="button"
                data-sound="custom"
                whileTap={{ scale: 0.96 }}
                transition={APPLE_TAP_SPRING}
                onClick={handleTogglePlay}
                aria-label={isPlaying ? sc.pauseLabel : sc.playLabel}
                className="glass-btn-secondary inline-flex min-h-[34px] cursor-pointer items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold text-fg transition-colors hover:border-linestrong"
              >
                {isPlaying ? <Pause className="h-3.5 w-3.5 text-gold" /> : <Play className="h-3.5 w-3.5 text-emerald" />}
                <span>{isPlaying ? sc.pauseLabel : sc.playLabel}</span>
              </motion.button>
            </div>
          </div>

          {/* 16:9 Video Stage with smooth chapter crossfade */}
          <div className="relative aspect-video w-full overflow-hidden bg-[#06090f]">
            <AnimatePresence mode="wait" initial={false}>
              <motion.div
                key={active.id}
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: reduce ? 0.15 : 0.28, ease: APPLE_EASE }}
                className="absolute inset-0"
              >
                <video
                  ref={videoRef}
                  src={active.src}
                  poster={active.poster}
                  muted
                  loop
                  playsInline
                  preload="metadata"
                  onPlay={() => setIsPlaying(true)}
                  onPause={() => setIsPlaying(false)}
                  className="h-full w-full object-cover"
                />
              </motion.div>
            </AnimatePresence>

            {/* Centered liquid-glass Play button overlay when paused or under prefers-reduced-motion */}
            {!isPlaying && (
              <div className="pointer-events-none absolute inset-0 flex items-center justify-center bg-black/20">
                <motion.button
                  type="button"
                  data-sound="custom"
                  whileTap={{ scale: 0.95 }}
                  transition={APPLE_TAP_SPRING}
                  onClick={handleTogglePlay}
                  aria-label={sc.playLabel}
                  className="pointer-events-auto inline-flex h-16 w-16 cursor-pointer items-center justify-center rounded-full border border-white/30 bg-black/55 text-white shadow-[0_16px_40px_-10px_rgba(0,0,0,0.85)] backdrop-blur-xl transition-colors hover:bg-black/70"
                >
                  <Play className="ml-0.5 h-7 w-7 fill-current text-emerald" />
                </motion.button>
              </div>
            )}
          </div>

          {/* Active Chapter Caption + Direct Deep-Link CTA */}
          <div className="flex flex-wrap items-center justify-between gap-4 border-t border-line bg-panel/75 px-4 py-4 backdrop-blur-xl sm:px-6">
            <div className="min-w-0 flex-1">
              <div className="num text-xs font-semibold uppercase tracking-[0.14em] text-gold">
                {active.num} · {copy.title}
              </div>
              <p className="mt-1 text-sm leading-relaxed text-muted sm:text-[15px]">
                {copy.caption}
              </p>
            </div>
            <motion.span whileTap={{ scale: 0.97 }} transition={APPLE_TAP_SPRING}>
              <Link
                href={active.href}
                className="group inline-flex min-h-[42px] shrink-0 items-center gap-2 rounded-full border border-emerald/45 bg-emerald/15 px-4 py-2 text-sm font-semibold text-emerald transition-colors hover:bg-emerald/25"
              >
                {copy.cta}
                <ArrowRight className="h-4 w-4 transition-transform duration-300 ease-[var(--apple-ease)] group-hover:translate-x-0.5" />
              </Link>
            </motion.span>
          </div>
        </div>
      </ScrollScaleVisual>

      {/* 3 Interactive Chapter Switcher Cards with sliding Apple-spring indicator */}
      <div
        role="tablist"
        aria-label={sc.label}
        className="mt-5 grid grid-cols-1 gap-3 md:grid-cols-3"
      >
        {CHAPTERS.map((chap, idx) => {
          const Icon = chap.icon;
          const isActive = idx === activeIdx;
          const itemCopy = sc.chapters[idx] ?? sc.chapters[0];
          return (
            <motion.button
              key={chap.id}
              type="button"
              role="tab"
              data-sound="custom"
              aria-selected={isActive}
              whileTap={{ scale: 0.98 }}
              transition={APPLE_TAP_SPRING}
              onClick={() => handleSelectChapter(idx)}
              className={cx(
                "relative flex cursor-pointer flex-col items-start rounded-2xl border p-4 text-left transition-colors",
                isActive
                  ? "border-gold/40 text-fg"
                  : "border-line bg-panel/55 text-muted hover:border-linestrong hover:text-fg",
              )}
            >
              {isActive && (
                <motion.span
                  layoutId="showcase-chapter-pill"
                  transition={APPLE_SPRING}
                  className="glass-pill-active pointer-events-none absolute inset-0 rounded-2xl border border-gold/35"
                />
              )}
              <div className="relative z-10 flex w-full items-center justify-between gap-2">
                <span className="num text-xs font-semibold tracking-[0.14em] text-gold">
                  {chap.num}
                </span>
                <Icon className={cx("h-4 w-4", isActive ? "text-emerald" : "text-faint")} />
              </div>
              <div className="relative z-10 mt-2 text-[15px] font-semibold text-fg">
                {itemCopy.title}
              </div>
              <div className="relative z-10 mt-1 text-xs leading-relaxed text-muted">
                {itemCopy.shortDesc}
              </div>
            </motion.button>
          );
        })}
      </div>
    </ContentBoard>
  );
}
