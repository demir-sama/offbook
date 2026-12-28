"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { useConnect, useConnectors, useDisconnect, useSwitchChain } from "wagmi";
import { Moon, Sun, Wallet } from "lucide-react";
import { useWalletState } from "@/lib/use-offbook";
import { BSC_TESTNET_CHAIN_ID } from "@/lib/deployments";
import { shortAddress } from "@/lib/math";
import { Badge, Button, cx } from "./ui";
import { OffBookMark, OffBookWordmark } from "./OffBookLogo";
import { useTheme } from "./ThemeProvider";

const NAV_LINKS = [
  { href: "/", label: "App" },
  { href: "/about", label: "About" },
  { href: "/docs", label: "Docs" },
  { href: "/security", label: "Security" },
] as const;

export function Header() {
  const pathname = usePathname();
  const { theme, toggle } = useTheme();
  const { address, isConnected, wrongChain, chainId } = useWalletState();
  const { connect, isPending } = useConnect();
  const connectors = useConnectors();
  const { disconnect } = useDisconnect();
  const { switchChain, isPending: switching } = useSwitchChain();
  const injectedConnector = connectors.find((c) => c.id === "injected") ?? connectors[0];
  const [hasWallet, setHasWallet] = useState<boolean | null>(null);
  useEffect(() => {
    const t = setTimeout(
      () => setHasWallet(typeof window !== "undefined" && !!(window as unknown as { ethereum?: unknown }).ethereum),
      800,
    );
    return () => clearTimeout(t);
  }, []);

  return (
    <header className="sticky top-0 z-30 px-3 pt-3 sm:px-4">
      <div className="glass glass-header mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 rounded-2xl px-4 py-2.5">
        <Link href="/" className="flex items-center gap-3 focus-visible:rounded-xl">
          <OffBookMark size={36} />
          <div>
            <div className="flex items-center gap-2">
              <OffBookWordmark />
              <Badge tone={isConnected && !wrongChain ? "emerald" : "neutral"} className="hidden sm:inline-flex">
                <span className="h-1.5 w-1.5 rounded-full bg-current" /> BSC Testnet · 97
              </Badge>
            </div>
            <div className="mt-0.5 hidden text-[11px] text-muted md:block">Confidential Borrowing via Zama FHE</div>
          </div>
        </Link>

        <nav className="glass-inset flex items-center gap-0.5 rounded-full p-1" aria-label="Primary navigation">
          {NAV_LINKS.map((item) => {
            const active = item.href === "/" ? pathname === "/" : pathname.startsWith(item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={active ? "page" : undefined}
                className={cx(
                  "rounded-full px-3.5 py-1.5 text-xs font-medium transition-colors",
                  active ? "glass-pill-active text-fg" : "text-muted hover:text-fg",
                )}
              >
                {item.label}
              </Link>
            );
          })}
        </nav>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={toggle}
            aria-label={`Switch to ${theme === "dark" ? "light" : "dark"} mode`}
            title={`Switch to ${theme === "dark" ? "light" : "dark"} mode`}
            suppressHydrationWarning
            className="glass-btn-secondary inline-flex h-9 w-9 items-center justify-center rounded-full border text-muted transition-colors hover:border-linestrong hover:text-fg"
          >
            {theme === "light" ? <Moon className="h-4 w-4" /> : <Sun className="h-4 w-4 text-gold" />}
          </button>

          {wrongChain && (
            <Button variant="amber" loading={switching} onClick={() => switchChain({ chainId: BSC_TESTNET_CHAIN_ID })}>
              Switch to 97{chainId ? ` · now ${chainId}` : ""}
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

      {hasWallet === false && !isConnected && pathname === "/" && (
        <div className="glass mx-auto mt-2 max-w-7xl rounded-xl px-4 py-2 text-center text-xs text-amber">
          No browser wallet detected. You can explore the live preview below, or install{" "}
          <a className="underline" href="https://metamask.io/download/" target="_blank" rel="noreferrer">MetaMask</a>{" "}
          to open your own confidential vault on BSC Testnet.
        </div>
      )}
    </header>
  );
}
