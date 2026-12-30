import type { Metadata } from "next";
import { PersonalDashboard } from "@/components/PersonalDashboard";

export const metadata: Metadata = {
  title: "Dashboard · OffBook",
  description:
    "View your encrypted collateral, debt, LTV health, personal vault history, and live BSC Testnet protocol stats.",
};

export default function DashboardPage() {
  return <PersonalDashboard />;
}
