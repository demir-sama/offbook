"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useSyncExternalStore } from "react";
import { useConnect, useConnectors, useDisconnect, useSwitchChain } from "wagmi";
import { Moon, Sun, Wallet } from "lucide-react";
import { useWalletState } from "@/lib/use-offbook";
import { useTheme } from "./ThemeProvider";
import { BSC_TESTNET_CHAIN_ID } from "@/lib/deployments";
import { shortAddress } from "@/lib/math";
import { Button, cx } from "./ui";
import { OffBookMark, OffBookWordmark } from "./OffBookLogo";

const NAV_LINKS = [
  { href: "/", label: "App" },
  { href: "/about", label: "About" },
  { href: "/docs", label: "Docs" },
  { href: "/security", label: "Security" },
] as const;

const emptySubscribe = () => () => {};

function useHasInjectedWallet() {
  return useSyncExternalStore(
    emptySubscribe,
    () => typeof window !== "undefined" && Boolean((window as { ethereum?: unknown }).ethereum),
    () => true,
  );
}

export function Header() {
  const pathname = usePathname();
  const { theme, toggle } = useTheme();
  const { address, chainId, isConnected, wrongChain } = useWalletState();
  const { connect, isPending } = useConnect();
  const connectors = useConnectors();
  const { disconnect } = useDisconnect();
  const { switchChain, isPending: switching } = useSwitchChain();
  const hasWallet = useHasInjectedWallet();

  const injectedConnector = connectors.find((c) => c.id === "injected") ?? connectors[0];

  return (
    <header className="sticky top-0 z-30 px-3 pt-3 sm:px-4">
      <div className="glass-header mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 rounded-2xl px-4 py-3 sm:px-5">
        <div className="flex items-center gap-3">
          <Link href="/" className="group flex items-center gap-2.5 focus:outline-none">
            <OffBookMark size={34} />
            <OffBookWordmark />
          </Link>
        </div>

        {/* Navigation links */}
        <nav aria-label="Primary" className="order-3 flex w-full items-center justify-center gap-1.5 border-t border-line pt-2.5 sm:order-2 sm:w-auto sm:border-t-0 sm:pt-0">
          {NAV_LINKS.map((item) => {
            const active = item.href === "/" ? pathname === "/" : pathname?.startsWith(item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                className={cx(
                  "inline-flex min-h-[40px] items-center rounded-full px-3.5 py-1.5 text-sm font-medium transition-colors sm:text-[15px]",
                  active
                    ? "glass-pill-active text-fg"
                    : "text-muted hover:bg-line/40 hover:text-fg",
                )}
              >
                {item.label}
              </Link>
            );
          })}
        </nav>

        <div className="order-2 flex items-center gap-2 sm:order-3">
          <button
            type="button"
            onClick={toggle}
            aria-label={`Switch to ${theme === "dark" ? "light" : "dark"} mode`}
            title={`Switch to ${theme === "dark" ? "light" : "dark"} mode`}
            suppressHydrationWarning
            className="glass-btn-secondary inline-flex h-10 w-10 items-center justify-center rounded-full border text-muted transition-colors hover:border-linestrong hover:text-fg"
          >
            {theme === "light" ? <Moon className="h-4 w-4" /> : <Sun className="h-4 w-4 text-gold" />}
          </button>

          {wrongChain && (
            <Button size="sm" variant="amber" loading={switching} onClick={() => switchChain({ chainId: BSC_TESTNET_CHAIN_ID })}>
              Switch to 97{chainId ? ` · ${chainId}` : ""}
            </Button>
          )}
          {isConnected ? (
            <Button size="sm" onClick={() => disconnect()} title="Disconnect">
              <Wallet className="h-4 w-4" />
              <span className="num">{shortAddress(address)}</span>
            </Button>
          ) : (
            <Button
              size="sm"
              variant="primary"
              loading={isPending}
              disabled={!injectedConnector}
              onClick={() => injectedConnector && connect({ connector: injectedConnector })}
            >
              <Wallet className="h-4 w-4" /> Connect
            </Button>
          )}
        </div>
      </div>

      {!hasWallet && !isConnected && pathname === "/" && (
        <div className="glass mx-auto mt-2.5 max-w-7xl rounded-2xl px-4 py-2.5 text-center text-sm text-amber">
          No browser wallet detected. You can explore the live preview below, or install{" "}
          <a className="font-medium underline" href="https://metamask.io/download/" target="_blank" rel="noreferrer">MetaMask</a>{" "}
          to open your own private vault on BNB Testnet.
        </div>
      )}
    </header>
  );
}
