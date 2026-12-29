#!/usr/bin/env node
/**
 * OffBook Full Wallet-Connected E2E Harness (BSC Testnet 97)
 *
 * Injects an EIP-1193 + EIP-6963 provider into Playwright Chromium via exposeFunction.
 * All signing happens strictly in Node with viem; private keys are NEVER passed to page JS.
 *
 * Usage:
 *   BASE_URL=https://offbook-eight.vercel.app node web/scripts/e2e-wallet.mjs
 *
 * Requires a funded BSC Testnet key: set DEPLOYER_PRIVATE_KEY, or point DEPLOYER_ENV_FILE at a
 * KEY=VALUE file that contains PRIVATE_KEY=0x... (or DEPLOYER_PRIVATE_KEY=0x...).
 *
 * Optional:
 *   BASE_URL           app to test (default https://offbook-eight.vercel.app)
 *   MOBILE_SCREENSHOT  where to save the connected mobile screenshot (default ./e2e-connected-mobile.png)
 *   CHROME_PATH        Chrome/Chromium binary (default: Playwright's bundled Chromium)
 *   FUND_TBNB          tBNB sent to the fresh test borrower (default 0.035)
 *
 * Needs Playwright: `npm i -D playwright` (or `npx playwright install chromium`) in web/.
 */
import fs from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import {
  createPublicClient,
  createWalletClient,
  http,
  parseEther,
  formatEther,
} from "viem";
import { privateKeyToAccount, generatePrivateKey } from "viem/accounts";
import { bscTestnet } from "viem/chains";

async function loadChromium() {
  try {
    return (await import("playwright")).chromium;
  } catch {
    try {
      return createRequire(import.meta.url)("playwright").chromium;
    } catch {
      throw new Error("Playwright is not installed. Run `npm i -D playwright && npx playwright install chromium` in web/.");
    }
  }
}
const chromium = await loadChromium();

const BASE_URL = (process.env.BASE_URL || "https://offbook-eight.vercel.app").replace(/\/$/, "");
const RPC_URL = BASE_URL + "/api/rpc";
const ORACLE_ADDR = "0xc92bd02c2DB249B701ABB842f6E797263EDB587c";
const SCREENSHOT_PATH = path.resolve(process.env.MOBILE_SCREENSHOT || "e2e-connected-mobile.png");
const FUND_TBNB = process.env.FUND_TBNB || "0.035";

function loadDeployerKey() {
  if (process.env.DEPLOYER_PRIVATE_KEY) {
    const k = process.env.DEPLOYER_PRIVATE_KEY.trim();
    return k.startsWith("0x") ? k : "0x" + k;
  }
  const envFile = process.env.DEPLOYER_ENV_FILE;
  if (!envFile) {
    throw new Error("Set DEPLOYER_PRIVATE_KEY or DEPLOYER_ENV_FILE to a funded BSC Testnet key.");
  }
  const text = fs.readFileSync(envFile, "utf8");
  const m = text.match(/(?:PRIVATE_KEY|DEPLOYER_PRIVATE_KEY)\s*=\s*["']?(0x?[0-9a-fA-F]{64})["']?/);
  if (!m) throw new Error("Deployer key not found in " + envFile);
  return m[1].startsWith("0x") ? m[1] : "0x" + m[1];
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const publicClient = createPublicClient({
  chain: bscTestnet,
  transport: http(RPC_URL, { retryCount: 3, retryDelay: 500 }),
});

const deployerAcct = privateKeyToAccount(loadDeployerKey());
const deployerWallet = createWalletClient({
  account: deployerAcct,
  chain: bscTestnet,
  transport: http(RPC_URL),
});

// Fresh ephemeral borrower wallets (never persisted)
const borrower1Acct = privateKeyToAccount(generatePrivateKey());
const borrower2Acct = privateKeyToAccount(generatePrivateKey());

const steps = [];
function logStep(name, pass, detail = {}) {
  steps.push({ name, pass, detail });
  console.log((pass ? "PASS" : "FAIL") + " | " + name + " | " + JSON.stringify(detail));
}

async function rpcPost(method, params = []) {
  const res = await fetch(RPC_URL, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }),
  });
  const data = await res.json();
  if (data.error) throw new Error(data.error.message || JSON.stringify(data.error));
  return data.result;
}

async function resetOracleIfNeeded() {
  try {
    const oracleAbi = [
      { type: "function", name: "getPrice", inputs: [], outputs: [{ name: "price", type: "uint64" }, { name: "decimals", type: "uint8" }], stateMutability: "view" },
      { type: "function", name: "resetPrice", inputs: [], outputs: [], stateMutability: "nonpayable" },
    ];
    const [price] = await publicClient.readContract({ address: ORACLE_ADDR, abi: oracleAbi, functionName: "getPrice" });
    if (price !== 600_000_000n) {
      const hash = await deployerWallet.writeContract({
        address: ORACLE_ADDR,
        abi: oracleAbi,
        functionName: "resetPrice",
        gas: 120_000n,
      });
      await publicClient.waitForTransactionReceipt({ hash });
      console.log("CLEANUP: Reset oracle back to $600 tx=" + hash);
    }
  } catch (e) {
    console.error("CLEANUP ORACLE ERROR:", e.message);
  }
}

async function sweepBack(acct) {
  try {
    const bal = await publicClient.getBalance({ address: acct.address });
    const gasPrice = ((await publicClient.getGasPrice()) * 12n) / 10n;
    const fee = gasPrice * 21_000n;
    if (bal <= fee + 10_000_000_000_000n) return;
    const sendVal = bal - fee;
    const wc = createWalletClient({ account: acct, chain: bscTestnet, transport: http(RPC_URL) });
    const hash = await wc.sendTransaction({
      to: deployerAcct.address,
      value: sendVal,
      gas: 21_000n,
      gasPrice,
    });
    await publicClient.waitForTransactionReceipt({ hash });
    console.log("CLEANUP: Swept " + formatEther(sendVal) + " tBNB back to deployer tx=" + hash);
  } catch (e) {
    console.error("CLEANUP SWEEP ERROR:", e.message);
  }
}

async function main() {
  const startBal = await publicClient.getBalance({ address: deployerAcct.address });
  console.log("Deployer:", deployerAcct.address, "Start tBNB:", formatEther(startBal));
  console.log("Borrower1:", borrower1Acct.address);
  console.log("Borrower2:", borrower2Acct.address);

  const fundHash = await deployerWallet.sendTransaction({
    to: borrower1Acct.address,
    value: parseEther(FUND_TBNB),
    gas: 21_000n,
  });
  await publicClient.waitForTransactionReceipt({ hash: fundHash });
  logStep("Fund Borrower1 (" + FUND_TBNB + " tBNB)", true, { tx: fundHash });

  const accounts = { b1: borrower1Acct, b2: borrower2Acct };
  let activeKey = "b1";
  let chainIdHex = "0x61";
  let rejectNextSign = false;
  const sentTxHashes = [];
  const getActiveAcct = () => accounts[activeKey];

  const browser = await chromium.launch({
    ...(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {}),
    headless: true,
    args: ["--no-sandbox", "--disable-gpu", "--disable-dev-shm-usage"],
  });

  try {
    const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const page = await context.newPage();

    const pageErrors = [];
    const consoleErrors = [];
    page.on("pageerror", (e) => pageErrors.push(e.message));
    page.on("console", (m) => {
      if (m.type() === "error") consoleErrors.push(m.text().slice(0, 220));
    });

    await page.exposeFunction("__offbookWalletRpc", async (method, params = []) => {
      const acct = getActiveAcct();
      if (method === "eth_requestAccounts" || method === "eth_accounts") {
        return [acct.address];
      }
      if (method === "eth_chainId") return chainIdHex;
      if (method === "net_version") return String(parseInt(chainIdHex, 16));
      if (method === "wallet_switchEthereumChain" || method === "wallet_addEthereumChain") {
        const target = params?.[0]?.chainId;
        if (target) chainIdHex = target.toLowerCase();
        return null;
      }
      if (method === "wallet_revokePermissions" || method === "wallet_requestPermissions") {
        return [{ parentCapability: "eth_accounts" }];
      }
      if (method === "eth_sendTransaction") {
        if (rejectNextSign) {
          rejectNextSign = false;
          throw { code: 4001, message: "User rejected the request." };
        }
        const tx = params[0] || {};
        const wc = createWalletClient({ account: acct, chain: bscTestnet, transport: http(RPC_URL) });
        const nonce = tx.nonce !== undefined
          ? Number(BigInt(tx.nonce))
          : await publicClient.getTransactionCount({ address: acct.address, blockTag: "pending" });
        const gasPrice = tx.gasPrice ? BigInt(tx.gasPrice) : ((await publicClient.getGasPrice()) * 115n) / 100n;
        const gas = tx.gas ? BigInt(tx.gas) : 1_500_000n;
        const hash = await wc.sendTransaction({
          to: tx.to,
          data: tx.data,
          value: tx.value ? BigInt(tx.value) : 0n,
          gas,
          gasPrice,
          nonce,
        });
        sentTxHashes.push(hash);
        return hash;
      }
      if (method === "personal_sign") {
        if (rejectNextSign) {
          rejectNextSign = false;
          throw { code: 4001, message: "User rejected the request." };
        }
        const msg = params[0];
        const raw = typeof msg === "string" && msg.startsWith("0x") ? { raw: msg } : msg;
        return await acct.signMessage({ message: raw });
      }
      if (method === "eth_signTypedData_v4" || method === "eth_signTypedData") {
        if (rejectNextSign) {
          rejectNextSign = false;
          throw { code: 4001, message: "User rejected the request." };
        }
        const payload = typeof params[1] === "string" ? JSON.parse(params[1]) : params[1];
        const { domain, types, primaryType, message } = payload;
        const cleanTypes = { ...types };
        delete cleanTypes.EIP712Domain;
        return await acct.signTypedData({ domain, types: cleanTypes, primaryType, message });
      }
      return await rpcPost(method, params);
    });

    await page.addInitScript(() => {
      const listeners = new Map();
      const emit = (ev, data) => {
        (listeners.get(ev) || []).forEach((fn) => {
          try { fn(data); } catch {}
        });
      };
      const provider = {
        isMetaMask: true,
        isOffBookTestWallet: true,
        request: async ({ method, params }) => {
          const res = await window.__offbookWalletRpc(method, params || []);
          if (method === "wallet_switchEthereumChain" && params?.[0]?.chainId) {
            emit("chainChanged", params[0].chainId);
          }
          return res;
        },
        on: (ev, fn) => {
          if (!listeners.has(ev)) listeners.set(ev, new Set());
          listeners.get(ev).add(fn);
        },
        removeListener: (ev, fn) => {
          listeners.get(ev)?.delete(fn);
        },
        emit,
      };
      window.ethereum = provider;
      window.__offbookEmit = emit;
      const announce = () => {
        window.dispatchEvent(new CustomEvent("eip6963:announceProvider", {
          detail: Object.freeze({
            info: {
              uuid: "offbook-e2e-wallet-0001",
              name: "MetaMask",
              icon: "data:image/svg+xml,<svg xmlns='http://www.w3.org/2000/svg'/>",
              rdns: "io.metamask",
            },
            provider,
          }),
        }));
      };
      window.addEventListener("eip6963:requestProvider", announce);
      announce();
    });

    async function openTab(name) {
      await page.locator("button[role='tab']", { hasText: name }).click();
      await sleep(350);
    }

    // 1. Open /app & Connect Wallet
    await page.goto(BASE_URL + "/app", { waitUntil: "domcontentloaded" });
    await page.waitForSelector("header", { timeout: 15_000 });
    await sleep(1200);
    const shortB1 = borrower1Acct.address.slice(0, 8).toLowerCase();
    let headerText = (await page.locator("header").first().innerText()).toLowerCase();
    if (!headerText.includes(shortB1)) {
      const connectBtn = page.locator("header").first().locator("button", { hasText: /Connect|连接/i }).first();
      await connectBtn.click();
      await sleep(350);
      await page.locator("[role='dialog'] button", { hasText: /MetaMask|Browser Wallet|Injected/i }).first().click();
      await sleep(1800);
      headerText = (await page.locator("header").first().innerText()).toLowerCase();
    }
    logStep("Connect Wallet via UI", headerText.includes(shortB1), { addr: borrower1Acct.address });

    // 2. Wrong Network Detection & Switch
    chainIdHex = "0x1";
    await page.evaluate(() => window.__offbookEmit("chainChanged", "0x1"));
    await sleep(600);
    const switchBtn = page.locator("header").first().locator("button", { hasText: /Switch|97|BSC/i }).first();
    const sawWrongChain = await switchBtn.isVisible().catch(() => false);
    if (sawWrongChain) {
      await switchBtn.click();
      await sleep(600);
    }
    chainIdHex = "0x61";
    await page.evaluate(() => window.__offbookEmit("chainChanged", "0x61"));
    await sleep(600);
    logStep("Wrong Network Detection & Switch", sawWrongChain, { sawWrongChain, chainIdHex });

    // 3. Reload while connected
    await page.reload({ waitUntil: "domcontentloaded" });
    await sleep(1800);
    const headerAfterReload = (await page.locator("header").first().innerText()).toLowerCase();
    logStep("Reload While Connected", headerAfterReload.includes(shortB1), { persisted: headerAfterReload.includes(shortB1) });

    // 4. User Rejection on Mint 10 cWBNB
    rejectNextSign = true;
    await page.locator("button", { hasText: /Mint 10 cWBNB/i }).click();
    await sleep(2500);
    const rejectBody = await page.locator("main").innerText();
    logStep("User Rejection Handling", /reject|cancel|declin/i.test(rejectBody), { sawRejectMsg: /reject|cancel|declin/i.test(rejectBody) });

    // 5. Mint 10 cWBNB
    const txBeforeMint = sentTxHashes.length;
    await page.locator("button", { hasText: /Mint 10 cWBNB/i }).click();
    await page.waitForFunction(() => /Minted 10 test cWBNB/i.test(document.body.innerText), null, { timeout: 60_000 });
    logStep("Mint 10 cWBNB", sentTxHashes.length > txBeforeMint, { txs: sentTxHashes.slice(txBeforeMint) });

    // 6. Approve Vault Operator (2 sequential txs)
    const txBeforeOp = sentTxHashes.length;
    const opBtn = page.locator("button", { hasText: /Approve Vault Operator/i });
    if (await opBtn.isVisible().catch(() => false)) {
      await opBtn.click();
      await page.waitForFunction(() => /Vault approved as operator/i.test(document.body.innerText), null, { timeout: 90_000 });
    }
    logStep("Approve Vault Operator (cWBNB + cUSDCMock)", sentTxHashes.length > txBeforeOp, { txs: sentTxHashes.slice(txBeforeOp) });

    // 7. Get 1,000 cUSDCMock (3 sequential txs: mint, approve, wrap)
    const txBeforeUsdc = sentTxHashes.length;
    await page.locator("button", { hasText: /Get 1,000 cUSDCMock/i }).click();
    await page.waitForFunction(() => /Shielded 1,000 USDCMock into cUSDCMock/i.test(document.body.innerText), null, { timeout: 120_000 });
    logStep("Get 1,000 cUSDCMock (mint+approve+wrap)", sentTxHashes.length >= txBeforeUsdc + 3, { txs: sentTxHashes.slice(txBeforeUsdc) });

    // 8. Connected /app Mobile Layout at 360px & 390px + screenshot
    await page.setViewportSize({ width: 360, height: 800 });
    await sleep(400);
    const m360 = await page.evaluate(() => ({
      overflow: document.documentElement.scrollWidth - window.innerWidth,
      headerRight: Math.round(Math.max(...Array.from(document.querySelector("header").querySelectorAll("a, button")).map((e) => e.getBoundingClientRect().right)) - window.innerWidth),
    }));
    await page.setViewportSize({ width: 390, height: 844 });
    await sleep(400);
    const m390 = await page.evaluate(() => ({
      overflow: document.documentElement.scrollWidth - window.innerWidth,
      headerRight: Math.round(Math.max(...Array.from(document.querySelector("header").querySelectorAll("a, button")).map((e) => e.getBoundingClientRect().right)) - window.innerWidth),
    }));
    await page.screenshot({ path: SCREENSHOT_PATH, fullPage: false });
    logStep("Connected /app Mobile Layout (360px & 390px)", m360.overflow <= 0 && m390.overflow <= 0 && m360.headerRight <= 1 && m390.headerRight <= 1, {
      m360, m390, screenshot: SCREENSHOT_PATH,
    });
    await page.setViewportSize({ width: 1440, height: 900 });
    await sleep(300);

    // 9. Invalid inputs (negative, >6 decimals, zero)
    await openTab("Deposit & Borrow");
    const depInput = page.locator("input").nth(0);
    const borInput = page.locator("input").nth(1);
    await depInput.fill("-5");
    await sleep(150);
    const negInvalid = /valid amount/i.test(await page.locator("main").innerText());
    await depInput.fill("1.1234567");
    await sleep(150);
    const decInvalid = /valid amount/i.test(await page.locator("main").innerText());
    await depInput.fill("0");
    await sleep(150);
    const zeroDisabled = await page.locator("button:not([role='tab'])", { hasText: /Deposit/i }).first().isDisabled();
    logStep("Invalid Inputs (negative, >6 decimals, zero)", negInvalid && decInvalid && zeroDisabled, { negInvalid, decInvalid, zeroDisabled });

    // 10. Deposit 2 cWBNB + Borrow 600 cUSDCMock (50.00% LTV) + double-click test
    await depInput.fill("2");
    await borInput.fill("600");
    await sleep(300);
    const projLtvText = await page.evaluate(() => {
      const m = document.body.innerText.match(/Projected LTV\s*\n([^\n]+)/i);
      return m ? m[1].trim() : "not-found";
    });
    const txBeforeDepBor = sentTxHashes.length;
    const depBtn = page.locator("button:not([role='tab'])", { hasText: /Deposit & Borrow|Deposit/i }).first();
    // Rapid double-click to verify busyRef guard prevents duplicate txs
    await depBtn.dblclick();
    await page.waitForFunction(() => /Deposit & borrow confirmed|Borrow confirmed/i.test(document.body.innerText), null, { timeout: 150_000 });
    const depBorTxs = sentTxHashes.slice(txBeforeDepBor);
    logStep("Deposit 2 cWBNB + Borrow 600 cUSDCMock (double-click safe)", depBorTxs.length === 2 && projLtvText === "50.00%", {
      projLtvText, txCount: depBorTxs.length, txs: depBorTxs,
    });

    // 11. Decrypt Private Balances & assert exact values (2.00 cWBNB, 600.00 cUSDCMock, 50.00% LTV)
    await openTab("Split Dashboard");
    await sleep(500);
    const decryptBtn = page.locator("button", { hasText: /Decrypt|Refresh Decrypted/i }).first();
    if (await decryptBtn.isVisible().catch(() => false)) {
      await decryptBtn.click();
      await page.waitForFunction(() => /Decrypted · session only/i.test(document.body.innerText), null, { timeout: 90_000 });
      await sleep(1000);
    }
    const dashText = await page.locator("main").innerText();
    const ltvMatch = dashText.match(/Current LTV\s*\n([^\n]+)/i);
    const colOk = /2\.00\s*cWBNB/.test(dashText);
    const debtOk = /600\.00\s*cUSDCMock/.test(dashText);
    const ltvDisplayed = ltvMatch ? ltvMatch[1].trim() : "not-found";
    logStep("Decrypt Private Balances (2.00 cWBNB, 600.00 cUSDCMock, 50.00% LTV)", colOk && debtOk && ltvDisplayed === "50.00%", {
      colOk, debtOk, ltvDisplayed,
    });

    // 12. Over-limit Borrow (500 more -> 1100 > 900 max -> branchless 0 no-op)
    await openTab("Deposit & Borrow");
    await page.locator("input").nth(0).fill("");
    await page.locator("input").nth(1).fill("500");
    await sleep(200);
    const txBeforeOver = sentTxHashes.length;
    await page.locator("button", { hasText: /Borrow only/i }).click();
    await page.waitForFunction(() => /did not increase|0 no-op/i.test(document.body.innerText), null, { timeout: 120_000 });
    logStep("Over-limit Borrow (branchless 0 no-op)", sentTxHashes.length > txBeforeOver, { txs: sentTxHashes.slice(txBeforeOver) });

    // 13. Repay & Withdraw cycle
    await openTab("Repay & Withdraw");
    const repayIn = page.locator("input").nth(0);
    const withdrawIn = page.locator("input").nth(1);

    // 13-pre. Verify RepayWithdraw invalid inputs (-5, >6 decimals) show crimson error notice
    await repayIn.fill("-5");
    await sleep(150);
    const repayNegInvalid = /valid amount/i.test(await page.locator("main").innerText());
    await withdrawIn.fill("1.1234567");
    await sleep(150);
    const withdrawDecInvalid = /valid amount/i.test(await page.locator("main").innerText());
    logStep("RepayWithdraw Invalid Input Notices (-5 & >6 decimals)", repayNegInvalid && withdrawDecInvalid, { repayNegInvalid, withdrawDecInvalid });
    await withdrawIn.fill("");

    // 13a. Partial repay 200 (600 -> 400)
    await repayIn.fill("200");
    const txBeforeRepay1 = sentTxHashes.length;
    await page.locator("button", { hasText: /^Repay$/i }).click();
    await page.waitForFunction(() => /Repay confirmed/i.test(document.body.innerText), null, { timeout: 120_000 });
    logStep("Partial Repay 200 cUSDCMock (debt 600->400)", sentTxHashes.length > txBeforeRepay1, { txs: sentTxHashes.slice(txBeforeRepay1) });

    // 13b. Unsafe withdraw 1.5 cWBNB (branchless 0 no-op)
    await withdrawIn.fill("1.5");
    const txBeforeUnsafeW = sentTxHashes.length;
    await page.locator("button", { hasText: /^Withdraw$/i }).click();
    await page.waitForFunction(() => /did not change|0 no-op/i.test(document.body.innerText), null, { timeout: 120_000 });
    logStep("Unsafe Withdraw 1.5 cWBNB (branchless 0 no-op)", sentTxHashes.length > txBeforeUnsafeW, { txs: sentTxHashes.slice(txBeforeUnsafeW) });

    // 13c. Over-repay 500 cUSDCMock (capped at 400 -> debt 0)
    await repayIn.fill("500");
    const txBeforeOverRepay = sentTxHashes.length;
    await page.locator("button", { hasText: /^Repay$/i }).click();
    await page.waitForFunction(() => /Repay confirmed/i.test(document.body.innerText), null, { timeout: 120_000 });
    const overRepayText = await page.locator("main").innerText();
    logStep("Over-Repay 500 cUSDCMock (FHE.min cap -> debt 0)", sentTxHashes.length > txBeforeOverRepay && /FHE\.min|Remaining debt: 0\.00/i.test(overRepayText), { txs: sentTxHashes.slice(txBeforeOverRepay), cappedMsg: /FHE\.min/i.test(overRepayText) });

    // 13d. Full withdraw 2 cWBNB
    await withdrawIn.fill("2");
    const txBeforeFullW = sentTxHashes.length;
    await page.locator("button", { hasText: /^Withdraw$/i }).click();
    await page.waitForFunction(() => /Withdraw confirmed/i.test(document.body.innerText), null, { timeout: 120_000 });
    logStep("Full Withdraw 2 cWBNB", sentTxHashes.length > txBeforeFullW, { txs: sentTxHashes.slice(txBeforeFullW) });

    // 14. Open Position #2 (1 cWBNB, 450 cUSDCMock = 75.00% LTV)
    await openTab("Deposit & Borrow");
    await page.locator("input").nth(0).fill("1");
    await page.locator("input").nth(1).fill("450");
    const txBeforePos2 = sentTxHashes.length;
    await page.locator("button:not([role='tab'])", { hasText: /Deposit & Borrow|Deposit/i }).first().click();
    await page.waitForFunction(() => /Deposit & borrow confirmed|Borrow confirmed/i.test(document.body.innerText), null, { timeout: 150_000 });
    logStep("Open Position #2 (1 cWBNB, 450 cUSDCMock = 75% LTV)", sentTxHashes.length >= txBeforePos2 + 2, { txs: sentTxHashes.slice(txBeforePos2) });

    // 15. Blind Liquidation Healthy Check at $600 (false, unlocked)
    await openTab("Blind Liquidation");
    const txBeforeCheck1 = sentTxHashes.length;
    await page.locator("button", { hasText: /Run Blind Liquidation Check/i }).click();
    await page.waitForFunction(() => /healthy|unlocked|clearIsLiquidatable.*false/i.test(document.body.innerText), null, { timeout: 150_000 });
    logStep("Blind Liquidation Healthy Check (75% LTV -> false, unlocked)", sentTxHashes.length >= txBeforeCheck1 + 2, { txs: sentTxHashes.slice(txBeforeCheck1) });

    // 16. Oracle Shock -25% ($450) + Unhealthy Blind Liquidation (true, settled)
    const txBeforeShock = sentTxHashes.length;
    await page.locator("button", { hasText: /−25%|-25%/i }).click();
    await sleep(6000);
    await page.locator("button", { hasText: /Run Blind Liquidation Check/i }).click();
    await page.waitForFunction(() => /Liquidated|seized/i.test(document.body.innerText), null, { timeout: 150_000 });
    logStep("Oracle Shock -25% + Unhealthy Blind Liquidation (true, settled)", sentTxHashes.length >= txBeforeShock + 3, { txs: sentTxHashes.slice(txBeforeShock) });

    // 17. Reset Oracle to $600 via UI
    const txBeforeReset = sentTxHashes.length;
    await page.locator("button", { hasText: /Reset \(\$600\)/i }).click();
    await sleep(6000);
    logStep("Reset Oracle to $600 via UI", sentTxHashes.length > txBeforeReset, { txs: sentTxHashes.slice(txBeforeReset) });

    // 18. Account Switch to Borrower2 -> verify session cleared
    activeKey = "b2";
    await page.evaluate((addr) => window.__offbookEmit("accountsChanged", [addr]), borrower2Acct.address);
    await sleep(1000);
    await openTab("Split Dashboard");
    const b2Text = await page.locator("main").innerText();
    const sessionCleared = !/Decrypted · session only/i.test(b2Text);
    logStep("Account Switch Clears Decrypted Session", sessionCleared, { sessionCleared });

    console.log("\n=== PAGE ERRORS ===", pageErrors.length, pageErrors.slice(0, 5));
    console.log("=== CONSOLE ERRORS ===", consoleErrors.length, consoleErrors.slice(0, 5));
    const passed = steps.filter((s) => s.pass).length;
    console.log("=== E2E SUMMARY: " + passed + "/" + steps.length + " PASSED ===");
  } finally {
    if (steps.length < 18) {
      try {
        console.log("=== MAIN TEXT AT EXIT ===\n" + (await page.locator("main").innerText()).slice(0, 1500));
        console.log("=== CONSOLE ERRORS AT EXIT ===", consoleErrors.slice(-10));
      } catch {}
    }
    await browser.close();
    await resetOracleIfNeeded();
    await sweepBack(borrower1Acct);
    await sweepBack(borrower2Acct);
    const endBal = await publicClient.getBalance({ address: deployerAcct.address });
    console.log("Deployer End tBNB:", formatEther(endBal), "(spent:", formatEther(startBal - endBal), "tBNB)");
  }
}

main().catch((e) => { console.error("FATAL E2E ERROR:", e); process.exit(1); });
