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
import { MAX_LTV_BPS, MAX_UINT64 } from "../src/lib/constants.ts";
import {
  classifyError,
  describeError,
  describeErrorLocalized,
  formatClassifiedError,
  isRpcRateLimitError,
  isUserRejection,
} from "../src/lib/errors.ts";
import { APP_I18N, translateTxLabel } from "../src/lib/app-i18n.ts";
import { I18N } from "../src/lib/i18n.ts";
import { isZeroHandle, toBigint } from "../src/lib/zama.ts";
import { playClick, unlockAudio, installAudioUnlock, _resetAudioEngineForTest } from "../src/lib/sound.ts";

let passed = 0;
function test(name, fn) {
  fn();
  passed += 1;
}

// ---------------------------------------------------------------------------
// 1. Math & amount parsing (18 original + edge cases)
// ---------------------------------------------------------------------------
test("parseTokenAmount valid inputs", () => {
  assert.equal(parseTokenAmount("1"), 1_000_000n);
  assert.equal(parseTokenAmount("1.123456"), 1_123_456n);
  assert.equal(parseTokenAmount("0"), 0n);
  assert.equal(parseTokenAmount("1,000.5"), 1_000_500_000n);
  assert.equal(parseTokenAmount("  2.5  "), 2_500_000n);
});

test("parseTokenAmount rejects invalid / overflowing inputs", () => {
  assert.equal(parseTokenAmount("-5"), null, "negative must be rejected");
  assert.equal(parseTokenAmount("1.1234567"), null, ">6 decimals must be rejected");
  assert.equal(parseTokenAmount("abc"), null);
  assert.equal(parseTokenAmount("."), null);
  assert.equal(parseTokenAmount(""), null);
  assert.equal(parseTokenAmount("18446744073709.551615"), MAX_UINT64, "exact uint64 max allowed");
  assert.equal(parseTokenAmount("18446744073709.551616"), null, "uint64 max + 1 must be rejected");
  assert.equal(parseTokenAmount("999999999999999"), null, "huge amount must be rejected");
});

test("ltvBps and formatBps", () => {
  const oneBnb = parseUnits("1", 6);
  const twoBnb = parseUnits("2", 6);
  const price600 = 600_000_000n;
  assert.equal(ltvBps(twoBnb, parseUnits("600", 6), price600), 50);
  assert.equal(formatBps(ltvBps(twoBnb, parseUnits("600", 6), price600)), "50.00%");
  assert.equal(ltvBps(oneBnb, parseUnits("450", 6), price600), 75);
  assert.equal(formatBps(ltvBps(oneBnb, parseUnits("450", 6), price600)), "75.00%");
  assert.equal(ltvBps(oneBnb, parseUnits("480", 6), price600), 80);
  assert.equal(formatBps(ltvBps(oneBnb, parseUnits("480", 6), price600)), "80.00%");
  assert.equal(ltvBps(oneBnb, 0n, price600), 0);
  assert.equal(ltvBps(0n, parseUnits("100", 6), price600), null);
});

test("liquidationPrice, maxBorrow, maxWithdraw", () => {
  const twoBnb = parseUnits("2", 6);
  const price600 = 600_000_000n;
  assert.equal(liquidationPrice(twoBnb, parseUnits("800", 6)), 500_000_000n);
  assert.equal(liquidationPrice(0n, parseUnits("800", 6)), null);
  assert.equal(liquidationPrice(twoBnb, 0n), 0n);
  assert.equal(maxBorrow(twoBnb, 0n, price600, MAX_LTV_BPS), parseUnits("900", 6));
  assert.equal(maxWithdraw(twoBnb, parseUnits("600", 6), price600, MAX_LTV_BPS), 666_666n);
  assert.equal(maxWithdraw(twoBnb, 0n, price600, MAX_LTV_BPS), twoBnb);
  assert.equal(maxWithdraw(twoBnb, parseUnits("100", 6), 0n, MAX_LTV_BPS), 0n);
});

// ---------------------------------------------------------------------------
// 2. Error classification & bilingual localization (language-independent)
// ---------------------------------------------------------------------------
test("classifyError detects wallet rate limits regardless of language", () => {
  const err = { code: -32005, message: "Request is being rate limited." };
  assert.equal(isRpcRateLimitError(err), true);
  const c = classifyError(err);
  assert.equal(c.kind, "rateLimit");
  assert.equal(c.rateLimited, true);
  assert.equal(formatClassifiedError(c, "en"), describeError(err));
  assert.ok(formatClassifiedError(c, "zh").includes("RPC"));
  assert.notEqual(formatClassifiedError(c, "zh"), formatClassifiedError(c, "en"));
});

test("classifyError detects user rejection (4001) and localizes EN/ZH", () => {
  const err = new Error("User rejected the request (4001)");
  assert.equal(isUserRejection(err), true);
  const c = classifyError(err);
  assert.equal(c.kind, "rejected");
  assert.equal(c.rateLimited, false);
  assert.equal(formatClassifiedError(c, "en"), "Request rejected in wallet.");
  assert.equal(formatClassifiedError(c, "zh"), "请求已在钱包中被拒绝。");
});

test("classifyError localizes wrongChain and accountChanged in EN/ZH", () => {
  const wrongChainErr = new Error("Switch your wallet to BNB Smart Chain Testnet (Chain 97) first");
  const c1 = classifyError(wrongChainErr);
  assert.equal(c1.kind, "app");
  assert.equal(c1.name, "wrongChain");
  assert.equal(formatClassifiedError(c1, "en"), wrongChainErr.message);
  assert.ok(formatClassifiedError(c1, "zh").includes("97"));

  const acctErr = new Error("Wallet account changed during request. Please try again.");
  const c2 = classifyError(acctErr);
  assert.equal(c2.kind, "app");
  assert.equal(c2.name, "accountChanged");
  assert.equal(formatClassifiedError(c2, "en"), acctErr.message);
  assert.ok(formatClassifiedError(c2, "zh").includes("钱包账户"));
});

test("classifyError localizes couldNotRead and revertedOnchain", () => {
  const readErr = new Error("Could not read oracle price from BSC Testnet: timeout");
  assert.ok(describeErrorLocalized(readErr, "zh").includes("预言机价格"));
  const revErr = new Error("Deposit 2.00 cWBNB reverted onchain (0x1234abcd)");
  const zhRev = describeErrorLocalized(revErr, "zh");
  assert.ok(zhRev.includes("存入") && zhRev.includes("0x1234abcd"));
});

// ---------------------------------------------------------------------------
// 3. Bilingual dictionary parity (EN <-> ZH) & tx label translation
// ---------------------------------------------------------------------------
function assertKeyParity(a, b, prefix) {
  const keysA = Object.keys(a).sort();
  const keysB = Object.keys(b).sort();
  assert.deepEqual(keysA, keysB, `Key mismatch at ${prefix}`);
  for (const k of keysA) {
    const va = a[k];
    const vb = b[k];
    assert.equal(typeof va, typeof vb, `Type mismatch at ${prefix}.${k}`);
    if (va && typeof va === "object" && !Array.isArray(va)) {
      if (prefix.endsWith("errors") && k === "readLabels") continue; // EN falls back to key name
      assertKeyParity(va, vb, `${prefix}.${k}`);
    } else if (typeof va === "string") {
      assert.ok(va.trim().length > 0, `Empty EN string at ${prefix}.${k}`);
      assert.ok(vb.trim().length > 0, `Empty ZH string at ${prefix}.${k}`);
    }
  }
}

test("APP_I18N EN/ZH dictionary key parity", () => {
  assertKeyParity(APP_I18N.en, APP_I18N.zh, "APP_I18N");
});

test("I18N EN/ZH dictionary key parity", () => {
  assertKeyParity(I18N.en, I18N.zh, "I18N");
});

test("translateTxLabel handles static and dynamic tx labels in ZH", () => {
  assert.equal(translateTxLabel("Deposit 2.00 cWBNB", "en"), "Deposit 2.00 cWBNB");
  assert.equal(translateTxLabel("Deposit 2.00 cWBNB", "zh"), "存入 2.00 cWBNB");
  assert.equal(translateTxLabel("Borrow 500.00 cUSDCMock", "zh"), "借出 500.00 cUSDCMock");
  assert.equal(translateTxLabel("Repay 100.00 cUSDCMock", "zh"), "偿还 100.00 cUSDCMock");
  assert.equal(translateTxLabel("Withdraw 1.00 cWBNB", "zh"), "提取 1.00 cWBNB");
  assert.equal(translateTxLabel("Settle liquidation check #3", "zh"), "结算清算检查 #3");
  assert.equal(translateTxLabel("Settle #3", "zh"), "结算 #3");
  assert.equal(translateTxLabel("Oracle −10%", "zh"), "预言机 −10%");
  assert.equal(translateTxLabel("Oracle reset ($600)", "zh"), "预言机重置（$600）");
});

// ---------------------------------------------------------------------------
// 4. Zama handle helpers
// ---------------------------------------------------------------------------
test("isZeroHandle and toBigint edge cases", () => {
  assert.equal(isZeroHandle(undefined), true);
  assert.equal(isZeroHandle(null), true);
  assert.equal(isZeroHandle("0x" + "0".repeat(64)), true);
  assert.equal(isZeroHandle("0x" + "0".repeat(63) + "1"), false);
  assert.equal(toBigint(42n), 42n);
  assert.equal(toBigint(100), 100n);
  assert.equal(toBigint("123456"), 123456n);
  assert.equal(toBigint(true), 1n);
  assert.equal(toBigint(false), 0n);
  assert.throws(() => toBigint({}), /Unexpected decrypted value type/);
});

// ---------------------------------------------------------------------------
// 5. Mobile Web Audio recovery & anti-doubling guarantees
// ---------------------------------------------------------------------------
test("sound engine reuses healthy AudioContext, recovers closed/stalled after background, and never doubles queued clicks", () => {
  let created = 0;
  let oscillatorsStarted = 0;
  const instances = [];

  class FakeAudioContext {
    constructor() {
      created += 1;
      this.state = "running";
      this.currentTime = 1.0;
      this.destination = {};
      this.onstatechange = null;
      instances.push(this);
    }
    createBuffer() { return {}; }
    createBufferSource() { return { buffer: null, connect() {}, start() {} }; }
    createOscillator() {
      return {
        type: "sine",
        frequency: { setValueAtTime() {}, exponentialRampToValueAtTime() {} },
        connect() {},
        start() { oscillatorsStarted += 1; },
        stop() {},
      };
    }
    createGain() {
      return {
        gain: { setValueAtTime() {}, exponentialRampToValueAtTime() {} },
        connect() {},
      };
    }
    createBiquadFilter() {
      return {
        type: "bandpass",
        frequency: { setValueAtTime() {} },
        Q: { setValueAtTime() {} },
        connect() {},
      };
    }
    resume() {
      this.state = "running";
      return Promise.resolve();
    }
    close() {
      this.state = "closed";
      return Promise.resolve();
    }
  }

  const origWindow = globalThis.window;
  const origDocument = globalThis.document;
  const origDateNow = Date.now;
  const origPerf = globalThis.performance;
  let fakeNow = origDateNow();
  const docListeners = {};

  globalThis.window = {
    AudioContext: FakeAudioContext,
    setTimeout: globalThis.setTimeout,
    addEventListener() {},
    removeEventListener() {},
  };
  globalThis.document = {
    visibilityState: "visible",
    addEventListener(evt, fn) { docListeners[evt] = fn; },
    removeEventListener(evt) { delete docListeners[evt]; },
  };
  Date.now = () => fakeNow;
  Object.defineProperty(globalThis, "performance", {
    configurable: true,
    value: { now: () => fakeNow },
  });

  try {
    _resetAudioEngineForTest();
    const uninstall = installAudioUnlock();

    // First click creates one AudioContext and starts 2 oscillators (body + tick)
    playClick();
    assert.equal(created, 1);
    assert.equal(oscillatorsStarted, 2);

    // Immediate duplicate click within 35ms debounce must NOT double
    fakeNow += 10;
    playClick();
    assert.equal(oscillatorsStarted, 2, "rapid duplicate click within 35ms must be debounced");

    // Repeated unlockAudio() calls on a healthy context must NOT recreate it
    unlockAudio();
    assert.equal(created, 1, "unlockAudio fast-path must reuse healthy AudioContext");

    // Normal subsequent clicks reuse the SAME healthy AudioContext even if currentTime didn't advance yet
    fakeNow += 400;
    playClick();
    assert.equal(created, 1, "healthy AudioContext must NOT be recreated unnecessarily");
    assert.equal(oscillatorsStarted, 4);

    // Simulate OS closing the AudioContext
    instances[0].state = "closed";
    fakeNow += 100;
    playClick();
    assert.equal(created, 2, "closed AudioContext must be recreated");
    assert.equal(oscillatorsStarted, 6);

    // Simulate returning from background with a zombie stalled AudioContext
    instances[1].currentTime = 5.0;
    fakeNow += 100;
    playClick(); // observes currentTime = 5.0
    assert.equal(created, 2);
    assert.equal(oscillatorsStarted, 8);
    // Tab returns to visible after 1s, clock stayed frozen at 5.0
    docListeners.visibilitychange?.();
    fakeNow += 1000;
    playClick();
    assert.equal(created, 3, "stalled AudioContext after backgrounding must be recreated");
    assert.equal(oscillatorsStarted, 10);

    // Multiple taps while suspended must deduplicate to a single pending UI click (never double!)
    instances[2].state = "suspended";
    instances[2].resume = () => new Promise(() => {}); // stays suspended until unlock
    fakeNow += 100;
    playClick();
    fakeNow += 100;
    playClick();
    assert.equal(oscillatorsStarted, 10, "queued while suspended");
    // Now unlock succeeds on touchend/click
    instances[2].state = "running";
    instances[2].onstatechange?.();
    assert.equal(oscillatorsStarted, 12, "only ONE deduplicated click plays on unlock, never doubled");

    uninstall();
  } finally {
    Date.now = origDateNow;
    Object.defineProperty(globalThis, "performance", { configurable: true, value: origPerf });
    _resetAudioEngineForTest();
    globalThis.window = origWindow;
    globalThis.document = origDocument;
  }
});

console.log(`ALL ${passed} WEB UNIT & REGRESSION TESTS PASSED!`);
