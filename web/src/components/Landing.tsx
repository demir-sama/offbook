"use client";

import { Header } from "./Header";
import { Footer } from "./Footer";
import { PlainFaqSection } from "./PlainFaqSection";
import { PrivacyLensComparison } from "./PrivacyLensComparison";
import { ProductShowcase } from "./ProductShowcase";
import { SkillAgentSection } from "./SkillAgentSection";
import { TrustProofStrip } from "./TrustProofStrip";
import { UseCasesBento } from "./UseCasesBento";
import {
  HeroBoard,
  HowItWorksBoard,
  TrustExploreBoard,
  useLiveProtocolStats,
} from "./StoryBoards";

/** Editorial landing homepage (/). The live vault workspace lives at /app. */
export function Landing() {
  const stats = useLiveProtocolStats();

  function scrollToId(id: string) {
    document.getElementById(id)?.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  return (
    <div className="flex min-h-screen flex-col">
      <Header />
      <main className="mx-auto w-full max-w-7xl flex-1 space-y-6 px-3 py-4 sm:space-y-10 sm:px-4 sm:py-8">
        <HeroBoard onScrollHowItWorks={() => scrollToId("how-it-works")} />
        <TrustProofStrip stats={stats} />
        <ProductShowcase />
        <PrivacyLensComparison />
        <HowItWorksBoard />
        <UseCasesBento />
        <SkillAgentSection />
        <PlainFaqSection />
        <TrustExploreBoard stats={stats} />
      </main>
      <Footer />
    </div>
  );
}
