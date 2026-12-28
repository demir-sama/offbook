import { NextResponse } from "next/server";
import { decodeFunctionResult, encodeFunctionData, type Address, type Hex } from "viem";
import { addresses, contractsDeployed } from "@/lib/deployments";
import { offBookVaultAbi } from "@/lib/abi/OffBookVault";
import { ensureSchema, getDb } from "@/lib/server/db";
import { syncEvents } from "@/lib/server/indexer";
import { rpcCall } from "@/lib/server/rpc";
import { cacheGet, cacheSet, checkRateLimit, clientIdentifier } from "@/lib/server/redis";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

async function callVault<T>(functionName: "pendingLiquidationCheck" | "pendingRequestId" | "pendingLiquidationFlag" | "pendingCheckPrice", borrower: Address): Promise<T> {
  const data = encodeFunctionData({ abi: offBookVaultAbi, functionName, args: [borrower] });
  const raw = await rpcCall<Hex>("eth_call", [{ to: addresses.vault, data }, "latest"]);
  return decodeFunctionResult({ abi: offBookVaultAbi, functionName, data: raw }) as T;
}

export async function GET(req: Request) {
  const rl = await checkRateLimit("api", clientIdentifier(req));
  if (!rl.allowed) {
    return NextResponse.json({ ok: false, error: "Rate limit exceeded" }, { status: 429, headers: rl.headers });
  }

  if (!contractsDeployed) {
    return NextResponse.json({ status: "unconfigured", pendingChecks: [] }, { headers: rl.headers });
  }

  const cacheKey = "offbook:keeper:v1";
  const cached = await cacheGet<Record<string, unknown>>(cacheKey);
  if (cached) {
    return NextResponse.json({ ...cached, cached: true }, { headers: rl.headers });
  }

  const sql = getDb();
  let borrowers: Address[] = [];
  let settledHealthyCount = 0;
  let liquidatedCount = 0;

  if (sql) {
    try {
      await ensureSchema();
      await syncEvents().catch(() => undefined);
      const [bRows, cRows] = await Promise.all([
        sql`SELECT DISTINCT borrower FROM vault_events WHERE borrower IS NOT NULL ORDER BY borrower LIMIT 25`,
        sql`SELECT event_name, COUNT(*)::int AS count FROM vault_events WHERE event_name IN ('LiquidationCheckHealthy', 'VaultLiquidated') GROUP BY event_name`,
      ]);
      borrowers = bRows.map((r) => String(r.borrower) as Address);
      for (const r of cRows) {
        if (r.event_name === "LiquidationCheckHealthy") settledHealthyCount = Number(r.count ?? 0);
        if (r.event_name === "VaultLiquidated") liquidatedCount = Number(r.count ?? 0);
      }
    } catch {
      // Degrade gracefully if Postgres is momentarily unreachable
    }
  }

  let lastCheckedBlock: string;
  try {
    const latestHex = await rpcCall<Hex>("eth_blockNumber");
    lastCheckedBlock = BigInt(latestHex).toString();
  } catch (e) {
    return NextResponse.json(
      {
        status: "degraded",
        error: e instanceof Error ? e.message.split("\n")[0] : "RPC unavailable",
        monitoredBorrowers: borrowers.length,
        pendingChecks: [],
      },
      { status: 502, headers: { ...rl.headers, "cache-control": "no-store" } },
    );
  }

  const pendingChecks: Array<{
    borrower: Address;
    requestId: string;
    flagHandle: Hex;
    checkPriceUsd: number;
    readyForKmsSettlement: boolean;
  }> = [];

  // Cross-check onchain pendingLiquidationCheck(borrower) for indexed borrowers
  await Promise.all(
    borrowers.slice(0, 12).map(async (borrower) => {
      try {
        const isPending = await callVault<boolean>("pendingLiquidationCheck", borrower);
        if (!isPending) return;
        const [reqId, flag, price] = await Promise.all([
          callVault<bigint>("pendingRequestId", borrower),
          callVault<Hex>("pendingLiquidationFlag", borrower),
          callVault<bigint>("pendingCheckPrice", borrower),
        ]);
        pendingChecks.push({
          borrower,
          requestId: reqId.toString(),
          flagHandle: flag,
          checkPriceUsd: Number(price) / 1_000_000,
          readyForKmsSettlement: true,
        });
      } catch {
        // ignore individual borrower RPC hiccup
      }
    }),
  );

  const payload = {
    status: "ready",
    monitoredBorrowers: borrowers.length,
    pendingChecks,
    settledHealthyCount,
    liquidatedCount,
    lastCheckedBlock,
    note: "Blind Liquidation Keeper monitors encrypted checks without ever viewing borrower collateral, debt, or LTV. Settlement uses Zama KMS threshold signatures on the single boolean flag.",
  };

  await cacheSet(cacheKey, payload, 10);
  return NextResponse.json(payload, {
    headers: { ...rl.headers, "cache-control": "no-store" },
  });
}
