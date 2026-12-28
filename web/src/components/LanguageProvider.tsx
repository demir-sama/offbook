"use client";

import { createContext, useCallback, useContext, useEffect, useSyncExternalStore, type ReactNode } from "react";
import { I18N, type I18nDict, type Lang } from "@/lib/i18n";

const STORAGE_KEY = "offbook-lang";

const listeners = new Set<() => void>();
let currentLang: Lang = "en";

function readStoredLang(): Lang {
  if (typeof window === "undefined") return "en";
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (raw === "zh" || raw === "en") return raw;
  } catch {
    // ignore storage errors
  }
  return "en";
}

function subscribe(cb: () => void) {
  listeners.add(cb);
  return () => {
    listeners.delete(cb);
  };
}

function getSnapshot(): Lang {
  return currentLang;
}

function getServerSnapshot(): Lang {
  return "en";
}

function setGlobalLang(next: Lang) {
  if (currentLang === next) return;
  currentLang = next;
  if (typeof window !== "undefined") {
    try {
      window.localStorage.setItem(STORAGE_KEY, next);
    } catch {
      // ignore
    }
    document.documentElement.lang = next === "zh" ? "zh-CN" : "en";
  }
  listeners.forEach((l) => l());
}

interface LanguageContextValue {
  lang: Lang;
  setLang: (next: Lang) => void;
  toggleLang: () => void;
  t: I18nDict;
}

const LanguageContext = createContext<LanguageContextValue>({
  lang: "en",
  setLang: () => {},
  toggleLang: () => {},
  t: I18N.en,
});

export function LanguageProvider({ children }: { children: ReactNode }) {
  const lang = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);

  useEffect(() => {
    const stored = readStoredLang();
    if (stored !== currentLang) {
      setGlobalLang(stored);
    } else {
      document.documentElement.lang = stored === "zh" ? "zh-CN" : "en";
    }
  }, []);

  const setLang = useCallback((next: Lang) => {
    setGlobalLang(next);
  }, []);

  const toggleLang = useCallback(() => {
    setGlobalLang(currentLang === "en" ? "zh" : "en");
  }, []);

  return (
    <LanguageContext.Provider value={{ lang, setLang, toggleLang, t: I18N[lang] }}>
      {children}
    </LanguageContext.Provider>
  );
}

export function useLanguage() {
  return useContext(LanguageContext);
}
