# OffBook

**Self-custodial borrowing on BNB Chain where your collateral, debt, LTV and liquidation price stay encrypted onchain with Zama FHE, so liquidation hunters can't see you and you never give up custody.**

BNB Chain Privacy Hackathon · Zama "Confidential Onchain Finance" track · Built by **Daniel Ocheli** ([@demir-sama](https://github.com/demir-sama))

- **Live demo:** [https://offbook-eight.vercel.app](https://offbook-eight.vercel.app)
- **Network:** BNB Smart Chain Testnet (chain id 97)
- **Stack:** Zama FHEVM (`@fhevm/solidity` 0.14.9), OpenZeppelin Confidential Contracts ERC-7984 (0.5.3), Hardhat 3, Next.js 16, viem, wagmi, `@zama-fhe/sdk` 3.10.0

## The problem

On transparent lending markets every position is public. Bots and MEV searchers index collateral, debt and liquidation prices, then push the oracle-visible price or race to liquidate positions sitting near the edge ("liquidation hunting"). Borrowers who want privacy today usually hand funds to a custodian or an offchain venue.

**OffBook** keeps the lending logic onchain and self-custodial, but stores each position as FHE ciphertext. Solvency (`collateral × price × maxLTV ≥ debt`) and liquidation are computed directly on encrypted state. Public trackers and AI bots see ciphertext handles only: zero size, zero LTV, zero distance-to-liquidation. A liquidation check reveals exactly one boolean, and only once the check is requested.

## How it works

```mermaid
flowchart LR
  subgraph Browser["Borrower browser"]
    UI["OffBook Next.js UI"]
    SDK["@zama-fhe/sdk<br/>encrypt inputs · EIP-712 user decryption"]
    UI <--> SDK
  end

  subgraph BSC["BNB Smart Chain Testnet (97)"]
    CWBNB["CWBNB (ERC-7984)<br/>test collateral, 6 decimals"]
    CUSDC["cUSDCMock (ERC-7984)<br/>debt asset, 6 decimals"]
    ORACLE["TestnetDemoOracle<br/>BNB/USD, 6 decimals"]
    VAULT["OffBookVault<br/>encrypted collateral + debt per borrower<br/>branchless FHE.select LTV guards"]
    CWBNB -- "confidentialTransferFrom" --> VAULT
    VAULT -- "cUSDCMock payout / repay" --> CUSDC
    ORACLE -- "getPrice()" --> VAULT
  end

  subgraph Zama["Zama Protocol"]
    COPROC["FHEVM coprocessor<br/>FHEVMExecutor + ACL"]
    RELAYER["Zama Relayer<br/>relayer.testnet.zama.org"]
    KMS["KMS<br/>public decryption + proof"]
    RELAYER <--> KMS
  end

  API["Next.js API routes<br/>/api/rpc · /api/activity · /api/health"]

  UI -- "encrypted deposit / borrow / repay / withdraw" --> VAULT
  UI -- "read handles, pending checks" --> API
  API -- "multi-RPC failover" --> BSC
  VAULT <-- "FHE ops on ciphertext" --> COPROC
  SDK <-- "input proofs · user decryption (permit)" --> RELAYER
  UI -- "checkLiquidation → flag handle" --> VAULT
  UI -- "decryptPublicValues(flag) → boolean + KMS proof" --> RELAYER
  UI -- "settleLiquidation(borrower, requestId, flag, proof)" --> VAULT
```

**Flow**
1. **Deposit & borrow (F1).** The browser encrypts amounts with the Zama SDK. `deposit` pulls encrypted cWBNB; `borrow` pays out cUSDCMock only if the new debt stays within 75% LTV. Otherwise `FHE.select` substitutes an encrypted zero, so the transaction succeeds as a no-op and leaks nothing.
2. **Blind liquidation (F2).** Anyone calls `checkLiquidation(borrower)`. The vault computes `debt > 0 && debt / collateral value > 80%` on ciphertext and marks only that boolean publicly decryptable. Anyone fetches the boolean and KMS proof from the relayer, then calls `settleLiquidation`, which verifies the proof with `FHE.checkSignatures` and liquidates only if the flag is `true`.
3. **Repay & withdraw (F3).** `repay` caps over-repayment with `FHE.min(repay, debt)`. `withdraw` returns collateral only if enough is available and the remaining position stays at or below 75% LTV; otherwise it is a branchless encrypted-zero no-op.

## Confidentiality matrix

| Data | Onchain storage | Borrower (owner) | Public / bots / other wallets | Notes |
| --- | --- | --- | --- | --- |
| Collateral (cWBNB) | Encrypted `euint64` handle | Decrypts via EIP-712 permit | Ciphertext handle only | `FHE.allow` granted only to the vault and the borrower |
| Debt (cUSDCMock) | Encrypted `euint64` handle | Decrypts via EIP-712 permit | Ciphertext handle only | Never marked publicly decryptable |
| Current LTV | Not stored; computed on ciphertext | Computed locally after decryption | Hidden | Refused borrows/withdraws do not revert, so no LTV leaks through revert reasons |
| Liquidation price | Not stored | Computed locally after decryption | Hidden | |
| Distance to liquidation | Not stored | Visible locally | Unknown | |
| Liquidation result | `ebool` flag, publicly decryptable only for a pending check | Sees boolean | Sees boolean only | One bit: liquidatable or not |
| Oracle price | Public `uint64` | Public | Public | Price is public by design; positions are not |
| Pending check lock / request id | Public | Public | Public | Needed so anyone can settle; carries no position data |
| Events | Emit handles, never cleartext amounts | — | Handles only | |

## Live BSC Testnet (chain id 97) contracts

| Contract | Address |
| --- | --- |
| OffBookVault | [`0x9C535B153a64d3F815F67b6C04a6BC5fa112cEB5`](https://testnet.bscscan.com/address/0x9C535B153a64d3F815F67b6C04a6BC5fa112cEB5) |
| CWBNB (ERC-7984 test collateral) | [`0x65a3C90B68255BF1027830B0b0d492381751b688`](https://testnet.bscscan.com/address/0x65a3C90B68255BF1027830B0b0d492381751b688) |
| TestnetDemoOracle (testnet demo only) | [`0xc92bd02c2DB249B701ABB842f6E797263EDB587c`](https://testnet.bscscan.com/address/0xc92bd02c2DB249B701ABB842f6E797263EDB587c) |
| cUSDCMock (Zama ERC-7984 wrapper) | [`0xbD875FBC6048461f703691793049Da082CeF9e78`](https://testnet.bscscan.com/address/0xbD875FBC6048461f703691793049Da082CeF9e78) |
| USDCMock (underlying ERC-20) | [`0xF468c93b4F9c5Fc72698d0674B7C5c61ceD124DC`](https://testnet.bscscan.com/address/0xF468c93b4F9c5Fc72698d0674B7C5c61ceD124DC) |

Deployment record: [`contracts/deployments/bscTestnet.json`](contracts/deployments/bscTestnet.json). Full live smoke-test log: [`contracts/deployments/bscTestnet.smoke.json`](contracts/deployments/bscTestnet.smoke.json).

### Verified live proof transactions

| Step | Result | BscScan |
| --- | --- | --- |
| F1 · Deposit 2 cWBNB (encrypted) | success | [0xcf0d4afd…0c1381](https://testnet.bscscan.com/tx/0xcf0d4afd855d89c0503e72bb8725c2f2d9ad6fac66b8188cccc45927830c1381) |
| F1 · Borrow 800 cUSDCMock (66.7% LTV) | debt = 800 | [0x5e676290…a6959b5](https://testnet.bscscan.com/tx/0x5e676290e5f1bc43ffb89fec1a7eee8a74ab28c0190054840da3498b4a6959b5) |
| F1 · Borrow 500 cUSDCMock (would be ~108% LTV) | tx succeeded, debt stayed 800 (branchless no-op) | [0x3d5af06d…4d6605](https://testnet.bscscan.com/tx/0x3d5af06d9162fb482e2e7170cb009775da022f27bdb286818e159968ca4d6605) |
| F3 · Repay 100 cUSDCMock | debt = 700 | [0xe5217a4a…73a1aca](https://testnet.bscscan.com/tx/0xe5217a4a01faab2f4260a71127ad46d7ead519365b5eb2e23c5340a1973a1aca) |
| F3 · Withdraw 0.2 cWBNB (LTV 64.8%) | collateral = 1.8 | [0xd39459d7…8e417460](https://testnet.bscscan.com/tx/0xd39459d725831f7b40fc35039cc1c35b65c9602d71f5ec2d9897eee28e417460) |
| F2 · Blind check, healthy position | relayer revealed `false` | [check 0x90c50edc…e0a407](https://testnet.bscscan.com/tx/0x90c50edc502fd326ff1e71d46fdeb7df742194a6530c973c48ab5c9187e0a407) → [settle 0x5f7b1a77…b0df](https://testnet.bscscan.com/tx/0x5f7b1a77a8bb475f800c9e1d51296452964c7bd29e9f9f6cb3b9007196f4b0df) |
| F2 · Demo oracle −25% ($600 → $450) | price = $450 | [0xbedaff83…a567d1](https://testnet.bscscan.com/tx/0xbedaff832f38e7390ebb3cef5062eaace7ea5ef6d2c394d945641aeb8aa567d1) |
| F2 · Blind check after −25% | relayer revealed `true`, `VaultLiquidated` | [check 0xc7e4b4f8…e6483](https://testnet.bscscan.com/tx/0xc7e4b4f8aa9f8f7ab3babcca4ffb77190f7e557d7c096ca2a4192064544e6483) → [settle 0xc39bdac0…b9471](https://testnet.bscscan.com/tx/0xc39bdac08d9abb972a63a1143fbc03c892cf19c8d3e699fffc1ea41b570b9471) |
| Cleanup · Reset demo oracle | price = $600.00 | [0x26ddf4c7…3205bc](https://testnet.bscscan.com/tx/0x26ddf4c7447fbc0b27c6ebdaec95c4fe0344da0371c0917c7f1f3677b43205bc) |

## Web app

Five flows, wired to the live contracts above:

1. **Onboarding & faucet bar:** connect wallet, switch to BSC Testnet (97), tBNB faucet link and 0 tBNB warning, mint 10 cWBNB, get 1,000 cUSDCMock, approve the vault as ERC-7984 operator.
2. **Split dashboard ("What you see vs. what bots see"):** the borrower decrypts collateral, debt, LTV and liquidation price with an EIP-712 permit cached in memory for the session only; the public pane shows ciphertext handles, HIDDEN / UNKNOWN labels, a second-wallet privacy test, and a live onchain activity feed.
3. **Deposit & borrow:** local LTV and liquidation-price preview before encryption, step progress, and post-transaction detection of the branchless 75% guard no-op.
4. **Blind liquidation & demo oracle:** badged testnet-only −10% / −25% / −40% / Reset controls, editable target borrower, and the 3-step check → reveal boolean → settle flow with pending-check lock and resume.
5. **Repay & withdraw:** partial/full repay with the `FHE.min` cap note, and safe-withdraw preview with no-op detection.

### Backend API routes (`web/src/app/api`)

The backend never sees plaintext positions. Encryption, user decryption and KMS proofs happen between the browser, the Zama Relayer and BSC Testnet.

| Route | Purpose |
| --- | --- |
| `POST /api/rpc` | Read-only JSON-RPC proxy with failover across three BSC testnet RPCs. Browser reads use it first and fall back to a public RPC. Write methods such as `eth_sendRawTransaction` are rejected. |
| `GET /api/activity` | Recent public `OffBookVault` events since deployment, chunked `eth_getLogs`, 10 s in-memory cache, BscScan links. |
| `GET /api/health` | Chain id, block number, contract addresses, live demo oracle price, Zama Relayer reachability. |

### Zama relayer notes (from live testing)

- Uninitialized positions return the zero handle (`bytes32(0)`). The live BSC testnet relayer rejects zero handles, so the UI filters them out and treats them as `0` locally before calling `decryptValues`.
- BSC testnet has no KMSGeneration contract. `@zama-fhe/sdk` 3.10.0's `bscTestnet` preset already sets `keyVerification: { chain: sepolia }`, and the SDK builds the Sepolia verification client itself, so no extra browser config is needed.
- Decryption results are normalized whether the SDK returns a plain value or a `TypedValue` object.

## Local setup

```bash
# Contracts: Hardhat 3 + FHEVM (33/33 tests passing)
cd contracts
npm ci
npx hardhat build
npx hardhat test

# Web app
cd ../web
npm ci
npm run dev        # http://localhost:3000
npm run lint && npm run typecheck && npm run build
```

Deploy contracts (deployer key only from the environment, never committed):

```bash
cd contracts
BSC_TESTNET_PRIVATE_KEY=0x... npx hardhat run scripts/deploy-bsc-testnet.ts --network bscTestnet
```

The web app defaults to the live addresses in `web/src/lib/deployments.ts`. Override with `NEXT_PUBLIC_CWBNB_ADDRESS`, `NEXT_PUBLIC_ORACLE_ADDRESS`, `NEXT_PUBLIC_VAULT_ADDRESS` (see `web/.env.example`).

## Security design

- **No revert-based leaks:** borrow and withdraw limits use branchless `FHE.select`; refused actions are encrypted-zero no-ops.
- **Strict ACLs:** position handles are allowed only to `OffBookVault` and the owning borrower. Only the liquidation boolean is ever made publicly decryptable.
- **Settlement safety:** `settleLiquidation` checks the pending lock and request id, verifies the KMS proof, and releases the lock before any transfer. Position changes are blocked while a check is pending.
- **Precision:** collateral, debt and price all use 6 decimals; comparisons widen to `euint128` and multiply before dividing. Boundary tests cover 74.9%, 75.0% and 75.1% LTV.

## Mainnet readiness

- **Oracle:** `TestnetDemoOracle` is permissionless and testnet-only. For mainnet, deploy an `IPriceOracle` adapter reading Chainlink or Pyth BNB/USD (with staleness and bounds checks) and pass it to the vault constructor. The vault already rejects zero, oversized or non-6-decimal prices.
- **Collateral:** replace the open-mint test `CWBNB` with a real confidential WBNB wrapper (ERC-7984 wrapper over WBNB).
- **Admin:** there is no admin on `OffBookVault` today. Any future parameters (LTV limits, liquidation bonus, fees) should sit behind a multisig with a timelock.
- **Liquidations:** the current design fully liquidates and sends seized collateral to the settler, with the debt written off against vault liquidity. Mainnet needs a liquidation incentive model and bad-debt accounting.
- **Audit checklist:** external audit, invariant/fuzz testing of LTV boundaries, ACL review (no position handle publicly decryptable), KMS proof replay checks, oracle failure modes, and monitoring of pending liquidation checks.

## Out of scope

Multi-collateral pools, dynamic interest, partial liquidations/auctions, governance tokens, auditor disclosure portals, and mainnet deployment.

## License

See [`contracts/LICENSE`](contracts/LICENSE).
