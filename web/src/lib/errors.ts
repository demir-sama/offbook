import { BaseError, ContractFunctionRevertedError, UserRejectedRequestError } from "viem";

const customErrors: Record<string, string> = {
  LiquidationCheckPending: "A liquidation check is already pending for this borrower. Settle it before changing the position.",
  NoPendingLiquidationCheck: "There is no pending liquidation check for this borrower.",
  RequestIdMismatch: "The request id does not match the pending liquidation check.",
  InvalidOraclePrice: "The oracle returned an invalid price.",
  FaucetAmountZero: "Faucet amount must be greater than zero.",
  FaucetAmountTooLarge: "Faucet amount exceeds 1,000 cWBNB per call.",
  ZeroAddress: "Zero address.",
};

export function isUserRejection(err: unknown): boolean {
  if (err instanceof BaseError) {
    if (err.walk((e) => e instanceof UserRejectedRequestError)) return true;
  }
  const msg = err instanceof Error ? err.message : String(err ?? "");
  return /user rejected|user denied|rejected the request|4001/i.test(msg);
}

export const RPC_RATE_LIMIT_MESSAGE =
  "BSC Testnet RPC is temporarily busy (rate limit). Wait 5 seconds and tap again — or switch your MetaMask BSC Testnet RPC URL to https://bsc-testnet-rpc.publicnode.com.";

/** Collects messages/codes from an error and its nested causes (wallet providers nest RPC errors). */
function errorChainText(err: unknown): string {
  const parts: string[] = [];
  const seen = new Set<unknown>();
  const visit = (cur: unknown, depth: number) => {
    if (!cur || depth > 8 || seen.has(cur)) return;
    if (typeof cur === "string") {
      parts.push(cur);
      return;
    }
    if (typeof cur !== "object") return;
    seen.add(cur);
    const o = cur as { message?: unknown; shortMessage?: unknown; details?: unknown; code?: unknown; cause?: unknown; data?: unknown; error?: unknown };
    for (const v of [o.message, o.shortMessage, o.details, o.code]) if (v !== undefined && v !== null && typeof v !== "object") parts.push(String(v));
    visit(o.cause, depth + 1);
    visit(o.data, depth + 1);
    visit(o.error, depth + 1);
  };
  visit(err, 0);
  return parts.join(" | ");
}

/** True when the wallet or an RPC node answered with a rate-limit error (-32005 "Request exceeds defined limit."). */
export function isRpcRateLimitError(err: unknown): boolean {
  return /-32005|exceeds defined limit|rate limit exceeded|too many requests/i.test(errorChainText(err));
}

/** Human readable message for wallet, contract and Zama SDK errors. */
export function describeError(err: unknown): string {
  if (!err) return "Unknown error";
  if (isUserRejection(err)) return "Request rejected in wallet.";
  if (isRpcRateLimitError(err)) return RPC_RATE_LIMIT_MESSAGE;
  if (err instanceof BaseError) {
    const reverted = err.walk((e) => e instanceof ContractFunctionRevertedError);
    if (reverted instanceof ContractFunctionRevertedError) {
      const name = reverted.data?.errorName ?? reverted.reason;
      if (name && customErrors[name]) return customErrors[name];
      if (name) return `Transaction reverted: ${name}`;
    }
    return err.shortMessage || err.message;
  }
  if (err instanceof Error) {
    const code = (err as { code?: string }).code;
    if (code) return `${err.message} (${code})`;
    return err.message;
  }
  return String(err);
}
