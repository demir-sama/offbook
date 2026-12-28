import { NextResponse } from "next/server";
import { decodeFunctionResult, encodeFunctionData, type Hex } from "viem";
import { addresses, BSC_TESTNET_CHAIN_ID, contractsDeployed, txUrl } from "@/lib/deployments";
import { testnetDemoOracleAbi } from "@/lib/abi/TestnetDemoOracle";
import { ensureSchema, getDb } from "@/lib/server/db";
import { syncEvents } from "@/lib/server/indexer";
import { rpcCall } from "@/lib/server/rpc";
import { cacheGet, cacheSet, checkRateLimit, clientIdentifier } from "@/lib/server/redis";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const rl = await checkRateLimit("api", clientIdentifier(req));
  if (!rl.allowed) {
    return NextResponse.json({ ok: false, error: "Rate limit exceeded" }, { status: 429, headers: rl.headers });
  }

  const cacheKey = "offbook:stats:v1";
  const cached = await cacheGet<Record<string, unknown>>(cacheKey);
  if (cached) {
    return NextResponse.json({ ...cached, cached: true }, {
      headers: { ...rl.headers, "cache-control": "public, max-age=10, stale-while-revalidate=20" },
    });
  }

  // Always fetch live oracle price
  let oraclePriceUsd: number | null = null;
  let oracleRaw: string | null = null;
  if (contractsDeployed) {
    try {
      const data = encodeFunctionData({ abi: testnetDemoOracleAbi, functionName: "getPrice" });
      const raw = await rpcCall<Hex>("eth_call", [{ to: addresses.oracle, data }, "latest"]);
      const [p] = decodeFunctionResult({ abi: testnetDemoOracleAbi, functionName: "getPrice", data: raw }) as [bigint, number];
      oracleRaw = p.toString();
      oraclePriceUsd = Number(p) / 1_000_000;
    } catch {
      // ignore
    }
  }

  const sql = getDb();
  if (!sql) {
    return NextResponse.json(
      {
        ok: false,
        source: "unconfigured",
        oracle: { priceUsd: oraclePriceUsd, raw: oracleRaw },
        privacyNote: "Zero plaintext collateral, debt, or LTV values are ever stored in Postgres or Redis.",
      },
      { status: 503, headers: rl.headers },
    );
  }

  try {
    await ensureSchema();
    await syncEvents().catch(() => undefined);

    const [byTypeRows, uniqueRows, stateRows, snapshotRows] = await Promise.all([
      sql`SELECT event_name, COUNT(*)::int AS count FROM vault_events GROUP BY event_name`,
      sql`SELECT COUNT(DISTINCT borrower)::int AS count FROM vault_events WHERE borrower IS NOT NULL`,
      sql`SELECT last_synced_block::text AS block, updated_at FROM indexer_state WHERE chain_id = ${BSC_TESTNET_CHAIN_ID}`,
      sql`SELECT block_number::text, tx_hash, old_price::text, new_price::text, triggered_by FROM oracle_snapshots ORDER BY block_number DESC LIMIT 10`,
    ]);

    const counts: Record<string, number> = {};
    let totalEncryptedOps = 0;
    for (const r of byTypeRows) {
      const name = String(r.event_name);
      const c = Number(r.count ?? 0);
      counts[name] = c;
      totalEncryptedOps += c;
    }

    const breakdown = {
      deposits: counts.CollateralDeposited ?? 0,
      borrows: counts.Borrowed ?? 0,
      repays: counts.Repaid ?? 0,
      withdrawals: counts.CollateralWithdrawn ?? 0,
      liquidationChecks: counts.LiquidationCheckRequested ?? 0,
      healthyChecks: counts.LiquidationCheckHealthy ?? 0,
      liquidations: counts.VaultLiquidated ?? 0,
      liquidityFunded: counts.LiquidityFunded ?? 0,
    };

    const payload = {
      ok: true,
      source: "neon-postgres",
      totalEncryptedOps,
      uniqueBorrowers: Number(uniqueRows[0]?.count ?? 0),
      breakdown,
      oracle: {
        priceUsd: oraclePriceUsd,
        raw: oracleRaw,
        recentSnapshots: snapshotRows.map((s) => ({
          blockNumber: String(s.block_number),
          txHash: String(s.tx_hash),
          url: txUrl(String(s.tx_hash)),
          oldPriceUsd: Number(s.old_price) / 1_000_000,
          newPriceUsd: Number(s.new_price) / 1_000_000,
          triggeredBy: s.triggered_by ? String(s.triggered_by) : null,
        })),
      },
      lastIndexedBlock: stateRows[0]?.block ? String(stateRows[0].block) : null,
      lastIndexedAt: stateRows[0]?.updated_at ? new Date(String(stateRows[0].updated_at)).toISOString() : null,
      privacyNote: "Zero plaintext collateral, debt, or LTV values are ever stored in Postgres or Redis.",
    };

    await cacheSet(cacheKey, payload, 15);
    return NextResponse.json(payload, {
      headers: { ...rl.headers, "cache-control": "public, max-age=10, stale-while-revalidate=20" },
    });
  } catch (e) {
    return NextResponse.json(
      { ok: false, error: e instanceof Error ? e.message : String(e) },
      { status: 500, headers: rl.headers },
    );
  }
}
