<div align="center">

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/assets/banner-dark.png">
  <source media="(prefers-color-scheme: light)" srcset="docs/assets/banner-light.png">
  <img alt="OffBook: borrow against your crypto without showing your balance. Private borrowing on BNB Chain with Zama FHE." src="docs/assets/banner-dark.png" width="100%">
</picture>

# OffBook

**Borrow cash against your crypto without showing your balance.**

OffBook is a private lending vault on BNB Chain. You deposit collateral, borrow stablecoins, and repay later, just like any crypto loan. The difference: your collateral and debt are stored **encrypted onchain**, which also hides your loan ratio and liquidation price from public trackers and liquidation bots. You unlock your numbers by signing with your wallet. Depositing moves your collateral from your wallet into the vault contract, which holds it and releases it under its own rules; no company controls the vault. Wallet addresses and transaction activity remain public.

[![Live demo](https://img.shields.io/badge/Live%20demo-offbook--eight.vercel.app-3ee0a1?style=for-the-badge&labelColor=0b0f14)](https://offbook-eight.vercel.app)
[![Open the app](https://img.shields.io/badge/Open%20the%20app-%2Fapp-f0b35a?style=for-the-badge&labelColor=0b0f14)](https://offbook-eight.vercel.app/app)

[![CI](https://github.com/demir-sama/offbook/actions/workflows/ci.yml/badge.svg)](https://github.com/demir-sama/offbook/actions/workflows/ci.yml)
[![Network: BSC Testnet 97](https://img.shields.io/badge/network-BSC%20Testnet%20%C2%B7%2097-f0b35a?labelColor=0b0f14)](https://testnet.bscscan.com/address/0x9C535B153a64d3F815F67b6C04a6BC5fa112cEB5)
[![Zama FHEVM 0.14.9](https://img.shields.io/badge/Zama%20FHEVM-0.14.9-ffd208?labelColor=0b0f14)](https://docs.zama.org/protocol)
[![ERC-7984](https://img.shields.io/badge/tokens-ERC--7984-8b9cff?labelColor=0b0f14)](https://docs.openzeppelin.com/confidential-contracts)
[![Next.js 16](https://img.shields.io/badge/Next.js-16-ffffff?labelColor=0b0f14)](https://nextjs.org)
[![Contract tests 35/35](https://img.shields.io/badge/contract%20tests-35%2F35-3ee0a1?labelColor=0b0f14)](docs/testing.md)
[![Release](https://img.shields.io/github/v/release/demir-sama/offbook?labelColor=0b0f14&color=8b9cff)](https://github.com/demir-sama/offbook/releases)

BNB Chain Privacy Hackathon · Zama **Confidential Onchain Finance** track · Built by **Daniel Ocheli** ([@demir-sama](https://github.com/demir-sama))

[Try it in 3 minutes](#try-it-in-3-minutes) · [The problem](#the-problem-it-solves) · [Walkthrough](#walkthrough-the-full-loan-cycle) · [How it works](#how-it-works) · [Contracts](#deployed-contracts-bsc-testnet-97) · [Docs](#documentation) · [Run locally](#quick-start-for-developers)

</div>

---

## See it running

<img alt="Animated preview of the OffBook 3D split-ledger hero and personal dashboard" src="docs/assets/preview.gif" width="100%">

<sub>Recorded from the live site: the 3D OffBook split-ledger hero with moving optical inspection lens and the dedicated Personal Dashboard (<code>/dashboard</code>).</sub>

## Contents

- [Try it in 3 minutes](#try-it-in-3-minutes)
- [For judges](#for-judges)
- [The problem it solves](#the-problem-it-solves)
- [How it works](#how-it-works)
- [Walkthrough: the full loan cycle](#walkthrough-the-full-loan-cycle)
- [Features](#features)
- [Architecture](#architecture)
- [Who can see what](#who-can-see-what)
- [Deployed contracts](#deployed-contracts-bsc-testnet-97)
- [Tech stack](#tech-stack)
- [Backend API](#backend-api)
- [Testing and live evidence](#testing-and-live-evidence)
- [Quick start for developers](#quick-start-for-developers)
- [Project structure](#project-structure)
- [Known limitations](#known-limitations)
- [Roadmap](#roadmap)

## Try it in 3 minutes

No install needed. You only need a browser wallet and free testnet tokens.

| Step | What to do |
| --- | --- |
| 1 | Open **[offbook-eight.vercel.app/app](https://offbook-eight.vercel.app/app)** and click **Connect**. Pick MetaMask, Coinbase Wallet or any EIP-6963 wallet. |
| 2 | Switch to **BNB Smart Chain Testnet (chain id 97)**. OffBook offers to add the network if your wallet doesn't have it. |
| 3 | Get free tBNB for gas from the [BNB Chain testnet faucet](https://www.bnbchain.org/en/testnet-faucet). |
| 4 | In the **Testnet faucet & approvals** bar, click **Mint 10 cWBNB**, **Approve Vault Operator**, then **Get 1,000 cUSDCMock**. |
| 5 | Open **Deposit & Borrow**, deposit cWBNB and borrow cUSDCMock while staying at or below **75%** loan-to-value. |
| 6 | Open **Split Dashboard** and sign the permit to decrypt your private numbers. Compare them with the public view on the right, which only shows locked ciphertext. |
| 7 | Try **Repay & Withdraw**, then **Blind Liquidation** with the testnet-only price-drop buttons. |

## For judges

| What to check | Where |
| --- | --- |
| Live product | [offbook-eight.vercel.app](https://offbook-eight.vercel.app) |
| Confidential logic (encrypted deposit, borrow, repay, withdraw, blind liquidation) | [`contracts/contracts/OffBookVault.sol`](contracts/contracts/OffBookVault.sol) |
| Live vault on BscScan | [OffBookVault `0x9C53…cEB5`](https://testnet.bscscan.com/address/0x9C535B153a64d3F815F67b6C04a6BC5fa112cEB5) |
| Privacy model and what is public | [docs/security-and-privacy.md](docs/security-and-privacy.md) |
| Contract tests (35) and web unit/regression tests (13 suites) | [docs/testing.md](docs/testing.md) |
| Live transaction trail of a full loan cycle | [Testing and live evidence](#testing-and-live-evidence) |
| Honest list of limits | [Known limitations](#known-limitations) |

## The problem it solves

On typical public crypto lending apps, loan amounts are public. Anyone can look up how much you deposited, how much you owe, and the exact price at which your loan gets liquidated.

That creates three problems:

- **Liquidation hunting.** Bots can spot loans sitting close to their liquidation price and trade around them, pushing borrowers over the edge.
- **No financial privacy.** Competitors, employers or strangers can read your full borrowing history from a block explorer.
- **Some private alternatives rely on a custodian** or an offchain venue, so you have to trust another party to hold your funds.

**OffBook is managed by an onchain vault contract, which holds deposited collateral and stores sensitive numbers as encrypted data.** You use your wallet to deposit, borrow, repay and withdraw. The vault checks loan limits and liquidations directly on the encrypted values using Zama's Fully Homomorphic Encryption (FHE). In the encrypted vault flow, outsiders can see that *something* happened, but not *how much*. Public token steps, such as minting the underlying test stablecoin before wrapping it, remain visible.

<p align="center">
  <img alt="Homepage comparison: what a stranger sees on a regular crypto loan versus an OffBook private loan" src="docs/assets/screens/home-privacy-lens.png" width="100%">
</p>

## How it works

In plain words:

1. **Your browser locks your amounts before sending them.** When you deposit or borrow, the Zama SDK encrypts the amount in your browser and creates an input proof. The vault transaction carries ciphertext, not the number.
2. **The vault does the math on locked data.** Risk checks answer questions such as "is this borrow within 75% of my collateral value?" by computing on encrypted values.
3. **Refused actions don't revert with a limit error.** If a borrow or withdrawal would break the limit, the vault moves an encrypted zero instead of failing with an error message. The transaction still succeeds, which avoids revealing the outcome through a revert message.
4. **Only the borrower is authorized to read their position.** You sign a message (an EIP-712 permit) and the Zama relayer returns your decrypted numbers to your browser. Decryption relies on Zama's access control and key management services.
5. **Liquidations reveal one yes/no answer.** Anyone can ask the vault "is this loan unsafe?". The vault computes it on encrypted data and publicly reveals a single boolean: liquidatable or not. That published result remains public after the check.

| Rule | Value |
| --- | --- |
| Collateral | cWBNB (ERC-7984 confidential test token, 6 decimals) |
| Borrowed asset | cUSDCMock (Zama ERC-7984 wrapper, 6 decimals) |
| Maximum borrow | 75% of collateral value (LTV) |
| Liquidation threshold | above 80% LTV |
| Price source | Public BNB/USD demo oracle (testnet only), baseline $600 |

## Walkthrough: the full loan cycle

Every screenshot below was captured from the live app on BSC Testnet with a real wallet-connected session. The transaction hashes are listed in [Testing and live evidence](#testing-and-live-evidence).

### 1. Connect your wallet

<table>
<tr>
<td width="50%"><img alt="Wallet picker modal with MetaMask, Coinbase Wallet and browser wallet options" src="docs/assets/screens/wallet-connect.png"></td>
<td width="50%"><img alt="Connected vault page with the testnet faucet and approvals bar" src="docs/assets/screens/journey-connected.png"></td>
</tr>
<tr>
<td><b>Choose a wallet.</b> MetaMask, Coinbase Wallet, or any wallet your browser announces.</td>
<td><b>Connected.</b> The header shows BSC · 97 and your address. The onboarding bar tracks your tBNB balance and operator approvals.</td>
</tr>
</table>

### 2. Get test tokens and approve the vault

<table>
<tr>
<td width="33%"><img alt="After minting 10 cWBNB test collateral" src="docs/assets/screens/journey-mint.png"></td>
<td width="33%"><img alt="Vault approved as operator on the confidential tokens" src="docs/assets/screens/journey-operator-approved.png"></td>
<td width="33%"><img alt="After getting 1,000 cUSDCMock, all onboarding steps complete" src="docs/assets/screens/journey-approve.png"></td>
</tr>
<tr>
<td><b>Mint 10 cWBNB</b> of test collateral.</td>
<td><b>Approve Vault Operator</b> so the vault can move your confidential tokens.</td>
<td><b>Get 1,000 cUSDCMock</b> so you can repay later.</td>
</tr>
</table>

### 3. Deposit and borrow

<table>
<tr>
<td width="50%"><img alt="Deposit and borrow form previewing 2 cWBNB collateral and a 600 cUSDCMock borrow at 50% projected LTV" src="docs/assets/screens/journey-deposit-borrow-preview.png"></td>
<td width="50%"><img alt="Deposit and borrow confirmed with transaction links" src="docs/assets/screens/journey-deposit-borrow-confirmed.png"></td>
</tr>
<tr>
<td><b>Preview before encrypting.</b> Deposit 2 cWBNB and borrow 600 cUSDCMock. The form shows a projected LTV of 50.00% before anything is sent.</td>
<td><b>Confirmed onchain.</b> Both encrypted transactions are linked to BscScan.</td>
</tr>
</table>

### 4. Your private view vs. the public view

<p align="center">
  <img alt="Split dashboard: the borrower sees 2.00 cWBNB, 600.00 cUSDCMock, 50.00% LTV and a $375 liquidation price, while the public side shows only encrypted handles" src="docs/assets/screens/journey-private-vs-public.png" width="100%">
</p>

On the left, **what you see**: after signing the permit, your browser shows 2.00 cWBNB collateral, 600.00 cUSDCMock debt, 50.00% LTV and a $375 liquidation price. On the right, **what onchain trackers and bots see**: opaque ciphertext handles, with LTV, liquidation price and distance to liquidation marked HIDDEN or UNKNOWN. The **second wallet privacy test** lets another account try to decrypt these handles; the Zama access control list refuses.

### 5. Safety guards: over-limit borrow and unsafe withdraw

<table>
<tr>
<td width="50%"><img alt="Over-limit borrow detected as a branchless no-op, debt unchanged" src="docs/assets/screens/journey-overlimit-borrow.png"></td>
<td width="50%"><img alt="Unsafe withdraw detected as a no-op because it would push LTV over 75%" src="docs/assets/screens/journey-unsafe-withdraw.png"></td>
</tr>
<tr>
<td><b>Borrowing past 75%</b> succeeds onchain but moves an encrypted zero. The app detects this and tells you the debt did not change.</td>
<td><b>Withdrawing too much collateral</b> is also a silent no-op, so the vault does not allow a withdrawal that would leave the position above 75% LTV.</td>
</tr>
</table>

### 6. Repay and withdraw

<table>
<tr>
<td width="50%"><img alt="Partial repay of 200 cUSDCMock reducing debt from 600 to 400" src="docs/assets/screens/journey-repay.png"></td>
<td width="50%"><img alt="After full repay and full withdrawal of collateral" src="docs/assets/screens/journey-repaid-withdrawn.png"></td>
</tr>
<tr>
<td><b>Partial repay.</b> 200 cUSDCMock repaid brings the debt from 600 down to 400. Over-repaying is capped at the outstanding debt.</td>
<td><b>Close the loan.</b> After repaying everything, the full 2 cWBNB collateral can be withdrawn.</td>
</tr>
</table>

### 7. Blind liquidation

<table>
<tr>
<td width="33%"><img alt="Blind liquidation check on a healthy position returning false" src="docs/assets/screens/journey-liquidation-healthy.png"></td>
<td width="33%"><img alt="Demo oracle price dropped 25 percent from $600 to $450" src="docs/assets/screens/journey-oracle-drop.png"></td>
<td width="33%"><img alt="Blind liquidation settled as liquidatable after the price drop" src="docs/assets/screens/journey-liquidation-settled.png"></td>
</tr>
<tr>
<td><b>Healthy check.</b> A position at 75% LTV is checked; the revealed answer is <i>false</i> (not liquidatable).</td>
<td><b>Price shock.</b> The testnet-only demo oracle drops BNB by 25%, from $600 to $450.</td>
<td><b>Settled.</b> The check now reveals <i>true</i>, and settlement liquidates the position.</td>
</tr>
</table>

<p align="center">
  <img alt="Demo oracle reset back to $600 after the liquidation test" src="docs/assets/screens/journey-oracle-reset.png" width="80%">
</p>

### 8. Another wallet cannot decrypt the position

<p align="center">
  <img alt="Second wallet view of the vault with no decrypted private balances" src="docs/assets/screens/journey-second-wallet.png" width="80%">
</p>

Switching accounts clears the decrypted session. A different wallet cannot decrypt the first borrower's collateral or debt, although public transaction metadata and published liquidation results remain visible.

### The rest of the product

<table>
<tr>
<td width="33%"><img alt="Homepage hero" src="docs/assets/screens/home-hero.png"></td>
<td width="33%"><img alt="Homepage product showcase with compact demo video" src="docs/assets/screens/home-showcase.png"></td>
<td width="33%"><img alt="Homepage how it works section" src="docs/assets/screens/home-how-it-works.png"></td>
</tr>
<tr>
<td>Homepage hero</td>
<td>Product showcase videos</td>
<td>How it works</td>
</tr>
<tr>
<td><img alt="Blind liquidation crash simulator on the homepage" src="docs/assets/screens/home-crash-simulator.png"></td>
<td><img alt="Everyday use cases grid" src="docs/assets/screens/home-use-cases.png"></td>
<td><img alt="OffBook Skill Agent answering a question" src="docs/assets/screens/home-assistant.png"></td>
</tr>
<tr>
<td>Crash simulator</td>
<td>Use cases</td>
<td>Skill Agent Q&amp;A</td>
</tr>
<tr>
<td><img alt="Markets and risk planner page" src="docs/assets/screens/markets.png"></td>
<td><img alt="Analytics page with indexed onchain activity" src="docs/assets/screens/analytics.png"></td>
<td><img alt="Documentation page" src="docs/assets/screens/docs.png"></td>
</tr>
<tr>
<td>Markets &amp; risk planner</td>
<td>Analytics</td>
<td>Docs</td>
</tr>
<tr>
<td><img alt="Security page" src="docs/assets/screens/security.png"></td>
<td><img alt="About page" src="docs/assets/screens/about.png"></td>
<td><img alt="Plain-language FAQ" src="docs/assets/screens/home-faq.png"></td>
</tr>
<tr>
<td>Security</td>
<td>About</td>
<td>FAQ</td>
</tr>
</table>

### Light mode, Chinese and mobile

<table>
<tr>
<td width="25%"><img alt="Homepage in light mode" src="docs/assets/screens/home-light.png"></td>
<td width="25%"><img alt="Homepage in Simplified Chinese" src="docs/assets/screens/home-zh.png"></td>
<td width="25%"><img alt="App in light mode" src="docs/assets/screens/app-light.png"></td>
<td width="25%"><img alt="App in Chinese and light mode" src="docs/assets/screens/app-zh-light.png"></td>
</tr>
<tr>
<td>Light mode</td>
<td>中文 homepage</td>
<td>App, light mode</td>
<td>App, 中文 + light</td>
</tr>
</table>

<table>
<tr>
<td width="20%"><img alt="Mobile homepage" src="docs/assets/screens/mobile-home.png"></td>
<td width="20%"><img alt="Mobile app before connecting" src="docs/assets/screens/mobile-app.png"></td>
<td width="20%"><img alt="Mobile app connected" src="docs/assets/screens/mobile-app-connected.png"></td>
<td width="20%"><img alt="Mobile markets page" src="docs/assets/screens/mobile-markets.png"></td>
<td width="20%"><img alt="Mobile analytics page" src="docs/assets/screens/mobile-analytics.png"></td>
</tr>
<tr>
<td>Home</td>
<td>App</td>
<td>App, connected</td>
<td>Markets</td>
<td>Analytics</td>
</tr>
</table>

More screenshots, including full-page captures, are indexed in [docs/screenshots.md](docs/screenshots.md).

## Features

- **Encrypted positions.** Collateral and debt are stored as FHE ciphertexts (`euint64`). Events emit ciphertext handles, never cleartext amounts.
- **Branchless risk guards.** Borrow and withdraw limits use `FHE.select`, so a refused action is an encrypted-zero no-op instead of a revealing revert.
- **Private decryption for the owner only.** EIP-712 permit decryption through the Zama relayer; the permit is kept in memory for the session only.
- **Blind liquidation.** Anyone can request a check; only one boolean becomes publicly decryptable, and settlement verifies the KMS proof with `FHE.checkSignatures`.
- **Personal Dashboard (`/dashboard`) & Split Vault View (`/app`).** Dedicated dashboard for decrypted collateral, debt, LTV/health, available borrow capacity, liquidation price, first-loan onboarding checklist, wallet-scoped history with filters and CSV export, and live protocol telemetry — alongside the side-by-side "what you see" vs "what bots see" split view in `/app`.
- **Testnet onboarding.** Faucet links, mint, wrap and operator approvals in one bar.
- **Reliable wallet transactions.** Gas, gas price and nonce are pre-fetched through the failover `/api/rpc` proxy, with a one-tap "Switch Wallet to Fast RPC" option if a wallet's own RPC is rate limited.
- **Live analytics.** Indexed vault events in Neon Postgres, charts, and a live Server-Sent Events stream.
- **Skill Agent.** A question-and-answer guide on the homepage and in the sidebar, in English and 中文. It is a rule-based guide over a built-in knowledge base with live stats; see [docs/api.md](docs/api.md).
- **Product polish.** Blender-rendered 3D split-ledger hero with 60fps canvas optical lens (respects `prefers-reduced-motion`), full English and Simplified Chinese (`中文`) across the homepage, dashboard and every `/app` vault form and error message, light/dark themes, Wallet Account Menu, global `Cmd+K` / `Ctrl+K` Command Palette, live transaction toasts, subtle tactile Web Audio sounds with mobile recovery, and balanced mobile layouts.
- **Markets & risk planner.** Plan a loan and simulate price drops. Only the cWBNB / cUSDCMock market is live; the other listed markets are roadmap items.

## Architecture

```mermaid
flowchart LR
  subgraph Browser["Borrower browser"]
    UI["Next.js 16 app<br/>wagmi + viem"]
    SDK["@zama-fhe/sdk<br/>encrypt inputs<br/>EIP-712 user decryption"]
    UI <--> SDK
  end

  subgraph Vercel["OffBook backend on Vercel"]
    RPC["/api/rpc<br/>allow-listed JSON-RPC<br/>8-upstream failover"]
    IDX["Indexer + read APIs<br/>/api/activity · /api/stats<br/>/api/stream · /api/keeper"]
    DB[("Neon Postgres<br/>public event index")]
    RL["Rate limiting<br/>Upstash Redis or<br/>in-memory fallback"]
    IDX --> DB
    RPC -.-> RL
    IDX -.-> RL
  end

  subgraph BSC["BNB Smart Chain Testnet (97)"]
    VAULT["OffBookVault"]
    CWBNB["CWBNB (ERC-7984)"]
    CUSDC["cUSDCMock (ERC-7984)"]
    ORACLE["TestnetDemoOracle"]
    CWBNB -- "confidentialTransferFrom" --> VAULT
    VAULT -- "borrow payout / repay" --> CUSDC
    ORACLE -- "getPrice()" --> VAULT
  end

  subgraph Zama["Zama Protocol"]
    COPROC["FHEVM coprocessor + ACL"]
    RELAYER["Zama Relayer + KMS"]
  end

  UI -- "encrypted transactions" --> VAULT
  UI -- "reads" --> RPC
  UI -- "activity, stats" --> IDX
  RPC --> BSC
  IDX --> BSC
  VAULT <-- "FHE operations on ciphertext" --> COPROC
  SDK <-- "input proofs, user decryption" --> RELAYER
```

### Borrow and liquidation flow

```mermaid
sequenceDiagram
  autonumber
  participant B as Borrower
  participant Z as Zama SDK / Relayer
  participant V as OffBookVault
  participant K as Anyone (checker / settler)

  B->>Z: Encrypt deposit and borrow amounts
  Z-->>B: Ciphertext handles + input proof
  B->>V: deposit(encAmount, proof)
  B->>V: borrow(encAmount, proof)
  Note over V: If new LTV > 75%, FHE.select<br/>borrows an encrypted zero (no revert)
  B->>Z: Sign EIP-712 permit, decrypt own handles
  Z-->>B: Collateral, debt (browser only)

  K->>V: checkLiquidation(borrower)
  Note over V: Computes debt > 80% of collateral value<br/>on ciphertext, lock position
  K->>Z: Public decrypt the boolean flag
  Z-->>K: true / false + KMS proof
  K->>V: settleLiquidation(borrower, requestId, flag, proof)
  Note over V: Verifies proof, releases lock,<br/>liquidates only if flag is true
```

Full details: [docs/architecture.md](docs/architecture.md) and [docs/contracts.md](docs/contracts.md).

## Who can see what

| Data | Stored onchain as | Borrower | Everyone else |
| --- | --- | --- | --- |
| Collateral | Encrypted `euint64` | Can decrypt | Ciphertext handle only |
| Debt | Encrypted `euint64` | Can decrypt | Ciphertext handle only |
| Current LTV | Not stored, computed on ciphertext | Computed locally after decryption | Hidden |
| Liquidation price | Not stored | Computed locally after decryption | Hidden |
| Liquidation result | `ebool`, public once a check reveals it | Sees the boolean | Sees the boolean only |
| Oracle price | Public number | Public | Public |
| Pending check lock and request id | Public | Public | Public (needed so anyone can settle) |
| Wallet addresses and that an action happened | Public | Public | Public |

## Deployed contracts (BSC Testnet 97)

| Contract | Address | Deploy tx |
| --- | --- | --- |
| **OffBookVault** | [`0x9C535B153a64d3F815F67b6C04a6BC5fa112cEB5`](https://testnet.bscscan.com/address/0x9C535B153a64d3F815F67b6C04a6BC5fa112cEB5) | [`0xfc7bb1fc…cffdf`](https://testnet.bscscan.com/tx/0xfc7bb1fc4f81cbf5613db789c072a7a425a636eaf6ff4e441da0fe24293cffdf) |
| CWBNB (ERC-7984 test collateral) | [`0x65a3C90B68255BF1027830B0b0d492381751b688`](https://testnet.bscscan.com/address/0x65a3C90B68255BF1027830B0b0d492381751b688) | [`0xd2adc424…993`](https://testnet.bscscan.com/tx/0xd2adc424b768c958b5143205924cfa025744824d97128cc17612acc5e8544393) |
| TestnetDemoOracle (testnet only) | [`0xc92bd02c2DB249B701ABB842f6E797263EDB587c`](https://testnet.bscscan.com/address/0xc92bd02c2DB249B701ABB842f6E797263EDB587c) | [`0x75b402a1…f212`](https://testnet.bscscan.com/tx/0x75b402a133af559039f2fc4a6dd3971b8abe889e8b2abf85cf190d81fb2df212) |
| cUSDCMock (Zama ERC-7984 wrapper) | [`0xbD875FBC6048461f703691793049Da082CeF9e78`](https://testnet.bscscan.com/address/0xbD875FBC6048461f703691793049Da082CeF9e78) | Zama test token |
| USDCMock (underlying ERC-20) | [`0xF468c93b4F9c5Fc72698d0674B7C5c61ceD124DC`](https://testnet.bscscan.com/address/0xF468c93b4F9c5Fc72698d0674B7C5c61ceD124DC) | Zama test token |

Deployment record: [`contracts/deployments/bscTestnet.json`](contracts/deployments/bscTestnet.json) · Earlier live smoke log: [`contracts/deployments/bscTestnet.smoke.json`](contracts/deployments/bscTestnet.smoke.json)

## Tech stack

| Layer | Tools |
| --- | --- |
| Smart contracts | Solidity ^0.8.27, `@fhevm/solidity` 0.14.9, OpenZeppelin Confidential Contracts 0.5.3 (ERC-7984), Hardhat 3 |
| Frontend | Next.js 16 (App Router), React 19, TypeScript, Tailwind CSS 4, Motion |
| Web3 | wagmi 3, viem 2, `@zama-fhe/sdk` 3.10.0 |
| Backend | Next.js route handlers, Neon Postgres (`@neondatabase/serverless`), Upstash Redis rate limiting with an in-memory fallback, Zod |
| Hosting | Vercel |

## Backend API

All routes live under `web/src/app/api`. The chain data handled by the backend is **public**: ciphertext handles, event names, addresses, transaction hashes and public liquidation flags. The app does not send decrypted positions or decryption keys to the backend. The backend also receives questions submitted to the Skill Agent.

| Route | Method | Purpose |
| --- | --- | --- |
| `/api/rpc` | POST | Allow-listed JSON-RPC proxy with failover across BSC Testnet upstreams; CORS enabled so wallets can use it |
| `/api/health` | GET | Chain, block, contracts, oracle price, relayer, Postgres and Redis status |
| `/api/stats` | GET | Aggregate counts of encrypted operations and oracle snapshots |
| `/api/activity` | GET | Recent vault events with `event`, `borrower`, `limit` and `offset` filters |
| `/api/stream` | GET | Server-Sent Events feed of new vault activity |
| `/api/borrower/[address]` | GET | Public handles, pending-check state and event history for one address |
| `/api/keeper` | GET | Read-only monitor of pending liquidation checks |
| `/api/indexer/sync` | GET, POST | Incremental sync of vault events into Postgres |
| `/api/assistant` | POST | Skill Agent answers (rule-based) with live stats |

Reference with parameters and examples: [docs/api.md](docs/api.md).

## Testing and live evidence

| Suite | Result | Command |
| --- | --- | --- |
| Hardhat FHEVM contract tests | **35 / 35 passing** | `cd contracts && npx hardhat test` |
| Web unit & regression tests (math, error i18n, EN/中文 parity, Zama helpers, mobile audio recovery) | **13 suites passing** | `cd web && npx tsx scripts/unit-tests.mjs` |
| Wallet-connected end-to-end run on live BSC Testnet | **23 / 23 steps passing** | `cd web && node scripts/e2e-wallet.mjs` |
| Typecheck and lint | passing | `cd web && npm run typecheck && npm run lint` |

These are the project's own tests, run in CI. OffBook has **not** been independently audited.

### Live loan cycle through the app (BSC Testnet, 29 Dec 2026)

| Step | BscScan |
| --- | --- |
| Mint 10 cWBNB | [0x04ef3a3f…df1a](https://testnet.bscscan.com/tx/0x04ef3a3f4326b3f8ea20eb1a2fbfadfeb9700221ef51e44f0db10c8002c8df1a) |
| Approve vault on cWBNB / cUSDCMock | [0x324a2efa…a7aa](https://testnet.bscscan.com/tx/0x324a2efaae9d4e017c5b6fc3fe6a5585b1aabf67416448e6198cf944fc44a7aa) · [0x26aaa765…df36](https://testnet.bscscan.com/tx/0x26aaa765ef2a873dba70d507c6a7332b3af19e4aaa8fc8cd59cdd42bdc39df36) |
| Deposit 2 cWBNB | [0x758518c3…db3f](https://testnet.bscscan.com/tx/0x758518c3133838743420ef964d9a0e0b80f7da6ff57e92a8d7544fce797cdb3f) |
| Borrow 600 cUSDCMock (50% LTV) | [0x53b5e0c8…751e](https://testnet.bscscan.com/tx/0x53b5e0c88738ca280714c2eeaa3a92798ba4b4d903970514842ff4e0ebe4751e) |
| Over-limit borrow (no-op, debt unchanged) | [0x3e73c111…9893](https://testnet.bscscan.com/tx/0x3e73c1110451f1e0cafbfb7300b4517d78ac2e9e989a880998590d628e970893) |
| Partial repay 200 cUSDCMock | [0x843e4ce1…bc00](https://testnet.bscscan.com/tx/0x843e4ce1a8c865fe4975086d20ee4ef834c2509f1c6c1c4a1ccd6c998572bc00) |
| Unsafe withdraw (no-op) | [0x5ebcb307…d03f](https://testnet.bscscan.com/tx/0x5ebcb307d645abc6b6162b251b8cc1109b5f49c7f9b76b07e55093067987d03f) |
| Over-repay capped by `FHE.min` | [0xad454700…8479](https://testnet.bscscan.com/tx/0xad4547000b46c2b0df3a9aa723c8049d5ceff688afe9f4a777547c94dfe68479) |
| Full withdraw 2 cWBNB | [0x9c1dd989…a68f](https://testnet.bscscan.com/tx/0x9c1dd9893f92ee3ccb1a717ff3ac83d9342a64f2097cd91cd19ea120c779a68f) |
| Healthy blind check → settle (false) | [0x8894a479…f680](https://testnet.bscscan.com/tx/0x8894a4792636ec6e1628ffcc9bf17c20891c6f9cd754edda993b0e45adedf680) → [0xc7c7765d…5813](https://testnet.bscscan.com/tx/0xc7c7765ded107da8dc59368b268c7a75055fe795a1f5c0fc2638053a93935813) |
| Oracle −25% ($600 → $450) | [0x52671a9e…95c2](https://testnet.bscscan.com/tx/0x52671a9e1a2777d2a069c950b78180f0e2485af688d5deb773e862b122e395c2) |
| Unhealthy blind check → settle (true, liquidated) | [0x68efade3…9b0e2e](https://testnet.bscscan.com/tx/0x68efade3c9fdd41c97b36cdef8a2e99b352bcca53bff3c2149d22d4e94e09e2e) → [0x37c47ed7…3520f](https://testnet.bscscan.com/tx/0x37c47ed7d9dc43646fe8b21569e6cd5f6110352e8c66f1c57b4429c85a7a3afa) |
| Oracle reset to $600 | [0x1741f685…6a67](https://testnet.bscscan.com/tx/0x1741f685428bd382406a8a214a28c62f28265aa76c438aad3dad47fd5de06a67) |

### Live Simplified Chinese loan cycle & `/dashboard` verification (BSC Testnet, 30 Dec 2026)

| Step | BscScan |
| --- | --- |
| Mint 10 cWBNB (中文) | [0xfab60d7b…6028](https://testnet.bscscan.com/tx/0xfab60d7be62aa92edee7befc3742243693cb7440a8c526b22a42d3e8b2036028) |
| Approve vault operators (中文) | [0xd8d838ee…53f7a](https://testnet.bscscan.com/tx/0xd8d838eede605850bc0417811547126892153069764ed3c14f4b648dd4e53f7a) · [0x70514ced…aaaa](https://testnet.bscscan.com/tx/0x70514cedd12d22c013d0ed77711cca5b5301109c0b96f130a9b56a2168f7aaaa) |
| Deposit 2 cWBNB + Borrow 600 cUSDCMock (50% LTV, 中文) | [0x2088ef0c…6675](https://testnet.bscscan.com/tx/0x2088ef0cba4d3bd9dcde0406493078b22b0aa642877b34e768a4adac102c6675) · [0x628ee5a0…7d78](https://testnet.bscscan.com/tx/0x628ee5a0690f9b8bf3302c3bbb049d430950b9e2b40cf7c5c39773d832d67d78) |
| Repay 600 cUSDCMock (中文) | [0xa07a0d74…901c](https://testnet.bscscan.com/tx/0xa07a0d7435fe7a2442d9d7ed6b32f10f4115d782ce31303591fdc371f7fa901c) |

More detail: [docs/testing.md](docs/testing.md).

## Quick start for developers

Requirements: Node.js 22.23.4 or newer (contracts require it) and npm 10+.

```bash
git clone https://github.com/demir-sama/offbook.git
cd offbook

# Contracts: compile and run the 35 FHEVM tests
cd contracts
npm ci
npx hardhat build
npx hardhat test

# Web app
cd ../web
npm ci
npm run dev          # http://localhost:3000
npm run typecheck && npm run lint && npm run build
npx tsx scripts/unit-tests.mjs
```

The web app works without environment variables because it defaults to the live BSC Testnet deployment. Optional overrides are listed in [`.env.example`](.env.example). Deployment steps are in [docs/deployment.md](docs/deployment.md).

## Project structure

```text
offbook/
├── contracts/                  Hardhat 3 + Zama FHEVM project
│   ├── contracts/              OffBookVault.sol, CWBNB.sol, TestnetDemoOracle.sol, mocks
│   ├── test/                   FHEVM contract tests
│   ├── scripts/                deploy, smoke and privacy scripts for BSC Testnet
│   └── deployments/            live addresses, ABIs and smoke-test log
├── web/                        Next.js 16 app
│   ├── src/app/                pages: / /dashboard /app /markets /analytics /docs /security /about
│   ├── src/app/api/            backend routes
│   ├── src/components/         UI components
│   ├── src/lib/                contracts, Zama SDK, math, i18n, server helpers
│   └── scripts/                ABI export, unit tests, wallet E2E harness
├── docs/                       documentation and screenshot assets
└── .github/                    CI workflow, issue and PR templates
```

## Known limitations

- **Testnet only.** Runs on BNB Smart Chain Testnet with test tokens. The demo oracle is permissionless so anyone can simulate price moves; it is not suitable for mainnet.
- **A liquidator does not repay the debt.** On liquidation the borrower's collateral goes to the settler and the debt is written off against vault liquidity.
- **A liquidation check temporarily locks the position.** `checkLiquidation` is permissionless, and while a check is pending the borrower's deposit, borrow, repay and withdraw calls revert until the check is settled. There is no timeout in the current contract.
- **Rate limiting uses an in-memory fallback.** Upstash Redis is supported but not configured on the live deployment, so limits are per server instance.
- **The Skill Agent is rule-based.** It matches questions against a built-in knowledge base. An optional LLM rephrasing step exists in the code but is only used when an AI API key is configured.
- **Roadmap markets are not live.** Only cWBNB / cUSDCMock exists onchain.
- **Not audited.** All tests are the project's own.

## Roadmap

- Replace the demo oracle with a Chainlink or Pyth BNB/USD adapter behind `IPriceOracle`.
- Use a real confidential WBNB wrapper instead of open-mint test cWBNB.
- Require liquidators to repay debt, add a liquidation incentive, and add a timeout so an unsettled check cannot lock a position indefinitely.
- More confidential markets (shown as roadmap on the Markets page).
- External audit, fuzzing and invariant testing before any mainnet deployment.

## Documentation

| Page | What it covers |
| --- | --- |
| [Architecture](docs/architecture.md) | Components, data flow, indexer, RPC failover |
| [Smart contracts](docs/contracts.md) | Contract functions, parameters, liquidation design |
| [API reference](docs/api.md) | Every backend route, parameters and examples |
| [Security and privacy model](docs/security-and-privacy.md) | What is encrypted, ACLs, threat notes, known limits |
| [Testing](docs/testing.md) | Test suites, CI, live transaction evidence |
| [User guide](docs/user-guide.md) | Step-by-step guide for using the app |
| [Deployment](docs/deployment.md) | Contracts and web deployment, environment variables |
| [Screenshots](docs/screenshots.md) | Index of all captured screens |

## Contributing and security

See [CONTRIBUTING.md](CONTRIBUTING.md) and [SECURITY.md](SECURITY.md).

## License

The contracts directory carries the BSD 3-Clause Clear license inherited from the Zama Hardhat template ([contracts/LICENSE](contracts/LICENSE)). No separate license has been chosen for the rest of the repository.

---

<div align="center">
Built by <b>Daniel Ocheli</b> · <a href="https://github.com/demir-sama">@demir-sama</a> · <a href="https://offbook-eight.vercel.app">Live demo</a>
</div>
