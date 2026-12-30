# Testing

All tests below are the project's own tests. OffBook has not been independently audited.

## Summary

| Suite | Location | Result |
| --- | --- | --- |
| Contract tests (Hardhat 3 + FHEVM mock) | [`contracts/test/OffBookVault.test.ts`](../contracts/test/OffBookVault.test.ts) | 35 / 35 passing |
| Web unit & regression tests | [`web/scripts/unit-tests.mjs`](../web/scripts/unit-tests.mjs) | 13 / 13 suites passing |
| Multi-browser route & Web Audio verification | Chromium, WebKit, Firefox (Playwright) | 8 / 8 routes + 404 + audio passing |
| Wallet-connected end-to-end run on live BSC Testnet | [`web/scripts/e2e-wallet.mjs`](../web/scripts/e2e-wallet.mjs) | 23 / 23 steps passing |
| TypeScript typecheck, ESLint, production build | `web/` | passing |

## Continuous integration

[`.github/workflows/ci.yml`](../.github/workflows/ci.yml) runs on every push to `main` and on pull requests:

- **Contracts:** `npm ci`, lint, compile, TypeScript build, `hardhat test`.
- **Web:** `npm ci`, typecheck, lint, math regression tests, production build.

## Contract tests

```bash
cd contracts
npm ci
npx hardhat build
npx hardhat test
```

They cover, among other cases:

- encrypted deposit and borrow, and refusal of borrows above 75% LTV as branchless no-ops;
- LTV boundaries at 74.9%, 75.0% and 75.1%;
- partial repay, over-repay capped by `FHE.min`, safe and unsafe withdrawals;
- that collateral and debt are never made publicly decryptable, and that another account cannot decrypt them;
- blind liquidation checks on healthy and unhealthy positions, settlement with KMS proofs, and request-id checks;
- zero-amount operations and oracle validation.

## Web unit & regression tests

```bash
cd web
npm ci
npx tsx scripts/unit-tests.mjs
```

They cover 13 test suites across:
- token amount parsing (rejecting negative values and more than 6 decimals instead of rounding), LTV calculation and formatting (for example 2 cWBNB at $600 with 600 debt = 50.00%), liquidation price, maximum borrow and maximum withdrawal;
- error classification and EN/ZH localization parity across all UI copy keys;
- Zama SDK handle & decryption normalization helpers;
- Web Audio mobile recovery (reusing healthy `AudioContext`, recreating closed or post-background stalled contexts, 35 ms debounce, and deduplicating queued clicks while unlocking so sounds never double).

## Multi-browser Playwright verification

All 8 main routes (`/`, `/dashboard`, `/app`, `/markets`, `/analytics`, `/docs`, `/security`, `/about`), the custom 404 page, Open Graph metadata (`/og-image.png`), responsive header fit (`360`, `390`, `768`, `1024`, `1280`, `1440`), and the Web Audio click path are verified across headless **Chromium**, **WebKit**, and **Firefox**.

## Wallet-connected end-to-end harness

The harness drives the live `/app` in headless Chromium with an injected EIP-1193 wallet. Signing happens in Node with viem; private keys are never passed into the page. It creates fresh throwaway borrower wallets, funds them from a deployer key, runs the full loan cycle, and then resets the oracle to $600 and sweeps leftover tBNB back.

```bash
cd web
npm ci
npm i -D playwright && npx playwright install chromium

# Provide a funded BSC Testnet key through the environment (never commit it)
DEPLOYER_PRIVATE_KEY=0x... BASE_URL=https://offbook-eight.vercel.app node scripts/e2e-wallet.mjs

# Or point to a KEY=VALUE file containing PRIVATE_KEY=0x...
DEPLOYER_ENV_FILE=/path/to/deployer.env node scripts/e2e-wallet.mjs
```

Optional variables: `MOBILE_SCREENSHOT` (output path, default `./e2e-connected-mobile.png`), `CHROME_PATH` (use a system Chrome instead of Playwright's Chromium), `FUND_TBNB` (default `0.035`).

Steps covered: connect, wrong-network detection and switch, reload persistence, user rejection handling, mint, operator approvals, getting cUSDCMock, mobile layout, invalid inputs, deposit and borrow with double-click protection, private decryption, over-limit borrow no-op, partial repay, unsafe withdraw no-op, over-repay cap, full withdraw, healthy liquidation check, oracle shock and liquidation settlement, oracle reset, and account switch clearing the decrypted session.

## Live transaction evidence

Full loan cycle through the live app on BSC Testnet, 29 December 2026:

| Step | Transaction |
| --- | --- |
| Mint 10 cWBNB | [0x04ef3a3f…df1a](https://testnet.bscscan.com/tx/0x04ef3a3f4326b3f8ea20eb1a2fbfadfeb9700221ef51e44f0db10c8002c8df1a) |
| Approve vault operator (cWBNB) | [0x324a2efa…a7aa](https://testnet.bscscan.com/tx/0x324a2efaae9d4e017c5b6fc3fe6a5585b1aabf67416448e6198cf944fc44a7aa) |
| Approve vault operator (cUSDCMock) | [0x26aaa765…df36](https://testnet.bscscan.com/tx/0x26aaa765ef2a873dba70d507c6a7332b3af19e4aaa8fc8cd59cdd42bdc39df36) |
| Mint USDCMock | [0x731eddc2…2b2](https://testnet.bscscan.com/tx/0x731eddc2e3fb8d0ca9546d84ff49639fb24c41593100f4f0cd44d6ed372be6b2) |
| Approve USDCMock for wrapper | [0xc4d950be…a0ae](https://testnet.bscscan.com/tx/0xc4d950be32b13b27a88bfb90df66d00d1901820b374081ca604f34a6c77ea0ae) |
| Wrap into cUSDCMock | [0x0769fe9e…2740](https://testnet.bscscan.com/tx/0x0769fe9e952b8ccf145e8937c79fe436de5ec95ce841c2913de6f2a527c72740) |
| Deposit 2 cWBNB | [0x758518c3…db3f](https://testnet.bscscan.com/tx/0x758518c3133838743420ef964d9a0e0b80f7da6ff57e92a8d7544fce797cdb3f) |
| Borrow 600 cUSDCMock (50% LTV) | [0x53b5e0c8…751e](https://testnet.bscscan.com/tx/0x53b5e0c88738ca280714c2eeaa3a92798ba4b4d903970514842ff4e0ebe4751e) |
| Over-limit borrow (no-op) | [0x3e73c111…9893](https://testnet.bscscan.com/tx/0x3e73c1110451f1e0cafbfb7300b4517d78ac2e9e989a880998590d628e970893) |
| Partial repay 200 | [0x843e4ce1…bc00](https://testnet.bscscan.com/tx/0x843e4ce1a8c865fe4975086d20ee4ef834c2509f1c6c1c4a1ccd6c998572bc00) |
| Unsafe withdraw (no-op) | [0x5ebcb307…d03f](https://testnet.bscscan.com/tx/0x5ebcb307d645abc6b6162b251b8cc1109b5f49c7f9b76b07e55093067987d03f) |
| Over-repay capped | [0xad454700…8479](https://testnet.bscscan.com/tx/0xad4547000b46c2b0df3a9aa723c8049d5ceff688afe9f4a777547c94dfe68479) |
| Full withdraw | [0x9c1dd989…a68f](https://testnet.bscscan.com/tx/0x9c1dd9893f92ee3ccb1a717ff3ac83d9342a64f2097cd91cd19ea120c779a68f) |
| Open position at 75% LTV (deposit, borrow) | [0x91da23a3…fab](https://testnet.bscscan.com/tx/0x91da23a3115426e70d06ccdd6844569698672ef3a84471bd7afe3812eeb4dfab) · [0x6e46ffe7…122](https://testnet.bscscan.com/tx/0x6e46ffe785a174f9477827d42a404932d3c7b8539aea8d8b1ea0b144b4df5122) |
| Healthy check and settle | [0x8894a479…f680](https://testnet.bscscan.com/tx/0x8894a4792636ec6e1628ffcc9bf17c20891c6f9cd754edda993b0e45adedf680) · [0xc7c7765d…5813](https://testnet.bscscan.com/tx/0xc7c7765ded107da8dc59368b268c7a75055fe795a1f5c0fc2638053a93935813) |
| Oracle −25% | [0x52671a9e…95c2](https://testnet.bscscan.com/tx/0x52671a9e1a2777d2a069c950b78180f0e2485af688d5deb773e862b122e395c2) |
| Unhealthy check and settle | [0x68efade3…9b0e2e](https://testnet.bscscan.com/tx/0x68efade3c9fdd41c97b36cdef8a2e99b352bcca53bff3c2149d22d4e94e09e2e) · [0x37c47ed7…3520f](https://testnet.bscscan.com/tx/0x37c47ed7d9dc43646fe8b21569e6cd5f6110352e8c66f1c57b4429c85a7a3afa) |
| Oracle reset to $600 | [0x1741f685…6a67](https://testnet.bscscan.com/tx/0x1741f685428bd382406a8a214a28c62f28265aa76c438aad3dad47fd5de06a67) |

An earlier live smoke test is recorded in [`contracts/deployments/bscTestnet.smoke.json`](../contracts/deployments/bscTestnet.smoke.json).
