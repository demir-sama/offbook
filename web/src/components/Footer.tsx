"use client";

import Link from "next/link";
import { ExternalLink } from "lucide-react";
import { addresses, addressUrl } from "@/lib/deployments";
import { OffBookMark, OffBookWordmark } from "./OffBookLogo";

export function Footer() {
  return (
    <footer className="mt-14 px-3 pb-10 sm:px-4">
      <div className="glass mx-auto max-w-7xl rounded-[26px] px-6 py-8 sm:px-8 sm:py-10">
        <div className="grid gap-8 md:grid-cols-4">
          <div className="space-y-3 md:col-span-2">
            <div className="flex items-center gap-3">
              <OffBookMark size={34} />
              <OffBookWordmark />
            </div>
            <p className="max-w-md text-sm leading-relaxed text-muted sm:text-[15px]">
              Self-custodial borrowing where your collateral, debt, borrow limit, and liquidation price stay
              encrypted onchain — keeping your vault invisible to liquidation bots.
            </p>
          </div>

          <div>
            <div className="num text-xs font-semibold uppercase tracking-[0.16em] text-faint">Explore</div>
            <ul className="mt-3 space-y-2.5 text-sm sm:text-[15px]">
              <li><Link href="/" className="text-muted transition-colors hover:text-fg">Home</Link></li>
              <li><Link href="/app" className="text-muted transition-colors hover:text-fg">Live Vault App</Link></li>
              <li><Link href="/about" className="text-muted transition-colors hover:text-fg">About OffBook</Link></li>
              <li><Link href="/docs" className="text-muted transition-colors hover:text-fg">Documentation</Link></li>
              <li><Link href="/security" className="text-muted transition-colors hover:text-fg">Contracts &amp; Security</Link></li>
            </ul>
          </div>

          <div>
            <div className="num text-xs font-semibold uppercase tracking-[0.16em] text-faint">Verify Onchain</div>
            <ul className="mt-3 space-y-2.5 text-sm sm:text-[15px]">
              <li>
                <a href="https://github.com/demir-sama/offbook" target="_blank" rel="noreferrer" className="inline-flex items-center gap-1.5 text-muted transition-colors hover:text-fg">
                  GitHub Repository <ExternalLink className="h-3.5 w-3.5" />
                </a>
              </li>
              <li>
                <a href={addressUrl(addresses.vault)} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1.5 text-muted transition-colors hover:text-fg">
                  Vault on BscScan <ExternalLink className="h-3.5 w-3.5" />
                </a>
              </li>
              <li>
                <Link href="/api/health" className="text-muted transition-colors hover:text-fg">
                  Live Health API
                </Link>
              </li>
            </ul>
          </div>
        </div>

        <div className="mt-8 flex flex-wrap items-center justify-between gap-3 border-t border-line pt-6 text-sm text-faint">
          <span>Built on BNB Smart Chain Testnet (Chain ID 97) with Zama FHE.</span>
          <span>Zero plaintext balances ever stored on our servers.</span>
        </div>
      </div>
    </footer>
  );
}
