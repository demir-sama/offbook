import { Suspense } from "react";
import type { Metadata } from "next";
import { App } from "@/components/App";

export const metadata: Metadata = {
  title: "Live Vault App | OffBook",
  description: "Open your encrypted OffBook vault on BNB Smart Chain Testnet.",
};

export default function AppPage() {
  return (
    <Suspense fallback={null}>
      <App />
    </Suspense>
  );
}
