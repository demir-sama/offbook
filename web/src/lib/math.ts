import { formatUnits, parseUnits } from "viem";
import {
  BPS_DENOMINATOR,
  LIQUIDATION_LTV_BPS,
  MAX_UINT64,
  PRICE_SCALE,
  TOKEN_DECIMALS,
} from "./constants";

/** Parse a human token amount (up to 6 decimals). Returns null for empty, negative, >6 decimals, or overflowing input. */
export function parseTokenAmount(input: string): bigint | null {
  const s = input.trim().replace(/,/g, "");
  if (!s || !/^\d*\.?\d*$/.test(s) || s === ".") return null;
  const dotIdx = s.indexOf(".");
  if (dotIdx !== -1 && s.length - dotIdx - 1 > TOKEN_DECIMALS) return null;
  try {
    const v = parseUnits(s, TOKEN_DECIMALS);
    if (v < 0n || v > MAX_UINT64) return null;
    return v;
  } catch {
    return null;
  }
}

export function formatToken(v: bigint | null | undefined, maxFrac = 4): string {
  if (v === null || v === undefined) return "—";
  const n = Number(formatUnits(v, TOKEN_DECIMALS));
  return n.toLocaleString("en-US", { maximumFractionDigits: maxFrac, minimumFractionDigits: 2 });
}

export function formatUsdPrice(price: bigint | null | undefined): string {
  if (price === null || price === undefined) return "—";
  const n = Number(formatUnits(price, 6));
  return "$" + n.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

/**
 * LTV as a percentage (0-100+, 2 decimals, e.g. 75.00 for 75%), mirroring the vault comparison:
 *   debt * PRICE_SCALE * BPS  ?  collateral * price * LTV_BPS
 * Returns null when collateral value is zero (undefined LTV). Debt 0 => 0.
 */
export function ltvBps(collateral: bigint, debt: bigint, price: bigint): number | null {
  if (debt === 0n) return 0;
  const collateralValue = collateral * price;
  if (collateralValue === 0n) return null;
  return Number((debt * PRICE_SCALE * BPS_DENOMINATOR) / collateralValue) / 100;
}

/** Price (6 decimals) at which LTV reaches the 80% liquidation threshold. Null if no debt or no collateral. */
export function liquidationPrice(collateral: bigint, debt: bigint): bigint | null {
  if (debt === 0n) return 0n;
  if (collateral === 0n) return null;
  return (debt * PRICE_SCALE * BPS_DENOMINATOR) / (collateral * LIQUIDATION_LTV_BPS);
}

/** Max additional cUSDCMock borrowable at 75% LTV (floored, never negative). */
export function maxBorrow(collateral: bigint, debt: bigint, price: bigint, maxLtvBps: bigint): bigint {
  const cap = (collateral * price * maxLtvBps) / (PRICE_SCALE * BPS_DENOMINATOR);
  return cap > debt ? cap - debt : 0n;
}

/** Max cWBNB withdrawable while keeping LTV <= 75%. */
export function maxWithdraw(collateral: bigint, debt: bigint, price: bigint, maxLtvBps: bigint): bigint {
  if (debt === 0n) return collateral;
  if (price === 0n) return 0n;
  const required = (debt * PRICE_SCALE * BPS_DENOMINATOR + price * maxLtvBps - 1n) / (price * maxLtvBps);
  return collateral > required ? collateral - required : 0n;
}

export function formatBps(ltvPercent: number | null): string {
  if (ltvPercent === null) return "—";
  if (!Number.isFinite(ltvPercent)) return "∞";
  return ltvPercent.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + "%";
}

export function shortHex(h: string | undefined | null, head = 8, tail = 6): string {
  if (!h) return "—";
  if (h.length <= head + tail + 2) return h;
  return `${h.slice(0, head + 2)}…${h.slice(-tail)}`;
}

export function shortAddress(a: string | undefined | null): string {
  return shortHex(a, 6, 4);
}
