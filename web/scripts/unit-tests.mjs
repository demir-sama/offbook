#!/usr/bin/env node
import assert from "node:assert/strict";
import { parseUnits } from "viem";
import {
  parseTokenAmount,
  ltvBps,
  formatBps,
  liquidationPrice,
  maxBorrow,
  maxWithdraw,
} from "../src/lib/math.ts";
import { MAX_LTV_BPS } from "../src/lib/constants.ts";

assert.equal(parseTokenAmount("1"), 1_000_000n);
assert.equal(parseTokenAmount("1.123456"), 1_123_456n);
assert.equal(parseTokenAmount("0"), 0n);
assert.equal(parseTokenAmount("1,000.5"), 1_000_500_000n);
assert.equal(parseTokenAmount("-5"), null, "negative must be rejected");
assert.equal(parseTokenAmount("1.1234567"), null, ">6 decimals must be rejected instead of silently rounding");
assert.equal(parseTokenAmount("abc"), null);
assert.equal(parseTokenAmount("."), null);
assert.equal(parseTokenAmount(""), null);

const oneBnb = parseUnits("1", 6);
const twoBnb = parseUnits("2", 6);
const price600 = 600_000_000n;
assert.equal(ltvBps(twoBnb, parseUnits("600", 6), price600), 50, "2 BNB @ $600 with $600 debt = 50.00% LTV");
assert.equal(formatBps(ltvBps(twoBnb, parseUnits("600", 6), price600)), "50.00%");
assert.equal(ltvBps(oneBnb, parseUnits("450", 6), price600), 75, "1 BNB @ $600 with $450 debt = 75.00% LTV");
assert.equal(formatBps(ltvBps(oneBnb, parseUnits("450", 6), price600)), "75.00%");
assert.equal(ltvBps(oneBnb, parseUnits("480", 6), price600), 80, "1 BNB @ $600 with $480 debt = 80.00% LTV");
assert.equal(ltvBps(oneBnb, 0n, price600), 0);
assert.equal(ltvBps(0n, parseUnits("100", 6), price600), null);

assert.equal(liquidationPrice(twoBnb, parseUnits("800", 6)), 500_000_000n, "$500 liq price for 2 BNB / $800 debt");
assert.equal(maxBorrow(twoBnb, 0n, price600, MAX_LTV_BPS), parseUnits("900", 6), "75% of $1200 = $900");
assert.equal(maxWithdraw(twoBnb, parseUnits("600", 6), price600, MAX_LTV_BPS), 666_666n, "keep LTV <= 75%");
assert.equal(maxWithdraw(twoBnb, 0n, price600, MAX_LTV_BPS), twoBnb);

console.log("ALL 18 WEB MATH REGRESSION TESTS PASSED!");
