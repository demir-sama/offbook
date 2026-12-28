"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { AnimatePresence, motion } from "motion/react";
import { ArrowRight, BarChart3, Layers, Maximize2, Pause, Play, ShieldAlert, X } from "lucide-react";
import { APPLE_EASE, APPLE_SPRING, APPLE_TAP_SPRING, usePrefersReducedMotion } from "@/lib/motion";
import { ContentBoard } from "./KineticText";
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

const LOCAL = {
  en: { expand: "Expand", close: "Close", preview: "Live preview" },
  zh: { expand: "放大观看", close: "关闭", preview: "实机预览" },
} as const;

/**
 * Compact 2-column Product Showcase: copy + chapter pills on the left,
 * a small corner video preview on the right with an optional full-size lightbox.
 */
export function ProductShowcase() {
  const { lang, t } = useLanguage();
  const sc = t.showcase;
  const L = LOCAL[lang];
  const reduce = usePrefersReducedMotion();
  const sound = useSound();

  const [activeIdx, setActiveIdx] = useState(0);
  const [userPaused, setUserPaused] = useState(false);
  const [inView, setInView] = useState(false);
  const [isPlaying, setIsPlaying] = useState(false);
  const [expanded, setExpanded] = useState(false);

  const stageRef = useRef<HTMLDivElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const modalVideoRef = useRef<HTMLVideoElement>(null);

  const active = CHAPTERS[activeIdx] ?? CHAPTERS[0];
  const copy = sc.chapters[activeIdx] ?? sc.chapters[0];

  // Pause automatically when scrolled off-screen, resume when visible.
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

  // Sync preview playback with visibility, reduced-motion preference, manual pause, and lightbox state.
  useEffect(() => {
    const vid = videoRef.current;
    if (!vid) return;
    const shouldPlay = inView && !userPaused && !reduce && !expanded;
    if (shouldPlay) {
      const p = vid.play();
      if (p && typeof p.catch === "function") p.catch(() => {});
    } else {
      vid.pause();
    }
  }, [inView, userPaused, reduce, active.id, expanded]);

  // Lightbox: Esc to close, lock body scroll, autoplay the full-size clip.
  useEffect(() => {
    if (!expanded) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setExpanded(false);
    };
    window.addEventListener("keydown", onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const mv = modalVideoRef.current;
    if (mv) {
      const from = videoRef.current?.currentTime ?? 0;
      try {
        mv.currentTime = from;
      } catch {
        // ignore
      }
      void mv.play().catch(() => {});
    }
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = prev;
    };
  }, [expanded, active.id]);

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

  function openLightbox() {
    sound.playDrawer(true);
    setExpanded(true);
  }

  function closeLightbox() {
    sound.playDrawer(false);
    setExpanded(false);
  }

  return (
    <ContentBoard id="live-showcase" chapter={sc.chapter} label={sc.label}>
      <div className="grid grid-cols-1 items-stretch gap-5 sm:gap-6 lg:grid-cols-[minmax(0,1fr)_auto] lg:items-center lg:gap-8">
        {/* Left: title, description, chapter pills, CTA */}
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-3">
            <span className="num inline-flex items-center gap-2 rounded-full border border-emerald/35 bg-emerald/10 px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.14em] text-emerald">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald shadow-[0_0_8px_var(--emerald)]" />
              {sc.liveRecordingBadge}
            </span>
          </div>
          <h2 className="display mt-3 text-2xl font-semibold tracking-tight text-fg sm:text-3xl lg:text-4xl">
            {sc.title}
          </h2>
          <p className="mt-2.5 max-w-2xl text-[15px] leading-[1.65] text-muted sm:text-base">{sc.subtitle}</p>

          <div role="tablist" aria-label={sc.label} className="-mx-5 mt-5 flex snap-x gap-2 overflow-x-auto px-5 pb-1 [scrollbar-width:none] sm:mx-0 sm:flex-row sm:flex-wrap sm:overflow-visible sm:px-0 sm:pb-0 [&::-webkit-scrollbar]:hidden">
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
                  whileTap={{ scale: 0.97 }}
                  transition={APPLE_TAP_SPRING}
                  onClick={() => handleSelectChapter(idx)}
                  className={cx(
                    "relative inline-flex min-h-[42px] shrink-0 snap-start cursor-pointer items-center gap-2.5 whitespace-nowrap rounded-full border px-4 py-2 text-left text-sm font-medium transition-colors",
                    isActive
                      ? "border-gold/40 text-fg"
                      : "border-line bg-panel/55 text-muted hover:border-linestrong hover:text-fg",
                  )}
                >
                  {isActive && (
                    <motion.span
                      layoutId="showcase-chapter-pill"
                      transition={APPLE_SPRING}
                      className="glass-pill-active pointer-events-none absolute inset-0 rounded-full border border-gold/35"
                    />
                  )}
                  <span className="num relative z-10 text-[11px] font-semibold tracking-[0.12em] text-gold">{chap.num}</span>
                  <span className="relative z-10">{itemCopy.title}</span>
                  <Icon className={cx("relative z-10 h-3.5 w-3.5", isActive ? "text-emerald" : "text-faint")} />
                </motion.button>
              );
            })}
          </div>

          <div className="mt-5 flex flex-col items-start gap-2.5 sm:flex-row sm:flex-wrap sm:items-center sm:gap-3">
            <motion.span whileTap={{ scale: 0.97 }} transition={APPLE_TAP_SPRING} className="inline-flex shrink-0">
              <Link
                href={active.href}
                className="group inline-flex min-h-[42px] items-center gap-2 rounded-full border border-emerald/45 bg-emerald/15 px-4 py-2 text-sm font-semibold text-emerald transition-colors hover:bg-emerald/25"
              >
                {copy.cta}
                <ArrowRight className="h-4 w-4 transition-transform duration-300 ease-[var(--apple-ease)] group-hover:translate-x-0.5" />
              </Link>
            </motion.span>
            <p className="min-w-0 text-[13px] leading-relaxed text-muted sm:flex-1">{copy.caption}</p>
          </div>
        </div>

        {/* Right corner: compact video preview card */}
        <div
          ref={stageRef}
          className="glass relative w-full shrink-0 overflow-hidden rounded-[20px] border border-linestrong shadow-[inset_0_1px_0_rgba(255,255,255,0.2),0_24px_60px_-30px_rgba(0,0,0,0.85)] sm:max-w-[420px] sm:rounded-[22px] lg:w-[340px] lg:max-w-none xl:w-[380px]"
        >
          <div className="flex items-center justify-between gap-2 border-b border-line bg-panel/75 px-3 py-2 backdrop-blur-xl">
            <div className="num flex min-w-0 items-center gap-2 text-[11px] text-muted">
              <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-emerald shadow-[0_0_6px_var(--emerald)]" />
              <span className="truncate">{active.urlLabel}</span>
            </div>
            <span className="num shrink-0 text-[10px] font-semibold uppercase tracking-[0.12em] text-gold">
              {active.num} / 03
            </span>
          </div>

          <div className="relative aspect-[16/10] w-full overflow-hidden bg-[#06090f]">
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

            {!isPlaying && !expanded && (
              <div className="pointer-events-none absolute inset-0 flex items-center justify-center bg-black/20">
                <motion.button
                  type="button"
                  data-sound="custom"
                  whileTap={{ scale: 0.94 }}
                  transition={APPLE_TAP_SPRING}
                  onClick={handleTogglePlay}
                  aria-label={sc.playLabel}
                  className="pointer-events-auto inline-flex h-11 w-11 cursor-pointer items-center justify-center rounded-full border border-white/30 bg-black/55 text-white shadow-[0_12px_30px_-10px_rgba(0,0,0,0.85)] backdrop-blur-xl transition-colors hover:bg-black/70"
                >
                  <Play className="ml-0.5 h-5 w-5 fill-current text-emerald" />
                </motion.button>
              </div>
            )}

            {/* Tiny corner controls: play/pause + expand */}
            <div className="absolute bottom-2 right-2 flex items-center gap-1.5">
              {isPlaying && (
                <motion.button
                  type="button"
                  data-sound="custom"
                  whileTap={{ scale: 0.94 }}
                  transition={APPLE_TAP_SPRING}
                  onClick={handleTogglePlay}
                  aria-label={sc.pauseLabel}
                  className="inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-full border border-white/25 bg-black/55 text-white backdrop-blur-xl transition-colors hover:bg-black/75"
                >
                  <Pause className="h-3.5 w-3.5" />
                </motion.button>
              )}
              <motion.button
                type="button"
                data-sound="custom"
                whileTap={{ scale: 0.94 }}
                transition={APPLE_TAP_SPRING}
                onClick={openLightbox}
                aria-label={L.expand}
                title={L.expand}
                className="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-full border border-white/25 bg-black/55 px-2.5 text-[11px] font-semibold text-white backdrop-blur-xl transition-colors hover:bg-black/75"
              >
                <Maximize2 className="h-3.5 w-3.5" />
                <span>{L.expand}</span>
              </motion.button>
            </div>
          </div>
        </div>
      </div>

      {/* Full-size lightbox */}
      <AnimatePresence>
        {expanded && (
          <motion.div
            className="fixed inset-0 z-[70] flex items-center justify-center p-3 sm:p-8"
            role="dialog"
            aria-modal="true"
            aria-label={copy.title}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
          >
            <div className="absolute inset-0 bg-black/70 backdrop-blur-md" onClick={closeLightbox} />
            <motion.div
              initial={reduce ? { opacity: 0 } : { opacity: 0, scale: 0.94, y: 12 }}
              animate={reduce ? { opacity: 1 } : { opacity: 1, scale: 1, y: 0 }}
              exit={reduce ? { opacity: 0 } : { opacity: 0, scale: 0.96, y: 8 }}
              transition={APPLE_SPRING}
              className="glass relative z-10 w-full max-w-5xl overflow-hidden rounded-[24px] border border-linestrong shadow-[0_40px_120px_-30px_rgba(0,0,0,0.9)]"
            >
              <div className="flex items-center justify-between gap-3 border-b border-line bg-panel/75 px-4 py-3">
                <div className="num min-w-0 truncate text-xs text-muted">
                  <span className="text-gold">{active.num}</span> · {copy.title}
                </div>
                <motion.button
                  type="button"
                  data-sound="custom"
                  whileTap={{ scale: 0.94 }}
                  transition={APPLE_TAP_SPRING}
                  onClick={closeLightbox}
                  aria-label={L.close}
                  className="inline-flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-full border border-line bg-panel text-muted transition-colors hover:text-fg"
                >
                  <X className="h-4 w-4" />
                </motion.button>
              </div>
              <video
                ref={modalVideoRef}
                src={active.src}
                poster={active.poster}
                muted
                loop
                playsInline
                controls
                className="aspect-video w-full bg-[#06090f] object-contain"
              />
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </ContentBoard>
  );
}
