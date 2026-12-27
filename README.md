# OffBook (OffBookVault)

Self-custodial confidential borrowing on BNB Smart Chain Testnet (chain id 97) using Zama FHEVM and ERC-7984.
Collateral: test cWBNB. Debt: cUSDCMock. BNB Chain Privacy Hackathon, Zama Confidential Onchain Finance track.

## Layout
- `contracts/`: Hardhat 3 + @fhevm/solidity project (from zama-ai/fhevm-hardhat-template)
- `web/`: Next.js frontend (Day 4)
- `docs/DAY1.md`: verified BSC testnet addresses, package versions, and the decryption pattern

## Contracts quick start
```
cd contracts
npm ci
npx hardhat build
npx hardhat test
```

Never commit private keys. The `bscTestnet` network reads `BSC_TESTNET_PRIVATE_KEY` and optional `BSC_TESTNET_RPC_URL` from the environment.
