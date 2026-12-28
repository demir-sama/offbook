"use client";

import { Zap, Check } from "lucide-react";
import { useSwitchToFastBscRpc } from "@/lib/use-switch-bsc";
import { isRateLimitDisplayMessage } from "@/lib/errors";
import { Button } from "./ui";

/**
 * Renders a 1-tap "Switch Wallet to Fast RPC" action whenever an error message indicates
 * a wallet/BSC Testnet RPC rate limit, calling wallet_addEthereumChain with OffBook's
 * 8-upstream failover proxy (/api/rpc).
 */
export function FastRpcAction({ message }: { message: string | null | undefined }) {
  const { switchToFastRpc, pending, status, error } = useSwitchToFastBscRpc();

  if (!isRateLimitDisplayMessage(message)) return null;

  return (
    <div className="mt-2.5 flex flex-wrap items-center gap-2">
      <Button
        size="sm"
        variant="primary"
        loading={pending}
        onClick={() => void switchToFastRpc()}
      >
        {status === "done" ? <Check className="h-3.5 w-3.5" /> : <Zap className="h-3.5 w-3.5" />}
        {status === "done" ? "Fast RPC Ready — Retry Now" : "Switch Wallet to Fast RPC"}
      </Button>
      {status === "done" && (
        <span className="text-xs text-emerald">Wallet updated to OffBook failover RPC. Tap your action again.</span>
      )}
      {error && <span className="text-xs text-amber">{error}</span>}
    </div>
  );
}
