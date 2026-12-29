"use client";

import { motion } from "motion/react";
import { useId } from "react";
import { APPLE_EASE, APPLE_SPRING, APPLE_TAP_SPRING, usePrefersReducedMotion } from "@/lib/motion";
import { useTheme } from "./ThemeProvider";
import { useLanguage } from "./LanguageProvider";
import { APP_I18N } from "@/lib/app-i18n";
import { useSound } from "./SoundProvider";

const RAY_ANGLES = [0, 45, 90, 135, 180, 225, 270, 315];

/**
 * Morphing Sun <-> Crescent Moon icon inside the liquid-glass sliding thumb.
 */
function SunMoonMorph({ isLight, reduce }: { isLight: boolean; reduce: boolean }) {
  const rawId = useId();
  const maskId = "tsm-" + rawId.replace(/[^a-zA-Z0-9_-]/g, "");
  const t = reduce ? { duration: 0 } : { duration: 0.36, ease: APPLE_EASE };

  return (
    <motion.svg
      viewBox="0 0 24 24"
      width={18}
      height={18}
      aria-hidden="true"
      className="theme-switch-icon"
      initial={false}
      animate={{ rotate: isLight ? 0 : -28, color: isLight ? "#d98a06" : "#bff5df" }}
      transition={reduce ? { duration: 0 } : APPLE_SPRING}
      style={{ overflow: "visible" }}
    >
      <defs>
        <mask id={maskId} maskUnits="userSpaceOnUse" x="-4" y="-4" width="32" height="32">
          <rect x="-4" y="-4" width="32" height="32" fill="#fff" />
          <motion.circle
            r={5.1}
            fill="#000"
            initial={false}
            animate={{ cx: isLight ? 21.5 : 15.1, cy: isLight ? 2.2 : 8.7 }}
            transition={t}
          />
        </mask>
        <radialGradient id={maskId + "-g"} cx="38%" cy="32%" r="75%">
          <stop offset="0%" stopColor="#fff6d6" stopOpacity={isLight ? 0.95 : 0.55} />
          <stop offset="55%" stopColor="currentColor" stopOpacity={1} />
          <stop offset="100%" stopColor="currentColor" stopOpacity={0.82} />
        </radialGradient>
      </defs>

      <motion.g
        initial={false}
        animate={{ rotate: isLight ? 0 : 70, scale: isLight ? 1 : 0.35, opacity: isLight ? 1 : 0 }}
        transition={t}
        style={{ transformOrigin: "12px 12px", transformBox: "view-box" }}
      >
        {RAY_ANGLES.map((a) => (
          <line
            key={a}
            x1={12}
            y1={1.6}
            x2={12}
            y2={3.9}
            stroke="currentColor"
            strokeWidth={1.7}
            strokeLinecap="round"
            transform={`rotate(${a} 12 12)`}
          />
        ))}
      </motion.g>

      <motion.circle
        cx={12}
        cy={12}
        fill={`url(#${maskId}-g)`}
        mask={`url(#${maskId})`}
        initial={false}
        animate={{ r: isLight ? 4.7 : 6.1 }}
        transition={t}
      />
    </motion.svg>
  );
}

export function ThemeSwitch() {
  const { theme, toggle } = useTheme();
  const { lang } = useLanguage();
  const sound = useSound();
  const isLight = theme === "light";
  const reduce = usePrefersReducedMotion();

  return (
    <motion.button
      type="button"
      role="switch"
      aria-checked={isLight}
      aria-label={APP_I18N[lang].a11y.toggleTheme}
      title={isLight ? APP_I18N[lang].a11y.toDark : APP_I18N[lang].a11y.toLight}
      data-sound="custom"
      onClick={(e) => {
        sound.playToggle(!isLight);
        toggle(e);
      }}
      suppressHydrationWarning
      whileTap={reduce ? undefined : { scale: 0.97 }}
      transition={APPLE_TAP_SPRING}
      className="theme-switch"
      data-state={isLight ? "light" : "dark"}
    >
      {/* Track atmospheres, cross-faded */}
      <motion.span
        aria-hidden="true"
        className="theme-switch-sky theme-switch-night"
        initial={false}
        animate={{ opacity: isLight ? 0 : 1 }}
        transition={{ duration: reduce ? 0 : 0.32, ease: APPLE_EASE }}
      >
        <span className="theme-switch-moon-tint" />
        <span className="theme-switch-star theme-switch-star-1" />
        <span className="theme-switch-star theme-switch-star-2" />
        <span className="theme-switch-star theme-switch-star-3" />
      </motion.span>
      <motion.span
        aria-hidden="true"
        className="theme-switch-sky theme-switch-day"
        initial={false}
        animate={{ opacity: isLight ? 1 : 0 }}
        transition={{ duration: reduce ? 0 : 0.32, ease: APPLE_EASE }}
      >
        <span className="theme-switch-sun-sheen" />
        <span className="theme-switch-cloud theme-switch-cloud-1" />
        <span className="theme-switch-cloud theme-switch-cloud-2" />
      </motion.span>

      <span aria-hidden="true" className="theme-switch-rim" />

      {/* Sliding liquid-glass thumb */}
      <motion.span
        aria-hidden="true"
        className="theme-switch-thumb"
        initial={false}
        animate={{ x: isLight ? 32 : 0 }}
        transition={reduce ? { duration: 0 } : APPLE_SPRING}
      >
        <span className="theme-switch-thumb-dome" />
        <SunMoonMorph isLight={isLight} reduce={reduce} />
      </motion.span>
    </motion.button>
  );
}
