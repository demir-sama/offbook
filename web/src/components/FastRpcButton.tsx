"use client";

import { Zap, Check } from "lucide-react";
import { useSwitchToFastBscRpc } from "@/lib/use-switch-bsc";
import { APP_I18N } from "@/lib/app-i18n";
import { useLanguage } from "./LanguageProvider";
import { Button } from "./ui";

/**
 * Renders a 1-tap "Switch Wallet to Fast RPC" action when the originating error was classified
 * as a wallet/BSC Testnet RPC rate limit (`rateLimited`, derived from the error object, never from
 * displayed text), calling wallet_addEthereumChain with OffBook's 8-upstream failover proxy (/api/rpc).
 */
export function FastRpcAction({ rateLimited }: { rateLimited: boolean }) {
  const { switchToFastRpc, pending, status, error } = useSwitchToFastBscRpc();
  const { lang } = useLanguage();
  const f = APP_I18N[lang].fastRpc;

  if (!rateLimited) return null;

  return (
    <div className="mt-2.5 flex flex-wrap items-center gap-2">
      <Button
        size="sm"
        variant="primary"
        loading={pending}
        onClick={() => void switchToFastRpc()}
      >
        {status === "done" ? <Check className="h-3.5 w-3.5" /> : <Zap className="h-3.5 w-3.5" />}
        {status === "done" ? f.ready : f.switchBtn}
      </Button>
      {status === "done" && (
        <span className="text-xs text-emerald">{f.updated}</span>
      )}
      {error && <span className="text-xs text-amber">{error}</span>}
    </div>
  );
}
