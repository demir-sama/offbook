"use client";

import { motion, useReducedMotion } from "motion/react";
import { useId } from "react";
import { useTheme } from "./ThemeProvider";

const SPRING = { type: "spring", stiffness: 460, damping: 30, mass: 0.8 } as const;
const EASE = [0.22, 1, 0.36, 1] as const;

const RAY_ANGLES = [0, 45, 90, 135, 180, 225, 270, 315];

/**
 * Custom morphing Sun <-> Crescent Moon.
 * The crescent is carved by sliding a circular mask cut-out across the disc,
 * while the eight rays scale and rotate away as the moon forms.
 */
function SunMoonMorph({ isLight, reduce }: { isLight: boolean; reduce: boolean }) {
  const rawId = useId();
  const maskId = "tsm-" + rawId.replace(/[^a-zA-Z0-9_-]/g, "");
  const t = reduce ? { duration: 0 } : { duration: 0.5, ease: EASE };

  return (
    <motion.svg
      viewBox="0 0 24 24"
      width={18}
      height={18}
      aria-hidden="true"
      className="theme-switch-icon"
      initial={false}
      animate={{ rotate: isLight ? 0 : -28, color: isLight ? "#d98a06" : "#bff5df" }}
      transition={reduce ? { duration: 0 } : SPRING}
      style={{ overflow: "visible" }}
    >
      <defs>
        <mask id={maskId} maskUnits="userSpaceOnUse" x="-4" y="-4" width="32" height="32">
          <rect x="-4" y="-4" width="32" height="32" fill="#fff" />
          {/* Cut-out circle: parked off-disc for the sun, slides in to carve the crescent. */}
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

      {/* Sun rays */}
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

      {/* Core disc: full sun in light mode, crescent in dark mode */}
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
  const isLight = theme === "light";
  const reduce = useReducedMotion() ?? false;

  return (
    <motion.button
      type="button"
      role="switch"
      aria-checked={isLight}
      aria-label="Toggle light and dark mode"
      title={isLight ? "Switch to dark mode" : "Switch to light mode"}
      onClick={(e) => toggle(e)}
      suppressHydrationWarning
      whileTap={reduce ? undefined : { scale: 0.94 }}
      whileHover={reduce ? undefined : { scale: 1.03 }}
      transition={SPRING}
      className="theme-switch"
      data-state={isLight ? "light" : "dark"}
    >
      {/* Track atmospheres, cross-faded */}
      <motion.span
        aria-hidden="true"
        className="theme-switch-sky theme-switch-night"
        initial={false}
        animate={{ opacity: isLight ? 0 : 1 }}
        transition={{ duration: reduce ? 0 : 0.38, ease: EASE }}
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
        transition={{ duration: reduce ? 0 : 0.38, ease: EASE }}
      >
        <span className="theme-switch-sun-sheen" />
        <span className="theme-switch-cloud theme-switch-cloud-1" />
        <span className="theme-switch-cloud theme-switch-cloud-2" />
      </motion.span>

      {/* Specular top rim */}
      <span aria-hidden="true" className="theme-switch-rim" />

      {/* Sliding liquid-glass thumb */}
      <motion.span
        aria-hidden="true"
        className="theme-switch-thumb"
        initial={false}
        animate={{ x: isLight ? 32 : 0 }}
        transition={reduce ? { duration: 0 } : SPRING}
      >
        <span className="theme-switch-thumb-dome" />
        <SunMoonMorph isLight={isLight} reduce={reduce} />
      </motion.span>
    </motion.button>
  );
}
