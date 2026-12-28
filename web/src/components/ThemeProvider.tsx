"use client";

import { createContext, useContext, useSyncExternalStore, type MouseEvent as ReactMouseEvent, type ReactNode } from "react";
import { flushSync } from "react-dom";

export type Theme = "dark" | "light";

type ThemeCtx = {
  theme: Theme;
  setTheme: (t: Theme) => void;
  toggle: (event?: ReactMouseEvent | MouseEvent | KeyboardEvent) => void;
};

const Ctx = createContext<ThemeCtx>({ theme: "dark", setTheme: () => {}, toggle: () => {} });

const listeners = new Set<() => void>();

function notify() {
  for (const l of listeners) l();
}

function subscribe(callback: () => void) {
  listeners.add(callback);
  const onStorage = (e: StorageEvent) => {
    if (e.key === "offbook-theme" && (e.newValue === "light" || e.newValue === "dark")) {
      document.documentElement.setAttribute("data-theme", e.newValue);
      notify();
    }
  };
  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(callback);
    window.removeEventListener("storage", onStorage);
  };
}

function getSnapshot(): Theme {
  if (typeof document === "undefined") return "dark";
  return document.documentElement.getAttribute("data-theme") === "light" ? "light" : "dark";
}

function getServerSnapshot(): Theme {
  return "dark";
}

function applyTheme(next: Theme) {
  if (typeof document !== "undefined") {
    document.documentElement.setAttribute("data-theme", next);
  }
  try {
    window.localStorage.setItem("offbook-theme", next);
  } catch {
    // ignore storage errors
  }
  notify();
}

type ViewTransitionLike = {
  ready: Promise<void>;
  finished: Promise<void>;
  skipTransition?: () => void;
};

type DocumentWithVT = Document & {
  startViewTransition?: (cb: () => void | Promise<void>) => ViewTransitionLike;
};

/** Resolve the reveal origin: pointer click center, or the triggering control's center for keyboard. */
function resolveOrigin(event?: ReactMouseEvent | MouseEvent | KeyboardEvent): { x: number; y: number } {
  const fallback = { x: window.innerWidth - 56, y: 36 };
  if (!event) return fallback;
  const isPointer = "clientX" in event && typeof event.clientX === "number" && (event.detail ?? 0) > 0;
  if (isPointer && (event.clientX !== 0 || event.clientY !== 0)) {
    return { x: event.clientX, y: event.clientY };
  }
  const target = event.currentTarget ?? event.target;
  if (target instanceof Element) {
    const r = target.getBoundingClientRect();
    if (r.width > 0 && r.height > 0) return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
  }
  return fallback;
}

let activeTransition: ViewTransitionLike | null = null;

function toggleWithReveal(event?: ReactMouseEvent | MouseEvent | KeyboardEvent) {
  const next: Theme = getSnapshot() === "dark" ? "light" : "dark";
  if (typeof document === "undefined") {
    applyTheme(next);
    return;
  }
  const doc = document as DocumentWithVT;
  const reduced = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;

  if (typeof doc.startViewTransition !== "function" || reduced) {
    applyTheme(next);
    return;
  }

  const { x, y } = resolveOrigin(event);
  const maxRadius = Math.hypot(Math.max(x, window.innerWidth - x), Math.max(y, window.innerHeight - y));
  const root = document.documentElement;

  try {
    activeTransition?.skipTransition?.();
  } catch {
    // ignore
  }

  root.classList.add("theme-vt");
  let vt: ViewTransitionLike;
  try {
    vt = doc.startViewTransition(() => {
      // flushSync so React commits the new switch state before the snapshot is taken.
      flushSync(() => applyTheme(next));
    });
  } catch {
    root.classList.remove("theme-vt");
    applyTheme(next);
    return;
  }
  activeTransition = vt;

  vt.ready
    .then(() => {
      root.animate(
        {
          clipPath: [`circle(0px at ${x}px ${y}px)`, `circle(${Math.ceil(maxRadius)}px at ${x}px ${y}px)`],
        },
        {
          duration: 420,
          easing: "cubic-bezier(0.22, 1, 0.36, 1)",
          pseudoElement: "::view-transition-new(root)",
        },
      );
    })
    .catch(() => {
      // transition skipped; nothing to animate
    });

  vt.finished
    .catch(() => {})
    .finally(() => {
      if (activeTransition === vt) {
        activeTransition = null;
        root.classList.remove("theme-vt");
      }
    });
}

export function ThemeProvider({ children }: { children: ReactNode }) {
  const theme = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);

  const setTheme = (t: Theme) => applyTheme(t);
  const toggle = (event?: ReactMouseEvent | MouseEvent | KeyboardEvent) => toggleWithReveal(event);

  return <Ctx.Provider value={{ theme, setTheme, toggle }}>{children}</Ctx.Provider>;
}

export function useTheme() {
  return useContext(Ctx);
}
