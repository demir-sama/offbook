# Smart contracts

Source: [`contracts/contracts`](../contracts/contracts). Compiler: Solidity `^0.8.27`. Libraries: `@fhevm/solidity` 0.14.9 and OpenZeppelin Confidential Contracts 0.5.3 (ERC-7984).

## OffBookVault

[`OffBookVault.sol`](../contracts/contracts/OffBookVault.sol) holds one encrypted position per borrower: collateral (cWBNB) and debt (cUSDCMock).

### Parameters

| Constant | Value | Meaning |
| --- | --- | --- |
| `MAX_LTV_BPS` | 7500 | Borrowing and withdrawals must keep LTV at or below 75% |
| `LIQUIDATION_LTV_BPS` | 8000 | A position is liquidatable when LTV is above 80% |
| `TOKEN_DECIMALS` | 6 | Both tokens must use 6 decimals |
| `ORACLE_DECIMALS` | 6 | Oracle prices must use 6 decimals |
| `MAX_ORACLE_PRICE` | 1,000,000,000,000 | Upper bound on accepted oracle price |

The constructor takes the collateral token, the debt token and an `IPriceOracle`, and rejects zero addresses or tokens that are not 6 decimals. The vault contract holds deposited collateral and lending liquidity. The vault has no admin or owner functions.

### Functions

| Function | Who | What it does |
| --- | --- | --- |
| `fundLiquidity(encAmount, proof)` | Anyone | Supplies cUSDCMock liquidity that borrows are paid from. Not withdrawable. |
| `deposit(encAmount, proof)` | Borrower | Pulls encrypted cWBNB into the vault and credits the amount actually moved. |
| `borrow(encAmount, proof)` | Borrower | Pays out cUSDCMock if the new debt stays within 75% LTV. Otherwise `FHE.select` borrows an encrypted zero and the transaction still succeeds. Also capped by vault liquidity. |
| `repay(encAmount, proof)` | Borrower | Repays debt, capped at the outstanding debt with `FHE.min`. |
| `withdraw(encAmount, proof)` | Borrower | Returns collateral only if the amount is available and the remaining position stays within 75% LTV; otherwise withdraws an encrypted zero. |
| `checkLiquidation(borrower)` | Anyone | Computes on ciphertext whether debt > 0 and LTV > 80%, stores the boolean, makes only that boolean publicly decryptable, and locks the position. |
| `settleLiquidation(borrower, requestId, clearFlag, proof)` | Anyone | Verifies the KMS proof with `FHE.checkSignatures`, releases the lock, and if the flag is true sends the borrower's collateral to the settler and resets collateral and debt to encrypted zero. |
| `getPositionHandles(user)`, `confidentialCollateralOf(user)`, `confidentialDebtOf(user)` | Anyone (read) | Return ciphertext handles. Only the vault and the owner can decrypt them. |
| `pendingLiquidationCheck`, `pendingRequestId`, `pendingLiquidationFlag`, `pendingCheckPrice` | Anyone (read) | Public state of a pending check. |

`deposit`, `borrow`, `repay` and `withdraw` use the `whenNoPendingCheck` modifier and revert with `LiquidationCheckPending` while a check is pending for that borrower.

### Events

`CollateralDeposited`, `Borrowed`, `Repaid`, `CollateralWithdrawn`, `LiquidityFunded`, `LiquidationCheckRequested`, `LiquidationCheckHealthy`, `VaultLiquidated`. Amount fields in events are ciphertext handles (`euint64`), not cleartext numbers.

### Liquidation design

```mermaid
stateDiagram-v2
  [*] --> Open: deposit / borrow
  Open --> CheckPending: checkLiquidation(borrower)
  CheckPending --> Open: settle, flag = false
  CheckPending --> Liquidated: settle, flag = true
  Open --> Open: repay / withdraw / borrow
  Liquidated --> [*]
```

1. Anyone calls `checkLiquidation(borrower)`. It reverts only if a check is already pending for that borrower.
2. The vault compares `debt × price scale × 10,000` with `collateral × price × 8,000` on ciphertext, requires debt > 0, and marks the resulting boolean publicly decryptable.
3. Anyone fetches the boolean and its KMS proof from the Zama relayer.
4. Anyone calls `settleLiquidation`. The proof is checked against the stored flag handle and request id. The lock is released before any token transfer.
5. If liquidatable, all of the borrower's collateral is transferred to the settler and the debt is written off.

## CWBNB

[`CWBNB.sol`](../contracts/contracts/CWBNB.sol) is an ERC-7984 confidential test token with 6 decimals and an open `faucetMint(to, amount)` so testers can get collateral. It is testnet-only.

## TestnetDemoOracle

[`TestnetDemoOracle.sol`](../contracts/contracts/TestnetDemoOracle.sol) implements `IPriceOracle` and returns a BNB/USD price with 6 decimals (baseline $600). `dropPriceBps`, `setPrice` and `resetPrice` are permissionless so anyone can simulate price moves in the demo. It must be replaced before mainnet.

## External Zama tokens

| Token | Address |
| --- | --- |
| cUSDCMock (ERC-7984 wrapper) | [`0xbD875FBC6048461f703691793049Da082CeF9e78`](https://testnet.bscscan.com/address/0xbD875FBC6048461f703691793049Da082CeF9e78) |
| USDCMock (ERC-20 underlying) | [`0xF468c93b4F9c5Fc72698d0674B7C5c61ceD124DC`](https://testnet.bscscan.com/address/0xF468c93b4F9c5Fc72698d0674B7C5c61ceD124DC) |

## Known contract limits

- The settler of a liquidation receives the collateral without repaying the borrower's debt. The debt is written off against vault liquidity.
- Because `checkLiquidation` is permissionless and has no timeout, anyone can start a check on a healthy position and leave it unsettled, which blocks that borrower's deposit, borrow, repay and withdraw until someone settles it.
- Fixing either requires a contract change and redeploy. The deployed contracts are unchanged.
