"use client";

import Link from "next/link";
import { ExternalLink } from "lucide-react";
import { addresses, addressUrl } from "@/lib/deployments";
import { OffBookMark, OffBookWordmark } from "./OffBookLogo";
import { useLanguage } from "./LanguageProvider";

export function Footer() {
  const { t } = useLanguage();

  return (
    <footer className="mt-10 border-t border-line px-4 pt-10 pb-[calc(2.5rem+env(safe-area-inset-bottom))] sm:mt-14">
      <div className="mx-auto max-w-7xl">
        <div className="grid gap-8 md:grid-cols-[1.5fr_1fr_1fr]">
          <div>
            <Link href="/" className="inline-flex items-center gap-2.5">
              <OffBookMark size={30} />
              <OffBookWordmark />
            </Link>
            <p className="mt-3 max-w-md text-sm leading-relaxed text-muted sm:text-[15px]">
              {t.footer.tagline}
            </p>
          </div>

          <div>
            <div className="num text-xs font-semibold uppercase tracking-[0.16em] text-faint">
              {t.footer.protocol}
            </div>
            <ul className="mt-3 space-y-2.5 text-sm sm:text-[15px]">
              <li><Link href="/app" className="text-muted transition-colors hover:text-fg">{t.footer.liveVaultApp}</Link></li>
              <li><Link href="/dashboard" className="text-muted transition-colors hover:text-fg">{t.footer.dashboard}</Link></li>
              <li><Link href="/markets" className="text-muted transition-colors hover:text-fg">{t.footer.confidentialMarkets}</Link></li>
              <li><Link href="/analytics" className="text-muted transition-colors hover:text-fg">{t.footer.liveAnalytics}</Link></li>
              <li><Link href="/docs" className="text-muted transition-colors hover:text-fg">{t.footer.documentation}</Link></li>
              <li><Link href="/security" className="text-muted transition-colors hover:text-fg">{t.footer.contractsSecurity}</Link></li>
              <li><Link href="/about" className="text-muted transition-colors hover:text-fg">{t.footer.aboutOffBook}</Link></li>
            </ul>
          </div>

          <div>
            <div className="num text-xs font-semibold uppercase tracking-[0.16em] text-faint">
              {t.footer.verifyOnchain}
            </div>
            <ul className="mt-3 space-y-2.5 text-sm sm:text-[15px]">
              <li>
                <a href="https://github.com/demir-sama/offbook" target="_blank" rel="noreferrer" className="inline-flex items-center gap-1.5 text-muted transition-colors hover:text-fg">
                  {t.footer.githubRepository} <ExternalLink className="h-3.5 w-3.5" />
                </a>
              </li>
              <li>
                <a href={addressUrl(addresses.vault)} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1.5 text-muted transition-colors hover:text-fg">
                  {t.footer.vaultBscScan} <ExternalLink className="h-3.5 w-3.5" />
                </a>
              </li>
              <li>
                <Link href="/api/health" className="text-muted transition-colors hover:text-fg">
                  {t.footer.liveHealthApi}
                </Link>
              </li>
            </ul>
          </div>
        </div>

        <div className="mt-8 flex flex-wrap items-center justify-between gap-3 border-t border-line pt-6 text-sm text-faint">
          <span>{t.footer.builtOn}</span>
          <span>{t.footer.zeroPlaintext}</span>
        </div>
      </div>
    </footer>
  );
}
