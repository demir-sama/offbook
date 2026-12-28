"use client";

import { useSyncExternalStore } from "react";

/**
 * Apple-style physical motion tokens.
 * Default: smooth, zero-bounce spring (stiffness 300, damping 35).
 * Slight bounce ONLY after drags and flicks (APPLE_DRAG_SPRING).
 */
export const APPLE_SPRING = {
  type: "spring" as const,
  stiffness: 300,
  damping: 35,
  mass: 1,
};

/** Crisp 100-150ms press/release spring for buttons and toggles. */
export const APPLE_TAP_SPRING = {
  type: "spring" as const,
  stiffness: 450,
  damping: 32,
  mass: 0.7,
};

/** Slight physical bounce ONLY after drags and flicks (bottom sheets). */
export const APPLE_DRAG_SPRING = {
  type: "spring" as const,
  stiffness: 320,
  damping: 24,
  mass: 0.9,
};

/** Calm 500-600ms feel for large transitions and gauges. */
export const APPLE_LARGE_SPRING = {
  type: "spring" as const,
  stiffness: 220,
  damping: 32,
  mass: 1.1,
};

/** CSS / tween fallback curve matching iOS / macOS fluid deceleration. */
export const APPLE_EASE = [0.32, 0.72, 0, 1] as const;

/** Standard 50ms stagger step for entrance reveals. */
export const APPLE_STAGGER = 0.05;

function subscribeReducedMotion(cb: () => void) {
  if (typeof window === "undefined") return () => {};
  const mql = window.matchMedia("(prefers-reduced-motion: reduce)");
  mql.addEventListener("change", cb);
  return () => mql.removeEventListener("change", cb);
}

function getReducedMotionSnapshot() {
  if (typeof window === "undefined") return false;
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

/**
 * SSR-safe reduced-motion hook.
 * Always returns false during SSR and initial hydration (matching server HTML 100%),
 * then synchronously reflects prefers-reduced-motion on the client without triggering React #418.
 */
export function usePrefersReducedMotion(): boolean {
  return useSyncExternalStore(subscribeReducedMotion, getReducedMotionSnapshot, () => false);
}
