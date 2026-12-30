"use client";

import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from "react";
import type { Hex } from "viem";

export type TxLogEntry = {
  hash: Hex;
  label: string;
  status: "pending" | "confirmed" | "reverted";
  at: number;
  from?: string;
};

type Ctx = {
  entries: TxLogEntry[];
  add: (e: Omit<TxLogEntry, "at" | "status"> & { status?: TxLogEntry["status"] }) => void;
  update: (hash: Hex, status: TxLogEntry["status"]) => void;
  clear: () => void;
};

const TxLogContext = createContext<Ctx | null>(null);

/** In-memory feed of transactions sent from this browser session (never persisted). */
export function TxLogProvider({ children }: { children: ReactNode }) {
  const [entries, setEntries] = useState<TxLogEntry[]>([]);
  const add = useCallback<Ctx["add"]>((e) => {
    setEntries((prev) => [{ ...e, status: e.status ?? "pending", at: Date.now() }, ...prev.filter((p) => p.hash !== e.hash)].slice(0, 25));
  }, []);
  const update = useCallback<Ctx["update"]>((hash, status) => {
    setEntries((prev) => prev.map((p) => (p.hash === hash ? { ...p, status } : p)));
  }, []);
  const clear = useCallback(() => {
    setEntries([]);
  }, []);
  const value = useMemo(() => ({ entries, add, update, clear }), [entries, add, update, clear]);
  return <TxLogContext.Provider value={value}>{children}</TxLogContext.Provider>;
}

export function useTxLog() {
  const ctx = useContext(TxLogContext);
  if (!ctx) throw new Error("useTxLog must be used within TxLogProvider");
  return ctx;
}
