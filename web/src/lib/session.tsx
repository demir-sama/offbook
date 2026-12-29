"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { useConnection, usePublicClient, useWalletClient } from "wagmi";
import type { Address, Hex } from "viem";
import { addresses, BSC_TESTNET_CHAIN_ID } from "./deployments";
import { ZERO_HANDLE } from "./constants";
import { clearZamaSession, getZamaSdk, isZeroHandle, toBigint } from "./zama";
import { isUserRejection } from "./errors";
import { playTxError, playTxSuccess } from "./sound";

export type DecryptedPosition = {
  owner: Address;
  collateralHandle: Hex;
  debtHandle: Hex;
  collateral: bigint;
  debt: bigint;
  cwbnbBalance: bigint | null;
  cusdcBalance: bigint | null;
  at: number;
};

export type DecryptPhase = "idle" | "permit" | "relayer" | "done" | "rejected" | "error";

type Handles = {
  collateralHandle?: Hex;
  debtHandle?: Hex;
  cwbnbBalanceHandle?: Hex;
  cusdcBalanceHandle?: Hex;
};

type Ctx = {
  session: DecryptedPosition | null;
  phase: DecryptPhase;
  /** Raw decryption error; format with describeError / describeErrorLocalized at render time. */
  error: unknown;
  /** True when the user rejected the EIP-712 permit in the wallet. */
  errorRejected: boolean;
  decrypt: (handles: Handles) => Promise<DecryptedPosition | null>;
  clearSession: () => Promise<void>;
  /** Decrypt without touching UI phase; used for post-tx comparisons. Returns null if it fails. */
  readFresh: (handles: Handles) => Promise<DecryptedPosition | null>;
};

const SessionContext = createContext<Ctx | null>(null);

const isZero = (h?: Hex) => isZeroHandle(h);

export function SessionProvider({ children }: { children: ReactNode }) {
  const { address } = useConnection();
  const publicClient = usePublicClient({ chainId: BSC_TESTNET_CHAIN_ID });
  const { data: walletClient } = useWalletClient();
  const [session, setSession] = useState<DecryptedPosition | null>(null);
  const [phase, setPhase] = useState<DecryptPhase>("idle");
  const [error, setError] = useState<unknown>(null);
  const [errorRejected, setErrorRejected] = useState(false);
  const ownerRef = useRef<string | undefined>(undefined);

  // Drop the in-memory session when the wallet account changes.
  useEffect(() => {
    const key = address?.toLowerCase();
    if (ownerRef.current !== undefined && ownerRef.current !== key) {
      setSession(null);
      setPhase("idle");
      setError(null);
      setErrorRejected(false);
    }
    ownerRef.current = key;
  }, [address]);

  const run = useCallback(
    async (handles: Handles, track: boolean): Promise<DecryptedPosition | null> => {
      if (!address || !publicClient || !walletClient) throw new Error("Connect your wallet first");
      if (track) {
        setError(null);
        setErrorRejected(false);
        setPhase("permit");
      }
      const sdk = await getZamaSdk(publicClient, walletClient);
      const vault = addresses.vault;
      const inputs: { encryptedValue: Hex; contractAddress: Address }[] = [];
      if (!isZero(handles.collateralHandle)) inputs.push({ encryptedValue: handles.collateralHandle!, contractAddress: vault });
      if (!isZero(handles.debtHandle)) inputs.push({ encryptedValue: handles.debtHandle!, contractAddress: vault });
      if (!isZero(handles.cwbnbBalanceHandle))
        inputs.push({ encryptedValue: handles.cwbnbBalanceHandle!, contractAddress: addresses.cwbnb });
      if (!isZero(handles.cusdcBalanceHandle))
        inputs.push({ encryptedValue: handles.cusdcBalanceHandle!, contractAddress: addresses.cUSDCMock });

      let values: Record<string, unknown> = {};
      if (inputs.length > 0) {
        const hasPermit = await sdk.permits.hasPermit([vault]).catch(() => false);
        if (track) setPhase(hasPermit ? "relayer" : "permit");
        if (!hasPermit) await sdk.permits.grantPermit([vault, addresses.cwbnb, addresses.cUSDCMock]);
        if (track) setPhase("relayer");
        values = await sdk.decryption.decryptValues(inputs);
      }
      const lookup = (h?: Hex): bigint | null => {
        if (isZero(h)) return 0n;
        const v = values[h!] ?? values[h!.toLowerCase()];
        return v === undefined ? null : toBigint(v);
      };
      const result: DecryptedPosition = {
        owner: address,
        collateralHandle: handles.collateralHandle ?? ZERO_HANDLE,
        debtHandle: handles.debtHandle ?? ZERO_HANDLE,
        collateral: lookup(handles.collateralHandle) ?? 0n,
        debt: lookup(handles.debtHandle) ?? 0n,
        cwbnbBalance: lookup(handles.cwbnbBalanceHandle),
        cusdcBalance: lookup(handles.cusdcBalanceHandle),
        at: Date.now(),
      };
      return result;
    },
    [address, publicClient, walletClient],
  );

  const decrypt = useCallback(
    async (handles: Handles) => {
      try {
        const res = await run(handles, true);
        setSession(res);
        setPhase("done");
        playTxSuccess();
        return res;
      } catch (e) {
        playTxError();
        if (isUserRejection(e)) {
          setPhase("rejected");
          setErrorRejected(true);
          setError(e);
        } else {
          setPhase("error");
          setErrorRejected(false);
          setError(e);
        }
        return null;
      }
    },
    [run],
  );

  const readFresh = useCallback(
    async (handles: Handles) => {
      try {
        const res = await run(handles, false);
        if (res) setSession(res);
        return res;
      } catch {
        return null;
      }
    },
    [run],
  );

  const clearSession = useCallback(async () => {
    setSession(null);
    setPhase("idle");
    setError(null);
    setErrorRejected(false);
    await clearZamaSession();
  }, []);

  const value = useMemo(
    () => ({ session, phase, error, errorRejected, decrypt, clearSession, readFresh }),
    [session, phase, error, errorRejected, decrypt, clearSession, readFresh],
  );
  return <SessionContext.Provider value={value}>{children}</SessionContext.Provider>;
}

export function useSession() {
  const ctx = useContext(SessionContext);
  if (!ctx) throw new Error("useSession must be used within SessionProvider");
  return ctx;
}
