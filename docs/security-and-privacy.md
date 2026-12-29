# Security and privacy model

> OffBook is a hackathon testnet project. The tests described here are the project's own. **It has not been independently audited.**

## What OffBook protects

OffBook hides the **size and risk** of each loan: collateral, debt, loan-to-value ratio, liquidation price and distance to liquidation.

It does **not** hide:

- which wallet interacted with the vault, and when;
- that a deposit, borrow, repay, withdraw or liquidation check happened (event names are public);
- the public BNB/USD oracle price;
- whether a borrower currently has a pending liquidation check, and the published yes/no liquidation results;
- public ERC-20 steps taken before wrapping USDCMock into confidential cUSDCMock.

## Confidentiality matrix

| Data | Onchain storage | Borrower (owner) | Public / bots / other wallets |
| --- | --- | --- | --- |
| Collateral | Encrypted `euint64` handle | Decrypts with an EIP-712 permit | Ciphertext handle only |
| Debt | Encrypted `euint64` handle | Decrypts with an EIP-712 permit | Ciphertext handle only |
| Current LTV | Not stored; computed on ciphertext | Computed locally after decryption | Hidden |
| Liquidation price | Not stored | Computed locally after decryption | Hidden |
| Liquidation result | `ebool`, permanently publicly decryptable once a check marks it so | Sees the boolean | Sees the boolean only |
| Oracle price | Public | Public | Public |
| Events | Ciphertext handles, never cleartext amounts | — | Handles only |

## Design choices

- **No limit errors on refused actions.** A borrow or withdrawal that would break the 75% limit does not revert. `FHE.select` replaces the amount with an encrypted zero, so the outcome of the transaction does not tell observers whether the limit was hit.
- **Strict access control.** Position handles are allowed (`FHE.allow`) only to the vault and the owning borrower. Only the liquidation boolean is ever marked publicly decryptable.
- **Custody.** Deposited collateral and supplied liquidity are held by the OffBook vault contract. The vault has no admin or owner functions and releases funds according to its withdrawal and liquidation rules.
- **Owner-only decryption in the browser.** The Zama SDK keeps permits and keys in memory only. Switching accounts clears the decrypted session. The dashboard includes a second-wallet privacy test that shows another account being refused.
- **Settlement safety.** `settleLiquidation` checks that a check is pending and that the request id matches, verifies the KMS signature over the flag with `FHE.checkSignatures`, and releases the lock before transferring tokens. The vault uses `nonReentrant`.
- **Precision.** Collateral, debt and price use 6 decimals. Comparisons widen to `euint128` and multiply before dividing. Tests cover the 74.9%, 75.0% and 75.1% boundaries.
- **Backend isolation.** The indexer stores public events and handles only. The app does not send decrypted positions, permits or private keys to the OffBook backend. Decryption requests go to the Zama relayer, and questions submitted to the Skill Agent go to the OffBook backend.
- **RPC proxy hardening.** `/api/rpc` only forwards an allow-listed set of JSON-RPC methods and rate limits clients.
- **HTTP headers.** `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: strict-origin-when-cross-origin` and a restrictive `Permissions-Policy`.
- **Secrets.** Deployer keys are read from environment variables only and are never committed. See [`.env.example`](../.env.example).

## Known limitations

| Limitation | Impact |
| --- | --- |
| Liquidator does not repay debt | On liquidation the settler receives the borrower's collateral and the debt is written off against vault liquidity. There is no liquidation incentive model or bad-debt accounting yet. |
| Permissionless check can lock a position | Anyone can call `checkLiquidation` on any borrower. While the check is pending, that borrower's deposit, borrow, repay and withdraw revert. There is no timeout, so an unsettled check can block the position until someone settles it. The lock itself reveals no position data. |
| Permissionless demo oracle | Anyone can change the testnet price. Fine for demos, not for mainnet. |
| Open-mint test collateral | `CWBNB.faucetMint` lets anyone mint test collateral. |
| No admin controls | There is no way to pause the vault or change parameters. |
| In-memory rate limiting | Without Upstash Redis, limits are counted per server instance. |
| Testnet only | Not intended for real funds. |

## Mainnet readiness checklist

- Chainlink or Pyth price adapter behind `IPriceOracle`, with staleness and bounds checks.
- Real confidential WBNB wrapper instead of test CWBNB.
- Liquidation requires debt repayment, with an incentive and bad-debt accounting.
- Timeout or bond for liquidation checks so positions cannot be locked indefinitely.
- External audit, fuzzing and invariant testing, ACL review, and monitoring of pending checks.

## Reporting a vulnerability

See [SECURITY.md](../SECURITY.md).
