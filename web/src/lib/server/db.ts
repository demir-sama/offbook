import { neon, type NeonQueryFunction } from "@neondatabase/serverless";
import { BSC_TESTNET_CHAIN_ID } from "@/lib/deployments";

let sqlClient: NeonQueryFunction<false, false> | null | undefined;
let schemaPromise: Promise<void> | null = null;

/** Returns the Neon serverless SQL client, or null when DATABASE_URL is not configured. */
export function getDb(): NeonQueryFunction<false, false> | null {
  if (sqlClient !== undefined) return sqlClient;
  const url = process.env.DATABASE_URL?.trim();
  if (!url) {
    sqlClient = null;
    return null;
  }
  sqlClient = neon(url);
  return sqlClient;
}

/** Idempotently bootstraps tables & indexes once per runtime instance. */
export async function ensureSchema(): Promise<boolean> {
  const sql = getDb();
  if (!sql) return false;
  if (!schemaPromise) {
    schemaPromise = (async () => {
      await sql`
        CREATE TABLE IF NOT EXISTS vault_events (
          id TEXT PRIMARY KEY,
          chain_id INT NOT NULL,
          block_number BIGINT NOT NULL,
          tx_hash TEXT NOT NULL,
          log_index INT NOT NULL,
          event_name TEXT NOT NULL,
          borrower TEXT,
          request_id TEXT,
          payload_json JSONB NOT NULL DEFAULT '{}'::jsonb,
          created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        )
      `;
      await sql`CREATE INDEX IF NOT EXISTS idx_vault_events_block_desc ON vault_events (block_number DESC, log_index DESC)`;
      await sql`CREATE INDEX IF NOT EXISTS idx_vault_events_event_name ON vault_events (event_name)`;
      await sql`CREATE INDEX IF NOT EXISTS idx_vault_events_borrower ON vault_events (borrower)`;
      await sql`
        CREATE TABLE IF NOT EXISTS oracle_snapshots (
          id TEXT PRIMARY KEY,
          block_number BIGINT NOT NULL,
          tx_hash TEXT NOT NULL,
          old_price BIGINT NOT NULL,
          new_price BIGINT NOT NULL,
          triggered_by TEXT,
          created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        )
      `;
      await sql`CREATE INDEX IF NOT EXISTS idx_oracle_snapshots_block_desc ON oracle_snapshots (block_number DESC)`;
      await sql`
        CREATE TABLE IF NOT EXISTS indexer_state (
          chain_id INT PRIMARY KEY,
          last_synced_block BIGINT NOT NULL,
          updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        )
      `;
    })().catch((err) => {
      schemaPromise = null;
      throw err;
    });
  }
  await schemaPromise;
  return true;
}

export type DbHealth = {
  connected: boolean;
  latencyMs?: number;
  totalIndexedEvents?: number;
  oracleSnapshots?: number;
  lastSyncedBlock?: string | null;
  error?: string;
};

export async function dbHealth(): Promise<DbHealth> {
  const sql = getDb();
  if (!sql) return { connected: false, error: "DATABASE_URL not configured" };
  const started = Date.now();
  try {
    await ensureSchema();
    const [evRows, snapRows, stateRows] = await Promise.all([
      sql`SELECT COUNT(*)::int AS count FROM vault_events`,
      sql`SELECT COUNT(*)::int AS count FROM oracle_snapshots`,
      sql`SELECT last_synced_block::text AS block FROM indexer_state WHERE chain_id = ${BSC_TESTNET_CHAIN_ID}`,
    ]);
    return {
      connected: true,
      latencyMs: Date.now() - started,
      totalIndexedEvents: Number(evRows[0]?.count ?? 0),
      oracleSnapshots: Number(snapRows[0]?.count ?? 0),
      lastSyncedBlock: (stateRows[0]?.block as string | undefined) ?? null,
    };
  } catch (e) {
    return {
      connected: false,
      latencyMs: Date.now() - started,
      error: e instanceof Error ? e.message : String(e),
    };
  }
}
