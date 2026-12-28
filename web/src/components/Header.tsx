"use client";

import { useEffect, useState } from "react";
import { useConnect, useConnectors, useDisconnect, useSwitchChain } from "wagmi";
import { Wallet } from "lucide-react";
import { useWalletState } from "@/lib/use-offbook";
import { BSC_TESTNET_CHAIN_ID } from "@/lib/deployments";
import { shortAddress } from "@/lib/math";
import { Badge, Button } from "./ui";
import { OffBookMark, OffBookWordmark } from "./OffBookLogo";

export function Header() {
  const { address, isConnected, wrongChain, chainId } = useWalletState();
  const { connect, isPending } = useConnect();
  const connectors = useConnectors();
  const { disconnect } = useDisconnect();
  const { switchChain, isPending: switching } = useSwitchChain();
  const injectedConnector = connectors.find((c) => c.id === "injected") ?? connectors[0];
  const [hasWallet, setHasWallet] = useState<boolean | null>(null);
  useEffect(() => {
    const t = setTimeout(() => setHasWallet(typeof window !== "undefined" && !!(window as unknown as { ethereum?: unknown }).ethereum), 800);
    return () => clearTimeout(t);
  }, []);

  return (
    <header className="sticky top-0 z-30 px-3 pt-3 sm:px-4">
      <div className="glass glass-header mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 rounded-2xl px-4 py-2.5">
        <div className="flex items-center gap-3">
          <OffBookMark size={38} />
          <div>
            <div className="flex items-center gap-2">
              <OffBookWordmark />
              <Badge tone={isConnected && !wrongChain ? "emerald" : "neutral"}>
                <span className="h-1.5 w-1.5 rounded-full bg-current" /> BSC Testnet · 97
              </Badge>
            </div>
            <div className="mt-0.5 text-[11px] text-muted">Confidential Borrowing on BNB Chain via Zama FHE</div>
          </div>
        </div>
        <div className="flex items-center gap-2">
          {wrongChain && (
            <Button variant="amber" loading={switching} onClick={() => switchChain({ chainId: BSC_TESTNET_CHAIN_ID })}>
              Switch to BSC Testnet (97){chainId ? " · now " + chainId : ""}
            </Button>
          )}
          {isConnected ? (
            <Button onClick={() => disconnect()} title="Disconnect">
              <Wallet className="h-3.5 w-3.5" />
              <span className="num">{shortAddress(address)}</span>
            </Button>
          ) : (
            <Button
              variant="primary"
              loading={isPending}
              disabled={!injectedConnector}
              onClick={() => injectedConnector && connect({ connector: injectedConnector })}
            >
              <Wallet className="h-3.5 w-3.5" /> Connect wallet
            </Button>
          )}
        </div>
      </div>
      {hasWallet === false && !isConnected && (
        <div className="glass mx-auto mt-2 max-w-7xl rounded-xl px-4 py-2 text-center text-xs text-amber">
          No browser wallet detected. Install{" "}
          <a className="underline" href="https://metamask.io/download/" target="_blank" rel="noreferrer">MetaMask</a>{" "}
          (or another injected EVM wallet) and reload to use OffBook.
        </div>
      )}
    </header>
  );
}
