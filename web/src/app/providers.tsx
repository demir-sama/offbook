"use client";

import { useState, type ReactNode } from "react";
import { WagmiProvider } from "wagmi";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { wagmiConfig } from "@/lib/wagmi";
import { TxLogProvider } from "@/lib/tx-log";
import { SessionProvider } from "@/lib/session";
import { ThemeProvider } from "@/components/ThemeProvider";
import { WalletModalProvider } from "@/components/WalletModal";

export function Providers({ children }: { children: ReactNode }) {
  const [queryClient] = useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: {
            staleTime: 5_000,
            retry: 1,
            refetchOnWindowFocus: false,
          },
        },
      }),
  );

  return (
    <ThemeProvider>
      <WagmiProvider config={wagmiConfig}>
        <QueryClientProvider client={queryClient}>
          <TxLogProvider>
            <SessionProvider>
              <WalletModalProvider>{children}</WalletModalProvider>
            </SessionProvider>
          </TxLogProvider>
        </QueryClientProvider>
      </WagmiProvider>
    </ThemeProvider>
  );
}
