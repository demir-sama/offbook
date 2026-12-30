"use client";

import Link from "next/link";
import { ArrowLeft, LayoutDashboard, Vault } from "lucide-react";
import { Header } from "@/components/Header";
import { Footer } from "@/components/Footer";
import { Button } from "@/components/ui";
import { useLanguage } from "@/components/LanguageProvider";

export default function NotFound() {
  const { t } = useLanguage();
  return (
    <div className="flex min-h-screen flex-col">
      <Header />
      <main className="mx-auto flex w-full max-w-3xl flex-1 items-center justify-center px-4 py-16">
        <section className="glass w-full rounded-[28px] p-8 text-center sm:p-12">
          <div className="num text-xs font-semibold uppercase tracking-[0.18em] text-emerald">
            {t.notFound.eyebrow}
          </div>
          <h1 className="display mt-3 text-3xl font-semibold tracking-tight text-fg sm:text-4xl">
            {t.notFound.title}
          </h1>
          <p className="mx-auto mt-3 max-w-lg text-sm leading-relaxed text-muted sm:text-base">
            {t.notFound.body}
          </p>
          <div className="mt-7 flex flex-wrap items-center justify-center gap-3">
            <Link href="/">
              <Button variant="primary">
                <ArrowLeft className="h-4 w-4" />
                {t.notFound.backHome}
              </Button>
            </Link>
            <Link href="/dashboard">
              <Button variant="secondary">
                <LayoutDashboard className="h-4 w-4" />
                {t.notFound.openDashboard}
              </Button>
            </Link>
            <Link href="/app">
              <Button variant="secondary">
                <Vault className="h-4 w-4" />
                {t.notFound.openVault}
              </Button>
            </Link>
          </div>
        </section>
      </main>
      <Footer />
    </div>
  );
}
