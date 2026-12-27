# OffBook web

Next.js App Router frontend for OffBook on BNB Smart Chain Testnet (chain id 97).

## Run
```
cd web
npm ci
npm run dev
```

## Wire deployed contracts
After `contracts/scripts/deploy-bsc-testnet.ts` writes `contracts/deployments/bscTestnet.json`, either set these in Vercel / `web/.env.local` (see `.env.example`):

- `NEXT_PUBLIC_CWBNB_ADDRESS`
- `NEXT_PUBLIC_ORACLE_ADDRESS`
- `NEXT_PUBLIC_VAULT_ADDRESS`

or paste the addresses into `src/lib/deployments.ts` (`fallbackDeployments`). Env vars win over the fallback file.

ABIs are exported from the Hardhat artifacts:
```
npm run abi
```

## Checks
```
npm run lint
npm run typecheck
npm run build
```
