# Deployment

## Contracts (BNB Smart Chain Testnet, chain id 97)

The live deployment is recorded in [`contracts/deployments/bscTestnet.json`](../contracts/deployments/bscTestnet.json).

```bash
cd contracts
npm ci
npx hardhat build

# The deployer key is read from the environment by hardhat.config.ts and never printed.
BSC_TESTNET_PRIVATE_KEY=0x... npx hardhat run scripts/deploy-bsc-testnet.ts --network bscTestnet
```

Optional variables:

| Name | Purpose |
| --- | --- |
| `BSC_TESTNET_RPC_URL` | RPC override (default `https://bsc-testnet-rpc.publicnode.com`) |
| `OFFBOOK_FUND_USDC` | USDCMock amount (6 decimals) to mint, wrap and supply as vault liquidity (default 10,000 USDC; `0` skips) |
| `OFFBOOK_REDEPLOY=1` | Deploy fresh contracts even if a previous record exists |
| `SEPOLIA_RPC_URL_PUBLIC` | Sepolia RPC used by the Zama node client for key verification |

The deploy script is idempotent: recorded deployments are reused when they still have code.

After deploying, export ABIs for the web app if needed:

```bash
cd ../web
node scripts/export-abi.mjs
```

## Web app (Vercel)

The production site is deployed from this repository to Vercel with **Root Directory = `web`**.

```bash
cd web
npm ci
npm run build
npm run start
```

The app defaults to the live contract addresses, so no environment variables are required. Optional ones are listed in [`.env.example`](../.env.example) and [`web/.env.example`](../web/.env.example):

| Name | Where | Purpose |
| --- | --- | --- |
| `NEXT_PUBLIC_CWBNB_ADDRESS`, `NEXT_PUBLIC_VAULT_ADDRESS`, `NEXT_PUBLIC_ORACLE_ADDRESS` | Browser | Override contract addresses |
| `NEXT_PUBLIC_CUSDC_MOCK_ADDRESS`, `NEXT_PUBLIC_USDC_MOCK_ADDRESS` | Browser | Override Zama token addresses |
| `NEXT_PUBLIC_BSC_TESTNET_RPC_URL` | Browser | Direct public RPC fallback |
| `NEXT_PUBLIC_WALLETCONNECT_PROJECT_ID` | Browser | Optional WalletConnect project id |
| `BSC_TESTNET_RPC_URL` | Server | Extra RPC tried first by the server failover pool |
| `DATABASE_URL` | Server | Neon Postgres connection string for the event index |
| `UPSTASH_REDIS_REST_URL`, `UPSTASH_REDIS_REST_TOKEN` | Server | Distributed rate limiting and cache; in-memory fallback if unset |
| `AI_GATEWAY_API_KEY` or `OPENAI_API_KEY`, `ASSISTANT_MODEL` | Server | Optional LLM rephrasing for the Skill Agent |

Never commit real values. `.env` files are git-ignored.
