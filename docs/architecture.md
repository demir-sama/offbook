# Architecture

OffBook has three parts: confidential smart contracts on BNB Smart Chain Testnet, a Next.js web app that encrypts and decrypts in the browser, and a small backend of Next.js route handlers that indexes and serves **public** onchain data.

## Components

```mermaid
flowchart TB
  subgraph Client["Browser"]
    Pages["Pages<br/>/ · /dashboard · /app · /markets · /analytics<br/>/docs · /security · /about"]
    Wallet["wagmi + viem<br/>injected / EIP-6963 wallets"]
    Zama["@zama-fhe/sdk<br/>encrypt inputs · user decryption"]
    Pages --> Wallet
    Pages --> Zama
  end

  subgraph Server["Next.js route handlers (Vercel)"]
    Proxy["/api/rpc"]
    Reads["/api/health · /api/stats · /api/activity<br/>/api/stream · /api/borrower/:address · /api/keeper"]
    Sync["/api/indexer/sync"]
    Agent["/api/assistant"]
    Cache["Rate limit + cache<br/>Upstash Redis if configured,<br/>otherwise in-memory per instance"]
    PG[("Neon Postgres<br/>vault_events · oracle_snapshots · indexer_state")]
    Reads --> PG
    Sync --> PG
    Proxy -.-> Cache
    Reads -.-> Cache
  end

  subgraph Chain["BNB Smart Chain Testnet (97)"]
    Vault["OffBookVault"]
    Tokens["CWBNB · cUSDCMock (ERC-7984)"]
    Oracle["TestnetDemoOracle"]
    Vault --- Tokens
    Vault --- Oracle
  end

  Relayer["Zama Relayer / KMS<br/>relayer.testnet.zama.org"]
  Upstreams["BSC Testnet RPC upstreams<br/>with failover"]

  Wallet -- "signed transactions" --> Vault
  Wallet -- "reads, receipts" --> Proxy
  Pages -- "public data" --> Reads
  Zama <-- "input proofs, decryption" --> Relayer
  Proxy --> Upstreams
  Reads --> Upstreams
  Sync --> Upstreams
```

## Frontend

- **Framework:** Next.js 16 App Router, React 19, TypeScript, Tailwind CSS 4, Motion for animation.
- **Wallets:** wagmi 3 and viem 2. The wallet modal lists injected and EIP-6963 wallets, including MetaMask and Coinbase Wallet.
- **Encryption:** `@zama-fhe/sdk` 3.10.0 with the `bscTestnet` preset. Amounts are encrypted in the browser and sent with an input proof.
- **Decryption:** the borrower signs an EIP-712 permit; the SDK asks the Zama relayer to decrypt only handles the caller is allowed to read. Permits and keys are kept in memory only (`memoryStorage`), never in `localStorage` or IndexedDB.
- **Transaction sending:** before asking the wallet to sign, the app pre-fetches gas, gas price and nonce through `/api/rpc`, so wallet extensions do not need to make several pre-flight calls to their own RPC. Receipts are polled through `/api/rpc`. If a wallet reports that its RPC is rate limited, the app explains this and offers **Switch Wallet to Fast RPC**.
- **Personal Dashboard & UX:** dedicated `/dashboard` page (private loan hero summary, LTV gauge, returning-user detection, filterable personal vault history with CSV export, and stacked protocol activity mix), global `⌘K` Command Palette, floating Wallet Account Menu, transaction status toasts, custom 404 page, and branded Open Graph image (`/og-image.png`).
- **Preferences & Audio:** theme (light/dark), language (English/中文) and Web Audio tactile sound settings are stored in `localStorage`, with mobile Safari/WebKit unlock and background-recovery handling.

## Backend

The app does not send plaintext positions, decryption permits or private keys to the OffBook backend. The backend reads public chain data and serves it to the UI; it also receives questions sent to the Skill Agent.

| Concern | Implementation |
| --- | --- |
| RPC access | `/api/rpc` accepts only an allow-list of JSON-RPC methods, supports batches up to 25, and fails over across the BSC Testnet upstreams in `web/src/lib/deployments.ts`. `eth_sendRawTransaction` is allowed so a wallet can broadcast through the proxy. |
| Indexing | `web/src/lib/server/indexer.ts` reads `OffBookVault` logs in block chunks and stores them in Neon Postgres (`vault_events`), tracking progress in `indexer_state`. Oracle price changes are stored in `oracle_snapshots`. If Postgres is unavailable, activity falls back to reading logs over RPC. |
| Live updates | `/api/stream` is a Server-Sent Events endpoint that polls for new indexed events for up to 55 seconds per connection. |
| Rate limiting | `/api/rpc`: 600 requests per minute per client. Other API routes: 60 per minute. Uses Upstash Redis when `UPSTASH_REDIS_REST_URL` and `UPSTASH_REDIS_REST_TOKEN` are set; otherwise an in-memory sliding window. The live deployment currently reports `in-memory-fallback`. |
| Skill Agent | `/api/assistant` validates the request with Zod and answers from the rule-based engine in `web/src/lib/assistant-engine.ts`, adding live stats. An optional LLM rephrasing step runs only if `AI_GATEWAY_API_KEY` or `OPENAI_API_KEY` is set, and falls back to the rule-based answer on any failure. |
| Headers | `web/next.config.ts` sets `X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy` and `Permissions-Policy` on all routes. |

## Confidential transaction path

```mermaid
sequenceDiagram
  participant U as User
  participant B as Browser (Zama SDK)
  participant R as Zama Relayer
  participant V as OffBookVault
  participant C as FHEVM coprocessor / ACL

  U->>B: Enter amount
  B->>R: Request input encryption
  R-->>B: Handle + input proof
  B->>U: Ask wallet to sign transaction
  U->>V: deposit / borrow / repay / withdraw (handle, proof)
  V->>C: FHE add, compare, select on ciphertext
  C-->>V: Updated ciphertext handles
  V-->>B: Event with ciphertext handles
  U->>B: Click decrypt
  B->>U: Sign EIP-712 permit (once per session)
  B->>R: User decryption request
  R-->>B: Plaintext for the owner only
```

## Related pages

- [Smart contracts](contracts.md)
- [API reference](api.md)
- [Security and privacy model](security-and-privacy.md)
- [Deployment](deployment.md)
