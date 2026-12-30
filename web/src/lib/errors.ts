import { BaseError, ContractFunctionRevertedError, UserRejectedRequestError } from "viem";
import type { Lang } from "./i18n";
import { APP_I18N, translateTxLabel } from "./app-i18n";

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
  return /user rejected|user denied|rejected the request|\b4001\b/i.test(msg);
}

export const RPC_RATE_LIMIT_MESSAGE =
  "Your wallet's BSC Testnet RPC is temporarily busy (rate limit). Tap \"Switch Wallet to Fast RPC\" below or wait 5 seconds and try again.";

/**
 * @deprecated Display-text matching. Kept only for backwards compatibility; UI logic must use
 * `isRpcRateLimitError` on the original error (or the `rateLimited` flag from `classifyError`).
 */
export function isRateLimitDisplayMessage(text: string | null | undefined): boolean {
  if (!text) return false;
  return text === RPC_RATE_LIMIT_MESSAGE || /temporarily busy|rate limit/i.test(text);
}

/** Collects messages/codes from an error and its nested causes (wallet providers nest RPC errors). */
export function errorChainText(err: unknown): string {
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
    const o = cur as {
      message?: unknown;
      shortMessage?: unknown;
      details?: unknown;
      reason?: unknown;
      code?: unknown;
      cause?: unknown;
      data?: unknown;
      error?: unknown;
    };
    for (const v of [o.message, o.shortMessage, o.details, o.reason, o.code]) {
      if (v !== undefined && v !== null && typeof v !== "object") parts.push(String(v));
    }
    visit(o.cause, depth + 1);
    visit(o.data, depth + 1);
    visit(o.error, depth + 1);
  };
  visit(err, 0);
  return parts.join(" | ");
}

const RATE_LIMIT_PATTERN =
  /-32005|\b429\b|being rate limited|rate limited|rate limit|exceeds defined limit|too many requests|limit exceeded/i;

/** True when the wallet or an RPC node answered with a rate-limit error (e.g. -32005 / "Request is being rate limited."). */
export function isRpcRateLimitError(err: unknown): boolean {
  return RATE_LIMIT_PATTERN.test(errorChainText(err));
}

/**
 * Language-independent classification of an error. `text` is always the English message
 * (identical to the previous describeError output); `rateLimited` drives the Fast RPC action
 * without inspecting any displayed text.
 */
export type ErrorKind =
  | "none"
  | "rejected"
  | "rateLimit"
  | "customRevert"
  | "revert"
  | "base"
  | "app"
  | "unknown";

export type ClassifiedError = {
  kind: ErrorKind;
  text: string;
  rateLimited: boolean;
  /** Custom contract error name, revert reason, or app message key. */
  name?: string;
  params?: string[];
  code?: string;
};

const APP_MESSAGES: Record<string, string> = {
  "Connect your wallet first": "connectFirst",
  "Switch your wallet to BNB Smart Chain Testnet (Chain 97) first": "wrongChain",
  "Wallet account changed during request. Please try again.": "accountChanged",
  "RPC unavailable": "rpcUnavailable",
  "RPC client unavailable": "rpcClientUnavailable",
  "No RPC client": "noRpcClient",
  "No pending liquidation check to settle.": "noPendingCheck",
  "Pending flag handle unavailable.": "flagUnavailable",
  "No publicly decryptable liquidation flag for this borrower.": "noPublicFlag",
  "Unexpected decrypted value type": "unexpectedValue",
  "Unexpected decrypted boolean type": "unexpectedBoolean",
};

export function classifyError(err: unknown): ClassifiedError {
  if (!err) return { kind: "none", text: "Unknown error", rateLimited: false };
  if (isUserRejection(err)) return { kind: "rejected", text: "Request rejected in wallet.", rateLimited: false };
  if (isRpcRateLimitError(err)) return { kind: "rateLimit", text: RPC_RATE_LIMIT_MESSAGE, rateLimited: true };
  if (err instanceof BaseError) {
    const reverted = err.walk((e) => e instanceof ContractFunctionRevertedError);
    if (reverted instanceof ContractFunctionRevertedError) {
      const name = reverted.data?.errorName ?? reverted.reason;
      if (name && RATE_LIMIT_PATTERN.test(name)) return { kind: "rateLimit", text: RPC_RATE_LIMIT_MESSAGE, rateLimited: true };
      if (name && customErrors[name]) return { kind: "customRevert", text: customErrors[name], rateLimited: false, name };
      if (name) return { kind: "revert", text: `Transaction reverted: ${name}`, rateLimited: false, name };
    }
    return { kind: "base", text: err.shortMessage || err.message, rateLimited: false };
  }
  if (err instanceof Error) {
    const code = (err as { code?: string }).code;
    const text = code ? `${err.message} (${code})` : err.message;
    const appKey = APP_MESSAGES[err.message];
    if (appKey) return { kind: "app", text, rateLimited: false, name: appKey, code: code ? String(code) : undefined };
    let m = /^Could not read (.+) from BSC Testnet(?:: ([\s\S]*))?$/.exec(err.message);
    if (m) return { kind: "app", text, rateLimited: false, name: "couldNotRead", params: [m[1], m[2] ?? ""], code: code ? String(code) : undefined };
    m = /^(.+) reverted onchain \((0x[0-9a-fA-F]+)\)$/.exec(err.message);
    if (m) return { kind: "app", text, rateLimited: false, name: "revertedOnchain", params: [m[1], m[2]], code: code ? String(code) : undefined };
    return { kind: "unknown", text, rateLimited: false };
  }
  return { kind: "unknown", text: String(err), rateLimited: false };
}

/** Human readable message for wallet, contract and Zama SDK errors. Never mislabels RPC rate limits as reverts. */
export function describeError(err: unknown): string {
  return classifyError(err).text;
}

/** Localized message for a classified error. English is byte-identical to describeError. */
export function formatClassifiedError(c: ClassifiedError, lang: Lang): string {
  if (lang === "en") return c.text;
  const e = APP_I18N[lang].errors;
  switch (c.kind) {
    case "none":
      return e.unknown;
    case "rejected":
      return e.rejected;
    case "rateLimit":
      return e.rateLimit;
    case "customRevert":
      return (c.name && e.custom[c.name]) || c.text;
    case "revert":
      return e.reverted(c.name ?? "");
    case "app": {
      const suffix = c.code ? ` (${c.code})` : "";
      if (c.name === "couldNotRead") {
        const label = e.readLabels[c.params?.[0] ?? ""] ?? c.params?.[0] ?? "";
        return e.couldNotRead(label, c.params?.[1] ?? "") + suffix;
      }
      if (c.name === "revertedOnchain") {
        return e.revertedOnchain(translateTxLabel(c.params?.[0] ?? "", lang), c.params?.[1] ?? "") + suffix;
      }
      const table = e as unknown as Record<string, unknown>;
      const v = c.name ? table[c.name] : undefined;
      return (typeof v === "string" ? v : c.text) + suffix;
    }
    default:
      return c.text;
  }
}

export function describeErrorLocalized(err: unknown, lang: Lang): string {
  return formatClassifiedError(classifyError(err), lang);
}
