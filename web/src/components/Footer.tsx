"use client";

import Link from "next/link";
import { ExternalLink } from "lucide-react";
import { addresses, addressUrl } from "@/lib/deployments";
import { OffBookMark, OffBookWordmark } from "./OffBookLogo";
import { Badge } from "./ui";

export function Footer() {
  return (
    <footer className="mt-12 px-3 pb-8 sm:px-4">
      <div className="glass mx-auto max-w-7xl rounded-[24px] px-6 py-8">
        <div className="grid gap-8 md:grid-cols-4">
          <div className="md:col-span-2">
            <div className="flex items-center gap-3">
              <OffBookMark size={34} />
              <OffBookWordmark />
            </div>
            <p className="mt-3 max-w-md text-xs leading-relaxed text-muted">
              Self-custodial confidential borrowing on BNB Chain. Collateral, debt, LTV, and liquidation prices stay
              encrypted onchain with Zama FHEVM so borrowers cannot be hunted by MEV bots.
            </p>
            <div className="mt-4 flex flex-wrap gap-2">
              <Badge tone="emerald">Zama FHEVM</Badge>
              <Badge tone="amber">BNB Smart Chain · 97</Badge>
              <Badge>ERC-7984</Badge>
            </div>
          </div>

          <div>
            <div className="num text-[10px] uppercase tracking-[0.2em] text-faint">Navigate</div>
            <ul className="mt-3 space-y-2 text-xs text-muted">
              <li><Link href="/" className="hover:text-fg">App Terminal</Link></li>
              <li><Link href="/about" className="hover:text-fg">About OffBook</Link></li>
              <li><Link href="/docs" className="hover:text-fg">Documentation &amp; API</Link></li>
              <li><Link href="/security" className="hover:text-fg">Contracts &amp; Security</Link></li>
              <li>
                <a href="https://github.com/demir-sama/offbook" target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 hover:text-fg">
                  GitHub Repository <ExternalLink className="h-3 w-3" />
                </a>
              </li>
            </ul>
          </div>

          <div>
            <div className="num text-[10px] uppercase tracking-[0.2em] text-faint">Live Contracts (BSC 97)</div>
            <ul className="mt-3 space-y-2 text-xs text-muted">
              <li>
                <a href={addressUrl(addresses.vault)} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 hover:text-sky">
                  OffBookVault <ExternalLink className="h-3 w-3" />
                </a>
              </li>
              <li>
                <a href={addressUrl(addresses.cwbnb)} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 hover:text-sky">
                  CWBNB (ERC-7984) <ExternalLink className="h-3 w-3" />
                </a>
              </li>
              <li>
                <a href={addressUrl(addresses.oracle)} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 hover:text-sky">
                  TestnetDemoOracle <ExternalLink className="h-3 w-3" />
                </a>
              </li>
              <li>
                <a href={addressUrl(addresses.cUSDCMock)} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 hover:text-sky">
                  cUSDCMock <ExternalLink className="h-3 w-3" />
                </a>
              </li>
            </ul>
          </div>
        </div>

        <div className="mt-8 flex flex-col items-start justify-between gap-2 border-t border-line pt-4 text-[11px] text-faint sm:flex-row sm:items-center">
          <span>OffBook · Built for BNB Chain Privacy Hackathon (Zama Confidential Finance track)</span>
          <span>Testnet-only deployment (BSC 97) · Demo oracle is not for mainnet use</span>
        </div>
      </div>
    </footer>
  );
}
