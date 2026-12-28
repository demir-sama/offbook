"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useDisconnect } from "wagmi";
import { useSwitchToBscTestnet } from "@/lib/use-switch-bsc";
import { useWalletModal } from "./WalletModal";
import { ArrowRight, Wallet } from "lucide-react";
import { useWalletState } from "@/lib/use-offbook";
import { ThemeSwitch } from "./ThemeSwitch";
import { shortAddress } from "@/lib/math";
import { Button, cx } from "./ui";
import { OffBookMark, OffBookWordmark } from "./OffBookLogo";

const NAV_LINKS = [
  { href: "/", label: "Home" },
  { href: "/about", label: "About" },
  { href: "/docs", label: "Docs" },
  { href: "/security", label: "Security" },
] as const;

export function Header() {
  const pathname = usePathname();
  const inApp = pathname === "/app" || Boolean(pathname?.startsWith("/app/"));
  const { address, chainId, isConnected, wrongChain } = useWalletState();
  const { disconnect } = useDisconnect();
  const { switchToBscTestnet, isPending: switching } = useSwitchToBscTestnet();

  const walletModal = useWalletModal();

  return (
    <header className="sticky top-0 z-30 px-3 pt-3 sm:px-4">
      <div className="glass-header mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-2.5 rounded-2xl px-3.5 py-3 sm:gap-3 sm:px-5">
        <div className="flex items-center gap-3">
          <Link href="/" className="group flex items-center gap-2.5 focus:outline-none">
            <OffBookMark size={34} />
            <OffBookWordmark />
          </Link>
        </div>

        <nav aria-label="Primary" className="order-3 flex w-full items-center justify-center gap-1 border-t border-line pt-2.5 sm:order-2 sm:w-auto sm:gap-1.5 sm:border-t-0 sm:pt-0">
          {NAV_LINKS.map((item) => {
            const active = item.href === "/" ? pathname === "/" : pathname?.startsWith(item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                className={cx(
                  "inline-flex min-h-[40px] items-center rounded-full px-3 py-1.5 text-sm font-medium transition-colors sm:px-3.5 sm:text-[15px]",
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
          <ThemeSwitch />

          {inApp && (
            <span
              className={cx(
                "num hidden min-h-[36px] items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium md:inline-flex",
                wrongChain ? "border-amber/40 bg-amber/10 text-amber" : "border-line bg-panel text-muted",
              )}
              title="BNB Smart Chain Testnet"
            >
              <span className={cx("h-2 w-2 rounded-full", wrongChain ? "bg-amber" : "bg-emerald shadow-[0_0_8px_var(--emerald)]")} />
              BSC Testnet · {wrongChain && chainId ? chainId : 97}
            </span>
          )}

          {inApp && wrongChain && (
            <Button size="sm" variant="amber" loading={switching} onClick={() => void switchToBscTestnet()}>
              Switch to 97
            </Button>
          )}

          {inApp ? (
            isConnected ? (
              <Button size="sm" onClick={() => disconnect()} title="Disconnect">
                <Wallet className="h-4 w-4" />
                <span className="num">{shortAddress(address)}</span>
              </Button>
            ) : (
              <Button size="sm" variant="primary" onClick={walletModal.open}>
                <Wallet className="h-4 w-4" /> <span className="hidden sm:inline">Connect Wallet</span><span className="sm:hidden">Connect</span>
              </Button>
            )
          ) : (
            <>
              {isConnected && (
                <Button size="sm" onClick={() => disconnect()} title="Disconnect" className="hidden sm:inline-flex">
                  <Wallet className="h-4 w-4" />
                  <span className="num">{shortAddress(address)}</span>
                </Button>
              )}
              <Link
                href="/app"
                className="group inline-flex min-h-[40px] items-center gap-1.5 rounded-full border border-emerald/50 bg-[linear-gradient(180deg,#6ff0bb,#2fc98d)] px-3.5 py-1.5 text-sm font-semibold text-[#03140c] shadow-[inset_0_1px_0_rgba(255,255,255,0.55),0_10px_26px_-12px_rgba(62,224,161,0.8)] transition hover:brightness-105 sm:px-4 sm:text-[15px]"
              >
                Open App <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
              </Link>
            </>
          )}
        </div>
      </div>
    </header>
  );
}
