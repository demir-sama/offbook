import { NextResponse } from "next/server";
import { decodeEventLog, isAddress, toHex, type Hex } from "viem";
import { addresses, contractsDeployed, txUrl, VAULT_DEPLOY_BLOCK } from "@/lib/deployments";
import { offBookVaultAbi } from "@/lib/abi/OffBookVault";
import { rpcCall } from "@/lib/server/rpc";
import { ensureSchema, getDb } from "@/lib/server/db";
import { EVENT_LABELS, syncEvents } from "@/lib/server/indexer";
import { cacheGet, cacheSet, checkRateLimit, clientIdentifier } from "@/lib/server/redis";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export type ActivityItem = {
  event: string;
  label: string;
  txHash: Hex;
  blockNumber: string;
  logIndex: number;
  borrower: string | null;
  requestId: string | null;
  url: string;
};

type RawLog = {
  topics: Hex[];
  data: Hex;
  blockNumber: Hex;
  transactionHash: Hex;
  logIndex: Hex;
};

async function fallbackRpcActivity(limit: number, offset: number, eventFilter: string | null, borrowerFilter: string | null) {
  const latestHex = await rpcCall<Hex>("eth_blockNumber");
  const latest = BigInt(latestHex);
  const start = latest > VAULT_DEPLOY_BLOCK + 20_000n ? latest - 20_000n : VAULT_DEPLOY_BLOCK;
  const logs = await rpcCall<RawLog[]>("eth_getLogs", [
    { address: addresses.vault, fromBlock: toHex(start), toBlock: toHex(latest) },
  ]);
  const items: ActivityItem[] = [];
  for (const log of logs ?? []) {
    try {
      const dec = decodeEventLog({ abi: offBookVaultAbi, data: log.data, topics: log.topics as [Hex, ...Hex[]] });
      const label = EVENT_LABELS[dec.eventName];
      if (!label) continue;
      const args = (dec.args ?? {}) as Record<string, unknown>;
      const borrower = typeof args.borrower === "string" ? args.borrower.toLowerCase() : null;
      const requestId = args.requestId !== undefined ? String(args.requestId) : null;
      if (eventFilter && dec.eventName !== eventFilter) continue;
      if (borrowerFilter && borrower !== borrowerFilter) continue;
      items.push({
        event: dec.eventName,
        label,
        txHash: log.transactionHash,
        blockNumber: BigInt(log.blockNumber).toString(),
        logIndex: Number(BigInt(log.logIndex)),
        borrower,
        requestId,
        url: txUrl(log.transactionHash),
      });
    } catch {
      // ignore
    }
  }
  items.sort((a, b) => Number(BigInt(b.blockNumber) - BigInt(a.blockNumber)) || b.logIndex - a.logIndex);
  return { events: items.slice(offset, offset + limit), latestBlock: latest.toString(), source: "rpc-fallback" as const };
}

export async function GET(req: Request) {
  const rl = await checkRateLimit("api", clientIdentifier(req));
  if (!rl.allowed) {
    return NextResponse.json({ ok: false, error: "Rate limit exceeded" }, { status: 429, headers: rl.headers });
  }

  if (!contractsDeployed) {
    return NextResponse.json({ events: [], deployed: false, source: "none" }, { headers: rl.headers });
  }

  const url = new URL(req.url);
  const eventFilter = url.searchParams.get("event")?.trim() || null;
  if (eventFilter && !Object.prototype.hasOwnProperty.call(EVENT_LABELS, eventFilter)) {
    return NextResponse.json(
      { ok: false, error: "Invalid event filter", allowed: Object.keys(EVENT_LABELS) },
      { status: 400, headers: rl.headers },
    );
  }
  const borrowerParam = url.searchParams.get("borrower")?.trim() || null;
  if (borrowerParam && !isAddress(borrowerParam)) {
    return NextResponse.json({ ok: false, error: "Invalid borrower address" }, { status: 400, headers: rl.headers });
  }
  const borrowerFilter = borrowerParam ? borrowerParam.toLowerCase() : null;
  const limitParam = url.searchParams.get("limit")?.trim();
  const limitRaw = limitParam ? Number(limitParam) : 25;
  const limit = Number.isFinite(limitRaw) ? Math.min(Math.max(1, Math.floor(limitRaw)), 100) : 25;
  const offsetParam = url.searchParams.get("offset")?.trim();
  const offsetRaw = offsetParam ? Number(offsetParam) : 0;
  const offset = Number.isFinite(offsetRaw) ? Math.min(Math.max(0, Math.floor(offsetRaw)), 10_000) : 0;

  const cacheKey = `offbook:activity:${eventFilter ?? "*"}:${borrowerFilter ?? "*"}:${limit}:${offset}`;
  const cached = await cacheGet<Record<string, unknown>>(cacheKey);
  if (cached) {
    return NextResponse.json({ ...cached, cached: true }, {
      headers: { ...rl.headers, "cache-control": "public, max-age=5, stale-while-revalidate=15" },
    });
  }

  const sql = getDb();
  if (sql) {
    try {
      await ensureSchema();
      // Lock-guarded incremental sync (skips if synced within the last 15s)
      await syncEvents().catch(() => undefined);

      let rows: Array<{
        event_name: string;
        tx_hash: string;
        block_number: string;
        log_index: number;
        borrower: string | null;
        request_id: string | null;
      }>;

      if (eventFilter && borrowerFilter) {
        rows = (await sql`
          SELECT event_name, tx_hash, block_number::text, log_index, borrower, request_id
          FROM vault_events
          WHERE event_name = ${eventFilter} AND borrower = ${borrowerFilter}
          ORDER BY block_number DESC, log_index DESC
          LIMIT ${limit} OFFSET ${offset}
        `) as typeof rows;
      } else if (eventFilter) {
        rows = (await sql`
          SELECT event_name, tx_hash, block_number::text, log_index, borrower, request_id
          FROM vault_events
          WHERE event_name = ${eventFilter}
          ORDER BY block_number DESC, log_index DESC
          LIMIT ${limit} OFFSET ${offset}
        `) as typeof rows;
      } else if (borrowerFilter) {
        rows = (await sql`
          SELECT event_name, tx_hash, block_number::text, log_index, borrower, request_id
          FROM vault_events
          WHERE borrower = ${borrowerFilter}
          ORDER BY block_number DESC, log_index DESC
          LIMIT ${limit} OFFSET ${offset}
        `) as typeof rows;
      } else {
        rows = (await sql`
          SELECT event_name, tx_hash, block_number::text, log_index, borrower, request_id
          FROM vault_events
          ORDER BY block_number DESC, log_index DESC
          LIMIT ${limit} OFFSET ${offset}
        `) as typeof rows;
      }

      const events: ActivityItem[] = rows.map((r) => ({
        event: r.event_name,
        label: EVENT_LABELS[r.event_name] ?? r.event_name,
        txHash: r.tx_hash as Hex,
        blockNumber: r.block_number,
        logIndex: r.log_index,
        borrower: r.borrower,
        requestId: r.request_id,
        url: txUrl(r.tx_hash),
      }));

      const payload = { events, deployed: true, source: "neon-postgres", count: events.length };
      await cacheSet(cacheKey, payload, 10);
      return NextResponse.json(payload, {
        headers: { ...rl.headers, "cache-control": "public, max-age=5, stale-while-revalidate=15" },
      });
    } catch {
      // Fall back to direct RPC if Postgres has a transient issue
    }
  }

  try {
    const fb = await fallbackRpcActivity(limit, offset, eventFilter, borrowerFilter);
    const payload = { ...fb, deployed: true, count: fb.events.length };
    await cacheSet(cacheKey, payload, 10);
    return NextResponse.json(payload, {
      headers: { ...rl.headers, "cache-control": "public, max-age=5, stale-while-revalidate=15" },
    });
  } catch (e) {
    return NextResponse.json(
      { events: [], error: e instanceof Error ? e.message : String(e) },
      { status: 502, headers: rl.headers },
    );
  }
}
