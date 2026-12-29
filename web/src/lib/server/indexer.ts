import { decodeEventLog, toHex, type Address, type Hex } from "viem";
import { addresses, BSC_TESTNET_CHAIN_ID, contractsDeployed, VAULT_DEPLOY_BLOCK } from "@/lib/deployments";
import { offBookVaultAbi } from "@/lib/abi/OffBookVault";
import { testnetDemoOracleAbi } from "@/lib/abi/TestnetDemoOracle";
import { rpcCall } from "./rpc";
import { ensureSchema, getDb } from "./db";
import { acquireLock } from "./redis";

const CHUNK_SIZE = 2_000n;
const SUB_CHUNK_SIZE = 500n;
const MAX_BLOCKS_PER_SYNC = 20_000n;
const MAX_FIRST_SCAN_BLOCKS = 45_000n;

type RawLog = {
  address: string;
  topics: Hex[];
  data: Hex;
  blockNumber: Hex;
  transactionHash: Hex;
  logIndex: Hex;
};

type ChunkScanResult = {
  logs: RawLog[];
  lastCompleteBlock: bigint | null;
  complete: boolean;
};

export const EVENT_LABELS: Record<string, string> = {
  CollateralDeposited: "Encrypted deposit",
  Borrowed: "Encrypted borrow",
  Repaid: "Encrypted repay",
  CollateralWithdrawn: "Encrypted withdraw",
  LiquidationCheckRequested: "Blind liquidation check",
  LiquidationCheckHealthy: "Check settled: healthy",
  VaultLiquidated: "Vault liquidated",
  LiquidityFunded: "Vault liquidity funded",
};

export type SyncResult = {
  ok: boolean;
  skipped?: boolean;
  partial?: boolean;
  reason?: string;
  syncedFrom: string | null;
  syncedTo: string | null;
  insertedEvents: number;
  insertedOracleSnapshots: number;
  totalEvents: number;
};

async function fetchRangeWithFallback(contract: Address, start: bigint, end: bigint): Promise<RawLog[]> {
  try {
    const logs = await rpcCall<RawLog[]>("eth_getLogs", [
      { address: contract, fromBlock: toHex(start), toBlock: toHex(end) },
    ]);
    return Array.isArray(logs) ? logs : [];
  } catch (err) {
    // If the range is larger than SUB_CHUNK_SIZE, split into smaller sub-chunks so nodes with strict range caps succeed.
    if (end - start + 1n <= SUB_CHUNK_SIZE) throw err;
    const out: RawLog[] = [];
    for (let s = start; s <= end; s += SUB_CHUNK_SIZE) {
      const e = s + SUB_CHUNK_SIZE - 1n > end ? end : s + SUB_CHUNK_SIZE - 1n;
      const subLogs = await rpcCall<RawLog[]>("eth_getLogs", [
        { address: contract, fromBlock: toHex(s), toBlock: toHex(e) },
      ]);
      if (Array.isArray(subLogs)) out.push(...subLogs);
    }
    return out;
  }
}

/**
 * Fetches logs sequentially in bounded chunks. Stops at the first unrecoverable chunk failure
 * and returns lastCompleteBlock so the caller NEVER advances the cursor past missed events.
 */
async function fetchLogsChunked(contract: Address, fromBlock: bigint, toBlock: bigint): Promise<ChunkScanResult> {
  const logs: RawLog[] = [];
  let lastCompleteBlock: bigint | null = null;
  for (let start = fromBlock; start <= toBlock; start += CHUNK_SIZE) {
    const end = start + CHUNK_SIZE - 1n > toBlock ? toBlock : start + CHUNK_SIZE - 1n;
    try {
      const chunkLogs = await fetchRangeWithFallback(contract, start, end);
      logs.push(...chunkLogs);
      lastCompleteBlock = end;
    } catch {
      return { logs, lastCompleteBlock, complete: false };
    }
  }
  return { logs, lastCompleteBlock, complete: true };
}

/**
 * Incrementally syncs OffBookVault and TestnetDemoOracle events from BSC Testnet into Neon Postgres.
 * Guarded by a 15-second distributed lock so hot traffic never double-queries RPCs.
 * Privacy invariant: zero plaintext collateral, debt, or LTV values exist onchain or in Postgres.
 */
export async function syncEvents(options?: { force?: boolean }): Promise<SyncResult> {
  const sql = getDb();
  if (!sql || !contractsDeployed) {
    return {
      ok: false,
      skipped: true,
      reason: !sql ? "DATABASE_URL not configured" : "Contracts not deployed",
      syncedFrom: null,
      syncedTo: null,
      insertedEvents: 0,
      insertedOracleSnapshots: 0,
      totalEvents: 0,
    };
  }

  await ensureSchema();

  const locked = options?.force ? true : await acquireLock("offbook:indexer:sync-lock", 15);
  if (!locked) {
    const countRows = await sql`SELECT COUNT(*)::int AS count FROM vault_events`;
    const stateRows = await sql`SELECT last_synced_block::text AS block FROM indexer_state WHERE chain_id = ${BSC_TESTNET_CHAIN_ID}`;
    const last = (stateRows[0]?.block as string | undefined) ?? null;
    return {
      ok: true,
      skipped: true,
      reason: "Recent sync lock active (15s TTL)",
      syncedFrom: last,
      syncedTo: last,
      insertedEvents: 0,
      insertedOracleSnapshots: 0,
      totalEvents: Number(countRows[0]?.count ?? 0),
    };
  }

  const latestHex = await rpcCall<Hex>("eth_blockNumber");
  const latestBlock = BigInt(latestHex);

  const stateRows = await sql`SELECT last_synced_block::text AS block FROM indexer_state WHERE chain_id = ${BSC_TESTNET_CHAIN_ID}`;
  const prevSynced = stateRows[0]?.block ? BigInt(stateRows[0].block as string) : null;

  let fromBlock: bigint;
  if (prevSynced !== null) {
    fromBlock = prevSynced + 1n;
  } else {
    const floor = latestBlock > MAX_FIRST_SCAN_BLOCKS ? latestBlock - MAX_FIRST_SCAN_BLOCKS : 0n;
    fromBlock = VAULT_DEPLOY_BLOCK >= floor ? VAULT_DEPLOY_BLOCK : floor;
  }

  // Bound per-invocation catch-up so long idle gaps never time out serverless functions.
  const scanToBlock =
    fromBlock + MAX_BLOCKS_PER_SYNC - 1n < latestBlock ? fromBlock + MAX_BLOCKS_PER_SYNC - 1n : latestBlock;

  let insertedEvents = 0;
  let insertedOracleSnapshots = 0;
  let advancedTo: bigint | null = prevSynced;
  let partial = false;

  if (fromBlock <= scanToBlock) {
    const [vaultScan, oracleScan] = await Promise.all([
      fetchLogsChunked(addresses.vault, fromBlock, scanToBlock),
      fetchLogsChunked(addresses.oracle, fromBlock, scanToBlock),
    ]);

    for (const log of vaultScan.logs) {
      try {
        const decoded = decodeEventLog({
          abi: offBookVaultAbi,
          data: log.data,
          topics: log.topics as [Hex, ...Hex[]],
        });
        const eventName = decoded.eventName;
        if (!EVENT_LABELS[eventName]) continue;
        const args = (decoded.args ?? {}) as Record<string, unknown>;
        const borrower = typeof args.borrower === "string" ? args.borrower.toLowerCase() : null;
        const requestId = args.requestId !== undefined ? String(args.requestId) : null;
        const blockNum = BigInt(log.blockNumber);
        const logIndex = Number(BigInt(log.logIndex));
        const id = `${BSC_TESTNET_CHAIN_ID}-${log.transactionHash.toLowerCase()}-${logIndex}`;

        // Safe public metadata only (ciphertext handles, request IDs, public oracle price at check)
        const safePayload: Record<string, string> = {};
        for (const [k, v] of Object.entries(args)) {
          if (typeof v === "bigint") safePayload[k] = v.toString();
          else if (typeof v === "string") safePayload[k] = v;
        }

        const inserted = await sql`
          INSERT INTO vault_events (id, chain_id, block_number, tx_hash, log_index, event_name, borrower, request_id, payload_json)
          VALUES (
            ${id},
            ${BSC_TESTNET_CHAIN_ID},
            ${blockNum.toString()},
            ${log.transactionHash.toLowerCase()},
            ${logIndex},
            ${eventName},
            ${borrower},
            ${requestId},
            ${JSON.stringify(safePayload)}::jsonb
          )
          ON CONFLICT (id) DO NOTHING
          RETURNING id
        `;
        if (inserted.length > 0) insertedEvents++;
      } catch {
        // Ignore unrecognized logs
      }
    }

    for (const log of oracleScan.logs) {
      try {
        const decoded = decodeEventLog({
          abi: testnetDemoOracleAbi,
          data: log.data,
          topics: log.topics as [Hex, ...Hex[]],
        });
        if (decoded.eventName !== "DemoPriceUpdated") continue;
        const args = decoded.args as { oldPrice: bigint; newPrice: bigint; triggeredBy: Address };
        const blockNum = BigInt(log.blockNumber);
        const logIndex = Number(BigInt(log.logIndex));
        const id = `${BSC_TESTNET_CHAIN_ID}-${log.transactionHash.toLowerCase()}-${logIndex}`;
        const inserted = await sql`
          INSERT INTO oracle_snapshots (id, block_number, tx_hash, old_price, new_price, triggered_by)
          VALUES (
            ${id},
            ${blockNum.toString()},
            ${log.transactionHash.toLowerCase()},
            ${args.oldPrice.toString()},
            ${args.newPrice.toString()},
            ${args.triggeredBy.toLowerCase()}
          )
          ON CONFLICT (id) DO NOTHING
          RETURNING id
        `;
        if (inserted.length > 0) insertedOracleSnapshots++;
      } catch {
        // Ignore
      }
    }

    // Only advance cursor to the highest block contiguously scanned by BOTH vault and oracle scans.
    partial = !vaultScan.complete || !oracleScan.complete || scanToBlock < latestBlock;
    if (vaultScan.lastCompleteBlock !== null && oracleScan.lastCompleteBlock !== null) {
      const safeCursor =
        vaultScan.lastCompleteBlock < oracleScan.lastCompleteBlock
          ? vaultScan.lastCompleteBlock
          : oracleScan.lastCompleteBlock;
      advancedTo = safeCursor;
      await sql`
        INSERT INTO indexer_state (chain_id, last_synced_block, updated_at)
        VALUES (${BSC_TESTNET_CHAIN_ID}, ${safeCursor.toString()}, NOW())
        ON CONFLICT (chain_id) DO UPDATE
        SET last_synced_block = GREATEST(indexer_state.last_synced_block, EXCLUDED.last_synced_block),
            updated_at = NOW()
      `;
    }
  }

  const countRows = await sql`SELECT COUNT(*)::int AS count FROM vault_events`;
  return {
    ok: true,
    ...(partial ? { partial: true } : {}),
    syncedFrom: fromBlock.toString(),
    syncedTo: (advancedTo ?? scanToBlock).toString(),
    insertedEvents,
    insertedOracleSnapshots,
    totalEvents: Number(countRows[0]?.count ?? 0),
  };
}
