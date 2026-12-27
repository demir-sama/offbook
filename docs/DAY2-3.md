# OffBook — Day 2–3 local build (Dec 27, 2026)

## Contracts
- `contracts/contracts/CWBNB.sol`: ERC-7984 test collateral, 6 decimals, open `faucetMint(address to, uint64 amount)`, max 1,000 cWBNB per call.
- `contracts/contracts/interfaces/IPriceOracle.sol`: `getPrice() -> (uint64 price, uint8 priceDecimals)`, 6 decimals.
- `contracts/contracts/TestnetDemoOracle.sol`: TESTNET DEMO ONLY, starts at $600.00. `dropPriceBps`, `setPrice`, `resetPrice` are callable by anyone for the demo. Max price 1,000,000 USD.
- `contracts/contracts/OffBookVault.sol`: `MAX_LTV_BPS = 7500`, `LIQUIDATION_LTV_BPS = 8000`.
- Local test mocks: `mocks/MockCUSDC.sol`, `mocks/MockPriceOracle.sol`, `mocks/MockBadDecimalsToken.sol`.

## ERC-7984 0.5.3 notes
- Operator approval: `setOperator(address operator, uint48 until)`, `until` is a Unix timestamp.
- Pull: `confidentialTransferFrom(address from, address to, euint64 amount)`; caller must be an operator and allowed on the handle (`FHE.allowTransient(amount, token)`).
- A transfer that exceeds the balance moves an encrypted zero and returns the amount moved. The vault credits/debits the returned amount, so debt only grows by cUSDCMock actually paid out.

## Liquidation
- `checkLiquidation(borrower)` marks only the boolean publicly decryptable.
- Anyone fetches cleartext + KMS proof from the relayer, then calls `settleLiquidation(borrower, requestId, clearFlag, proof)`.
- Seized cWBNB goes to the settler (`msg.sender`); borrower collateral and debt reset to encrypted zero.

## Deploy
```
cd contracts
BSC_TESTNET_PRIVATE_KEY=0x... npx hardhat run scripts/deploy-bsc-testnet.ts --network bscTestnet
```
Writes `deployments/bscTestnet.json` and ABI exports in `deployments/abi/`.
Liquidity: mint USDCMock -> approve cUSDCMock -> `cUSDCMock.wrap(deployer, amount)` -> `cUSDCMock.setOperator(vault, until)` -> `vault.fundLiquidity(handle, proof)`.
