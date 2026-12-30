# API reference

Base URL (live): `https://offbook-eight.vercel.app`

All routes are Next.js route handlers in [`web/src/app/api`](../web/src/app/api). They serve public data only. Rate limits: 600 requests/minute per client for `/api/rpc`, 60 requests/minute for the other routes. Exceeding a limit returns HTTP 429.

## `POST /api/rpc`

Allow-listed JSON-RPC proxy for BNB Smart Chain Testnet with failover across public upstreams. CORS is enabled (`access-control-allow-origin: *`), so a wallet can be pointed at this URL.

Allowed methods: `eth_chainId`, `eth_blockNumber`, `eth_call`, `eth_getBalance`, `eth_getCode`, `eth_getStorageAt`, `eth_getLogs`, `eth_getTransactionReceipt`, `eth_getTransactionByHash`, `eth_estimateGas`, `eth_gasPrice`, `eth_maxPriorityFeePerGas`, `eth_feeHistory`, `eth_getBlockByNumber`, `eth_getBlockByHash`, `eth_getTransactionCount`, `eth_sendRawTransaction`, `eth_syncing`, `eth_accounts`, `net_version`, `web3_clientVersion`.

- Batches: up to 25 requests.
- A single disallowed method returns HTTP 403 with JSON-RPC error `-32601`.
- Payloads larger than 256 KB return HTTP 413.
- Invalid JSON returns HTTP 400 with `-32700`.
- `GET /api/rpc` describes the proxy. `OPTIONS` supports CORS preflight.

```bash
curl -s https://offbook-eight.vercel.app/api/rpc \
  -H 'content-type: application/json' \
  -d '{"jsonrpc":"2.0","id":1,"method":"eth_chainId","params":[]}'
# {"jsonrpc":"2.0","id":1,"result":"0x61"}
```

## `GET /api/health`

Status of the chain connection, latest block, deployed contract addresses, demo oracle price, Zama relayer reachability, Neon Postgres and Redis mode.

```bash
curl -s https://offbook-eight.vercel.app/api/health
```

## `GET /api/stats`

Aggregate counts of indexed encrypted operations (deposits, borrows, repays, withdrawals, liquidation checks, liquidations), unique borrowers, and recent oracle snapshots.

## `GET /api/activity`

Recent `OffBookVault` events, newest first, with BscScan links.

| Query | Default | Notes |
| --- | --- | --- |
| `event` | all | Filter by event name |
| `borrower` | all | Filter by address; invalid address returns 400 |
| `limit` | 25 | 1 to 100 |
| `offset` | 0 | 0 to 10,000 |

```bash
curl -s 'https://offbook-eight.vercel.app/api/activity?limit=5&offset=5'
```

Response includes `source`: `neon-postgres` or `rpc-fallback`.

## `GET /api/stream`

Server-Sent Events stream of vault activity. Sends a snapshot first, then new events, with heartbeats. Each connection lasts up to 55 seconds.

```bash
curl -N https://offbook-eight.vercel.app/api/stream
```

## `GET /api/borrower/[address]`

Public information for one address: position ciphertext handles, pending liquidation check state, token operator status and recent events. Handles are identifiers; the API cannot decrypt them. Invalid address returns 400.

## `GET /api/keeper`

Read-only monitor that lists pending liquidation checks for known borrowers, with request id, flag handle and the oracle price at request time. It does not send transactions. If the RPC is unavailable it returns HTTP 502 with `status: "degraded"`.

## `GET` / `POST /api/indexer/sync`

Runs an incremental sync of vault events into Neon Postgres. Safe to call repeatedly.

## `POST /api/assistant`

The OffBook Skill Agent. It is a **rule-based** guide: it scores the question against a built-in knowledge base and returns a written answer, optional steps, links and live stats. It is not an LLM by default. The route can optionally rephrase the rule-based answer with an LLM if `AI_GATEWAY_API_KEY` or `OPENAI_API_KEY` is configured; otherwise the rule-based answer is returned unchanged.

| Field | Type | Notes |
| --- | --- | --- |
| `message` | string | Required, 1 to 1,000 characters |
| `lang` | `"en"` \| `"zh"` | Optional |
| `history` | array | Optional, up to 20 previous messages |

```bash
curl -s -X POST https://offbook-eight.vercel.app/api/assistant \
  -H 'content-type: application/json' \
  -d '{"message":"How do I borrow?","lang":"en"}'
```

Invalid JSON or an invalid body returns 400.
