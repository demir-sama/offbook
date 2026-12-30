"use client";

import { useState, type ReactNode } from "react";
import { MotionConfig } from "motion/react";
import { WagmiProvider } from "wagmi";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { wagmiConfig } from "@/lib/wagmi";
import { TxLogProvider } from "@/lib/tx-log";
import { SessionProvider } from "@/lib/session";
import { APPLE_SPRING } from "@/lib/motion";
import { ThemeProvider } from "@/components/ThemeProvider";
import { LanguageProvider } from "@/components/LanguageProvider";
import { SoundProvider } from "@/components/SoundProvider";
import { WalletModalProvider } from "@/components/WalletModal";
import { SkillAgentDrawer } from "@/components/SkillAgentDrawer";
import { CommandPalette } from "@/components/CommandPalette";
import { TxToastHost } from "@/components/TxToast";

export function Providers({ children }: { children: ReactNode }) {
  const [queryClient] = useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: {
            staleTime: 20_000,
            retry: 1,
            refetchOnWindowFocus: false,
          },
        },
      }),
  );

  return (
    <MotionConfig reducedMotion="user" transition={APPLE_SPRING}>
      <ThemeProvider>
        <LanguageProvider>
          <SoundProvider>
          <WagmiProvider config={wagmiConfig}>
            <QueryClientProvider client={queryClient}>
              <TxLogProvider>
                <SessionProvider>
                  <WalletModalProvider>
                    {children}
                    <SkillAgentDrawer />
                    <CommandPalette />
                    <TxToastHost />
                  </WalletModalProvider>
                </SessionProvider>
              </TxLogProvider>
            </QueryClientProvider>
          </WagmiProvider>
          </SoundProvider>
        </LanguageProvider>
      </ThemeProvider>
    </MotionConfig>
  );
}
