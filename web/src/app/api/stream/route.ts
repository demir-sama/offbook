import { decodeFunctionResult, encodeFunctionData, type Hex } from "viem";
import { addresses, BSC_TESTNET_CHAIN_ID, contractsDeployed, txUrl } from "@/lib/deployments";
import { testnetDemoOracleAbi } from "@/lib/abi/TestnetDemoOracle";
import { rpcCall } from "@/lib/server/rpc";
import { ensureSchema, getDb } from "@/lib/server/db";
import { EVENT_LABELS, syncEvents } from "@/lib/server/indexer";
import { checkRateLimit, clientIdentifier } from "@/lib/server/redis";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

const MAX_STREAM_MS = 55_000;
const POLL_MS = 4_000;
const HEARTBEAT_MS = 15_000;

type EventRow = {
  id: string;
  event_name: string;
  tx_hash: string;
  block_number: string;
  log_index: number;
  borrower: string | null;
  request_id: string | null;
};

type StreamEvent = {
  id: string;
  event: string;
  label: string;
  txHash: string;
  blockNumber: string;
  logIndex: number;
  borrower: string | null;
  requestId: string | null;
  url: string;
};

function mapRow(r: EventRow): StreamEvent {
  return {
    id: r.id,
    event: r.event_name,
    label: EVENT_LABELS[r.event_name] ?? r.event_name,
    txHash: r.tx_hash,
    blockNumber: r.block_number,
    logIndex: r.log_index,
    borrower: r.borrower,
    requestId: r.request_id,
    url: txUrl(r.tx_hash),
  };
}

async function readOracle() {
  if (!contractsDeployed) return null;
  try {
    const data = encodeFunctionData({ abi: testnetDemoOracleAbi, functionName: "getPrice" });
    const raw = await rpcCall<Hex>("eth_call", [{ to: addresses.oracle, data }, "latest"]);
    const [price, decimals] = decodeFunctionResult({
      abi: testnetDemoOracleAbi,
      functionName: "getPrice",
      data: raw,
    }) as [bigint, number];
    return { priceUsd: Number(price) / 10 ** decimals, raw: price.toString(), decimals };
  } catch {
    return null;
  }
}

async function readLatestEvents(limit: number): Promise<{ events: StreamEvent[]; total: number; lastSyncedBlock: string | null } | null> {
  const sql = getDb();
  if (!sql) return null;
  try {
    await ensureSchema();
    const [rows, countRows, stateRows] = await Promise.all([
      sql`
        SELECT id, event_name, tx_hash, block_number::text, log_index, borrower, request_id
        FROM vault_events
        ORDER BY block_number DESC, log_index DESC
        LIMIT ${limit}
      `,
      sql`SELECT COUNT(*)::int AS count FROM vault_events`,
      sql`SELECT last_synced_block::text AS block FROM indexer_state WHERE chain_id = ${BSC_TESTNET_CHAIN_ID}`,
    ]);
    return {
      events: (rows as EventRow[]).map(mapRow),
      total: Number((countRows as { count: number }[])[0]?.count ?? 0),
      lastSyncedBlock: ((stateRows as { block: string }[])[0]?.block) ?? null,
    };
  } catch {
    return null;
  }
}

/**
 * GET /api/stream — Server-Sent Events feed of live OffBook state.
 *
 * Events:
 *   retry: 5000                      (client reconnect delay)
 *   event: snapshot  -> { health, oracle, events, totalEvents, lastSyncedBlock }
 *   event: health    -> { ok, db, blockNumber, time }
 *   event: oracle    -> { priceUsd, raw, decimals }
 *   event: activity  -> { events: StreamEvent[] (newest first), totalEvents }
 *   event: vault     -> StreamEvent (one per newly indexed vault event)
 *   : heartbeat      (comment every 15s)
 *
 * Only public data is streamed: event names, tx hashes, blocks, borrower addresses and
 * ciphertext handles are never decrypted here. The stream closes itself after ~55s so it
 * stays inside the serverless function budget; EventSource reconnects automatically.
 */
export async function GET(req: Request) {
  const rl = await checkRateLimit("api", clientIdentifier(req));
  if (!rl.allowed) {
    return new Response(JSON.stringify({ ok: false, error: "Rate limit exceeded" }), {
      status: 429,
      headers: { "content-type": "application/json", ...rl.headers },
    });
  }

  const encoder = new TextEncoder();
  let closed = false;
  const timers: ReturnType<typeof setInterval>[] = [];
  const timeouts: ReturnType<typeof setTimeout>[] = [];
  let cleanupStream: (() => void) | null = null;

  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      const cleanup = () => {
        if (closed) return;
        closed = true;
        req.signal.removeEventListener("abort", cleanup);
        for (const t of timers) clearInterval(t);
        for (const t of timeouts) clearTimeout(t);
        timers.length = 0;
        timeouts.length = 0;
        try {
          controller.close();
        } catch {
          // already closed
        }
      };
      cleanupStream = cleanup;
      const write = (chunk: string) => {
        if (closed) return;
        try {
          controller.enqueue(encoder.encode(chunk));
        } catch {
          cleanup();
        }
      };
      const send = (event: string, data: unknown, id?: string) => {
        write(`${id ? `id: ${id}\n` : ""}event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
      };

      req.signal.addEventListener("abort", cleanup);

      write("retry: 5000\n\n");

      // Initial snapshot
      await syncEvents().catch(() => undefined);
      const [oracle0, latest0, block0] = await Promise.all([
        readOracle(),
        readLatestEvents(12),
        rpcCall<Hex>("eth_blockNumber").then((h) => BigInt(h).toString()).catch(() => null),
      ]);
      let lastOracleRaw = oracle0?.raw ?? null;
      let lastTotal = latest0?.total ?? 0;
      const seen = new Set<string>((latest0?.events ?? []).map((e) => e.id));

      send("snapshot", {
        health: {
          ok: block0 !== null,
          chainId: BSC_TESTNET_CHAIN_ID,
          blockNumber: block0,
          database: latest0 ? "neon-postgres" : "unavailable",
          time: new Date().toISOString(),
        },
        oracle: oracle0,
        events: latest0?.events ?? [],
        totalEvents: latest0?.total ?? 0,
        lastSyncedBlock: latest0?.lastSyncedBlock ?? null,
      });

      let polling = false;
      const poll = async () => {
        if (closed || polling) return;
        polling = true;
        try {
          await syncEvents().catch(() => undefined);
          const [oracle, latest, block] = await Promise.all([
            readOracle(),
            readLatestEvents(12),
            rpcCall<Hex>("eth_blockNumber").then((h) => BigInt(h).toString()).catch(() => null),
          ]);
          if (oracle && oracle.raw !== lastOracleRaw) {
            lastOracleRaw = oracle.raw;
            send("oracle", oracle);
          }
          if (latest) {
            const fresh = latest.events.filter((e) => !seen.has(e.id)).reverse();
            for (const e of fresh) {
              seen.add(e.id);
              send("vault", e, e.id);
            }
            if (fresh.length > 0 || latest.total !== lastTotal) {
              lastTotal = latest.total;
              send("activity", { events: latest.events, totalEvents: latest.total });
            }
          }
          send("health", {
            ok: block !== null,
            blockNumber: block,
            database: latest ? "neon-postgres" : "unavailable",
            time: new Date().toISOString(),
          });
        } finally {
          polling = false;
        }
      };

      if (closed || req.signal.aborted) {
        cleanup();
        return;
      }

      timers.push(setInterval(() => void poll(), POLL_MS));
      timers.push(setInterval(() => write(`: heartbeat ${Date.now()}\n\n`), HEARTBEAT_MS));
      timeouts.push(setTimeout(() => {
        send("bye", { reason: "stream-window-elapsed", reconnectInMs: 5000 });
        cleanup();
      }, MAX_STREAM_MS));
    },
    cancel() {
      if (cleanupStream) {
        cleanupStream();
      } else {
        closed = true;
        for (const t of timers) clearInterval(t);
        for (const t of timeouts) clearTimeout(t);
      }
    },
  });

  return new Response(stream, {
    headers: {
      "content-type": "text/event-stream; charset=utf-8",
      "cache-control": "no-cache, no-transform",
      connection: "keep-alive",
      "x-accel-buffering": "no",
      ...rl.headers,
    },
  });
}
