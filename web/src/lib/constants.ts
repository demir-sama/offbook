/** Mirrors OffBookVault.sol constants exactly. */
export const MAX_LTV_BPS = 7500n;
export const LIQUIDATION_LTV_BPS = 8000n;
export const BPS_DENOMINATOR = 10_000n;
export const PRICE_SCALE = 1_000_000n;
export const TOKEN_DECIMALS = 6;
export const ORACLE_DECIMALS = 6;

/** CWBNB.MAX_FAUCET_MINT = 1,000 cWBNB. */
export const FAUCET_MINT_AMOUNT = 10_000_000n; // 10 cWBNB
export const MAX_UINT64 = (1n << 64n) - 1n;
export const MAX_UINT48 = (1n << 48n) - 1n;

/** Operator approval lifetime: 30 days. */
export const OPERATOR_DURATION_SECONDS = 30 * 24 * 60 * 60;

export const ZERO_HANDLE = "0x0000000000000000000000000000000000000000000000000000000000000000" as const;
