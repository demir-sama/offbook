"use client";

import { useEffect, useState } from "react";
import { AnimatePresence, motion, useDragControls, type PanInfo } from "motion/react";
import { X } from "lucide-react";
import { APPLE_DRAG_SPRING, APPLE_SPRING, APPLE_TAP_SPRING, usePrefersReducedMotion } from "@/lib/motion";
import { useLanguage } from "./LanguageProvider";
import { useSound } from "./SoundProvider";
import { SkillAgentPanel } from "./SkillAgentPanel";

export const OPEN_SKILL_AGENT_EVENT = "openSkillAgent";
export const CLOSE_SKILL_AGENT_EVENT = "closeSkillAgent";

/** Open the global Skill Agent drawer from anywhere (e.g. CornerSidebar). */
export function openSkillAgent() {
  if (typeof window !== "undefined") window.dispatchEvent(new CustomEvent(OPEN_SKILL_AGENT_EVENT));
}

function useIsMobile() {
  const [mobile, setMobile] = useState(false);
  useEffect(() => {
    const mql = window.matchMedia("(max-width: 639px)");
    const update = () => setMobile(mql.matches);
    update();
    mql.addEventListener("change", update);
    return () => mql.removeEventListener("change", update);
  }, []);
  return mobile;
}

/**
 * Global quick-ask Skill Agent.
 * Desktop: liquid-glass panel that springs up from the bottom-right corner.
 * Mobile: draggable bottom sheet with rubber-banding and backdrop dismiss.
 */
export function SkillAgentDrawer() {
  const { t } = useLanguage();
  const sound = useSound();
  const reduce = usePrefersReducedMotion();
  const mobile = useIsMobile();
  const [open, setOpen] = useState(false);
  const dragControls = useDragControls();

  useEffect(() => {
    const onOpen = () => {
      sound.playDrawer(true);
      setOpen(true);
    };
    const onClose = () => setOpen(false);
    window.addEventListener(OPEN_SKILL_AGENT_EVENT, onOpen);
    window.addEventListener(CLOSE_SKILL_AGENT_EVENT, onClose);
    return () => {
      window.removeEventListener(OPEN_SKILL_AGENT_EVENT, onOpen);
      window.removeEventListener(CLOSE_SKILL_AGENT_EVENT, onClose);
    };
  }, [sound]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") close();
    };
    window.addEventListener("keydown", onKey);
    const prev = document.body.style.overflow;
    if (mobile) document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = prev;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, mobile]);

  function close() {
    sound.playDrawer(false);
    setOpen(false);
  }

  function onDragEnd(_: unknown, info: PanInfo) {
    if (info.offset.y > 110 || info.velocity.y > 500) close();
  }

  const desktopInitial = reduce ? { opacity: 0 } : { opacity: 0, scale: 0.92, y: 28, x: 12 };
  const desktopAnimate = reduce ? { opacity: 1 } : { opacity: 1, scale: 1, y: 0, x: 0 };
  const mobileInitial = reduce ? { opacity: 0 } : { y: "100%" };
  const mobileAnimate = reduce ? { opacity: 1 } : { y: 0 };

  return (
    <AnimatePresence>
      {open && (
        <div className="fixed inset-0 z-[60]" role="dialog" aria-modal={mobile ? "true" : "false"} aria-label={t.assistant.drawerTitle}>
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.22 }}
            onClick={close}
            className={mobile ? "absolute inset-0 bg-black/50 backdrop-blur-[4px]" : "absolute inset-0 bg-transparent"}
          />

          <motion.div
            initial={mobile ? mobileInitial : desktopInitial}
            animate={mobile ? mobileAnimate : desktopAnimate}
            exit={mobile ? mobileInitial : desktopInitial}
            transition={APPLE_SPRING}
            drag={mobile && !reduce ? "y" : false}
            dragListener={false}
            dragControls={dragControls}
            dragConstraints={{ top: 0, bottom: 0 }}
            dragElastic={{ top: 0.04, bottom: 0.55 }}
            dragTransition={{ bounceStiffness: APPLE_DRAG_SPRING.stiffness, bounceDamping: APPLE_DRAG_SPRING.damping }}
            onDragEnd={onDragEnd}
            style={
              mobile
                ? { position: "fixed", left: 0, right: 0, bottom: 0, backgroundColor: "var(--bg)" }
                : { transformOrigin: "bottom right", position: "fixed", right: 20, bottom: 20, left: "auto", top: "auto", backgroundColor: "var(--bg)" }
            }
            className={
              mobile
                ? "glass fixed inset-x-0 bottom-0 flex h-[88dvh] flex-col overflow-hidden rounded-t-[28px] border border-linestrong shadow-[0_-24px_80px_-20px_rgba(0,0,0,0.7)]"
                : "glass fixed bottom-5 right-5 flex h-[min(720px,calc(100dvh-40px))] w-[440px] max-w-[calc(100vw-40px)] flex-col overflow-hidden rounded-[26px] border border-linestrong shadow-[0_32px_90px_-24px_rgba(0,0,0,0.75)]"
            }
          >
            {/* Drawer chrome: drag handle on mobile + close */}
            <div
              className="relative flex items-center justify-between border-b border-line px-4 pb-2 pt-3 sm:py-2.5"
              style={mobile ? { touchAction: "none", cursor: "grab" } : undefined}
              onPointerDown={(e) => {
                if (mobile && !reduce) dragControls.start(e);
              }}
            >
              {mobile && <span className="absolute left-1/2 top-1.5 h-1.5 w-10 -translate-x-1/2 rounded-full bg-fg/20" aria-hidden="true" />}
              <span className="text-xs font-semibold text-muted">{t.assistant.drawerTitle}</span>
              <motion.button
                type="button"
                data-sound="custom"
                whileTap={{ scale: 0.94 }}
                transition={APPLE_TAP_SPRING}
                onClick={close}
                onPointerDown={(e) => e.stopPropagation()}
                aria-label={t.assistant.close}
                className="inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-full border border-line bg-panel text-muted transition-colors hover:text-fg"
              >
                <X className="h-4 w-4" />
              </motion.button>
            </div>
            <div className="min-h-0 flex-1">
              <SkillAgentPanel variant="drawer" autoFocus={!mobile} />
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
