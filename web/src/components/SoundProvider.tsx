"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useSyncExternalStore,
  type ReactNode,
} from "react";
import {
  playClick as rawClick,
  playDrawer as rawDrawer,
  playThreshold as rawThreshold,
  playToggle as rawToggle,
  playTxError as rawTxError,
  playTxSuccess as rawTxSuccess,
  installAudioUnlock,
} from "@/lib/sound";

const STORAGE_KEY = "offbook-sound";
const listeners = new Set<() => void>();

function subscribeSound(cb: () => void) {
  listeners.add(cb);
  const onStorage = (e: StorageEvent) => {
    if (e.key === STORAGE_KEY) cb();
  };
  if (typeof window !== "undefined") {
    window.addEventListener("storage", onStorage);
  }
  return () => {
    listeners.delete(cb);
    if (typeof window !== "undefined") {
      window.removeEventListener("storage", onStorage);
    }
  };
}

function getSoundSnapshot(): boolean {
  if (typeof window === "undefined") return true;
  try {
    return localStorage.getItem(STORAGE_KEY) !== "off";
  } catch {
    return true;
  }
}

function emitSoundChange() {
  for (const fn of listeners) fn();
}

interface SoundCtx {
  enabled: boolean;
  setEnabled: (next: boolean) => void;
  toggle: () => void;
  playClick: () => void;
  playToggle: (rising?: boolean) => void;
  playDrawer: (open: boolean) => void;
  playThreshold: () => void;
  playTxSuccess: () => void;
  playTxError: () => void;
}

const Ctx = createContext<SoundCtx>({
  enabled: true,
  setEnabled: () => {},
  toggle: () => {},
  playClick: () => {},
  playToggle: () => {},
  playDrawer: () => {},
  playThreshold: () => {},
  playTxSuccess: () => {},
  playTxError: () => {},
});

const INTERACTIVE_SELECTOR = 'button, a, [role="switch"], [role="tab"], [data-sound]';

export function SoundProvider({ children }: { children: ReactNode }) {
  const enabled = useSyncExternalStore(subscribeSound, getSoundSnapshot, () => true);

  const setEnabled = useCallback((next: boolean) => {
    try {
      localStorage.setItem(STORAGE_KEY, next ? "on" : "off");
    } catch {
      // Ignore storage errors
    }
    emitSoundChange();
    if (next) rawToggle(true);
  }, []);

  const toggle = useCallback(() => {
    const next = !getSoundSnapshot();
    setEnabled(next);
  }, [setEnabled]);

  const playClick = useCallback(() => {
    if (getSoundSnapshot()) rawClick();
  }, []);

  const playToggle = useCallback((rising = true) => {
    if (getSoundSnapshot()) rawToggle(rising);
  }, []);

  const playDrawer = useCallback((open: boolean) => {
    if (getSoundSnapshot()) rawDrawer(open);
  }, []);

  const playThreshold = useCallback(() => {
    if (getSoundSnapshot()) rawThreshold();
  }, []);

  const playTxSuccess = useCallback(() => {
    rawTxSuccess();
  }, []);

  const playTxError = useCallback(() => {
    rawTxError();
  }, []);

  // Mobile Safari/Chrome: unlock + wake the AudioContext synchronously on the first user gesture.
  useEffect(() => installAudioUnlock(), []);

  // Global click feedback across every interactive element on the site.
  useEffect(() => {
    const onPointerDown = (e: PointerEvent) => {
      if (!getSoundSnapshot()) return;
      if (e.button !== 0 && e.pointerType === "mouse") return;
      const target = e.target as Element | null;
      if (!target || typeof target.closest !== "function") return;
      const el = target.closest(INTERACTIVE_SELECTOR) as HTMLElement | null;
      if (!el) return;
      if (el.getAttribute("aria-disabled") === "true" || (el as HTMLButtonElement).disabled) return;
      const mode = el.getAttribute("data-sound");
      if (mode === "none" || mode === "custom") return;

      const role = el.getAttribute("role");
      if (mode === "toggle" || role === "switch" || role === "tab") {
        rawToggle(true);
      } else {
        rawClick();
      }
    };

    const onKeyClick = (e: MouseEvent) => {
      if (e.detail !== 0 || !getSoundSnapshot()) return;
      const target = e.target as Element | null;
      if (!target || typeof target.closest !== "function") return;
      const el = target.closest(INTERACTIVE_SELECTOR) as HTMLElement | null;
      if (!el) return;
      if (el.getAttribute("aria-disabled") === "true" || (el as HTMLButtonElement).disabled) return;
      const mode = el.getAttribute("data-sound");
      if (mode === "none" || mode === "custom") return;
      const role = el.getAttribute("role");
      if (mode === "toggle" || role === "switch" || role === "tab") {
        rawToggle(true);
      } else {
        rawClick();
      }
    };

    document.addEventListener("pointerdown", onPointerDown, { capture: true, passive: true });
    document.addEventListener("click", onKeyClick, { capture: true, passive: true });
    return () => {
      document.removeEventListener("pointerdown", onPointerDown, { capture: true });
      document.removeEventListener("click", onKeyClick, { capture: true });
    };
  }, []);

  const value = useMemo<SoundCtx>(
    () => ({ enabled, setEnabled, toggle, playClick, playToggle, playDrawer, playThreshold, playTxSuccess, playTxError }),
    [enabled, setEnabled, toggle, playClick, playToggle, playDrawer, playThreshold, playTxSuccess, playTxError],
  );

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useSound() {
  return useContext(Ctx);
}
