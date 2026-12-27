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

/** Human readable message for wallet, contract and Zama SDK errors. */
export function describeError(err: unknown): string {
  if (!err) return "Unknown error";
  if (isUserRejection(err)) return "Request rejected in wallet.";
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
