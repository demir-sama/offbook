"use client";

import { Header } from "./Header";
import { Footer } from "./Footer";
import { ProductShowcase } from "./ProductShowcase";
import { SkillAgentSection } from "./SkillAgentSection";
import {
  HeroBoard,
  HowItWorksBoard,
  ProblemBoard,
  TrustExploreBoard,
  UseCasesBoard,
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
      <main className="mx-auto w-full max-w-7xl flex-1 space-y-8 px-4 py-6 sm:space-y-10 sm:py-8">
        <HeroBoard onScrollHowItWorks={() => scrollToId("how-it-works")} stats={stats} />
        <ProductShowcase />
        <ProblemBoard />
        <HowItWorksBoard />
        <SkillAgentSection />
        <UseCasesBoard />
        <TrustExploreBoard stats={stats} />
      </main>
      <Footer />
    </div>
  );
}
