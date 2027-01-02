import { NextResponse } from "next/server";
import { z } from "zod";
import { rpcWithFailover, type JsonRpcRequest } from "@/lib/server/rpc";
import { cacheGet, cacheSet, checkRateLimit, clientIdentifier } from "@/lib/server/redis";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const ALLOWED_METHODS = new Set([
  "eth_chainId",
  "eth_blockNumber",
  "eth_call",
  "eth_getBalance",
  "eth_getCode",
  "eth_getStorageAt",
  "eth_getLogs",
  "eth_getTransactionReceipt",
  "eth_getTransactionByHash",
  "eth_estimateGas",
  "eth_gasPrice",
  "eth_maxPriorityFeePerGas",
  "eth_feeHistory",
  "eth_getBlockByNumber",
  "eth_getBlockByHash",
  "eth_getTransactionCount",
  "eth_sendRawTransaction",
  "eth_syncing",
  "eth_accounts",
  "net_version",
  "web3_clientVersion",
]);

const MAX_BATCH = 25;

const CORS_HEADERS = {
  "access-control-allow-origin": "*",
  "access-control-allow-methods": "POST, GET, OPTIONS",
  "access-control-allow-headers": "content-type, accept",
};

const rpcItemSchema = z.object({
  jsonrpc: z.string().optional(),
  id: z.union([z.string(), z.number(), z.null()]).optional(),
  method: z.string().min(1).max(64),
  params: z.unknown().optional(),
});

const rpcPayloadSchema = z.union([rpcItemSchema, z.array(rpcItemSchema).min(1).max(MAX_BATCH)]);

function reject(id: string | number | null | undefined, message: string, code = -32601) {
  return { jsonrpc: "2.0" as const, id: id ?? null, error: { code, message } };
}

export async function OPTIONS() {
  return new NextResponse(null, { status: 204, headers: CORS_HEADERS });
}

export async function POST(req: Request) {
  const rl = await checkRateLimit("rpc", clientIdentifier(req));
  if (!rl.allowed) {
    return NextResponse.json(
      reject(null, "Rate limit exceeded (600 req / 60s)", -32005),
      { status: 429, headers: { ...CORS_HEADERS, ...rl.headers, "cache-control": "no-store" } },
    );
  }

  const MAX_BODY_BYTES = 256 * 1024;
  const contentLength = Number(req.headers.get("content-length") ?? 0);
  if (Number.isFinite(contentLength) && contentLength > MAX_BODY_BYTES) {
    return NextResponse.json(reject(null, "Payload too large", -32600), { status: 413, headers: { ...CORS_HEADERS, ...rl.headers } });
  }
  let raw: unknown;
  try {
    const text = await req.text();
    if (Buffer.byteLength(text, "utf8") > MAX_BODY_BYTES) {
      return NextResponse.json(reject(null, "Payload too large", -32600), { status: 413, headers: { ...CORS_HEADERS, ...rl.headers } });
    }
    raw = JSON.parse(text);
  } catch {
    return NextResponse.json(reject(null, "Parse error", -32700), { status: 400, headers: { ...CORS_HEADERS, ...rl.headers } });
  }

  const parsed = rpcPayloadSchema.safeParse(raw);
  if (!parsed.success) {
    return NextResponse.json(
      reject(null, "Invalid JSON-RPC request payload", -32600),
      { status: 400, headers: { ...CORS_HEADERS, ...rl.headers } },
    );
  }

  const isBatch = Array.isArray(parsed.data);
  const items: z.infer<typeof rpcItemSchema>[] = Array.isArray(parsed.data) ? parsed.data : [parsed.data];

  // Fast Redis/memory cache for single hot read-only methods (eth_chainId: 300s, eth_blockNumber: 3s, eth_gasPrice: 5s)
  if (
    !isBatch &&
    (items[0].method === "eth_chainId" || items[0].method === "eth_blockNumber" || items[0].method === "eth_gasPrice")
  ) {
    const cacheKey = `offbook:rpc:${items[0].method}`;
    const cachedResult = await cacheGet<string>(cacheKey);
    if (cachedResult) {
      return NextResponse.json(
        { jsonrpc: "2.0", id: items[0].id ?? null, result: cachedResult },
        { headers: { ...CORS_HEADERS, ...rl.headers, "cache-control": "no-store", "x-offbook-cache": "HIT" } },
      );
    }
  }

  const rejected = new Map<number, ReturnType<typeof reject>>();
  const forward: JsonRpcRequest[] = [];
  const forwardIndex: number[] = [];
  items.forEach((item, i) => {
    if (!ALLOWED_METHODS.has(item.method)) {
      rejected.set(i, reject(item.id, `Method ${item.method} is not allowed by this proxy`));
    } else {
      forward.push({ jsonrpc: "2.0", id: item.id ?? null, method: item.method, params: item.params ?? [] });
      forwardIndex.push(i);
    }
  });

  const out: unknown[] = new Array(items.length);
  rejected.forEach((v, i) => (out[i] = v));

  let upstream = "none";
  if (forward.length > 0) {
    try {
      const res = await rpcWithFailover(isBatch ? forward : forward[0]);
      upstream = res.upstream;
      const body = Array.isArray(res.body) ? res.body : [res.body];
      forwardIndex.forEach((originalIndex, k) => {
        const want = forward[k].id ?? null;
        const match = isBatch
          ? (body.find((b) => (b as { id?: unknown })?.id === want) ?? body[k])
          : body[0];
        out[originalIndex] = match;
      });

      // Populate short cache for eth_chainId / eth_blockNumber / eth_gasPrice
      if (
        !isBatch &&
        (forward[0].method === "eth_chainId" || forward[0].method === "eth_blockNumber" || forward[0].method === "eth_gasPrice")
      ) {
        const r = (out[0] as { result?: string })?.result;
        if (typeof r === "string") {
          const ttl = forward[0].method === "eth_chainId" ? 300 : forward[0].method === "eth_gasPrice" ? 5 : 3;
          await cacheSet(`offbook:rpc:${forward[0].method}`, r, ttl);
        }
      }
    } catch (e) {
      const message = e instanceof Error ? e.message : "Upstream unavailable";
      forwardIndex.forEach((originalIndex, k) => {
        out[originalIndex] = { jsonrpc: "2.0", id: forward[k].id ?? null, error: { code: -32000, message } };
      });
      return NextResponse.json(isBatch ? out : out[0], {
        status: 502,
        headers: { ...CORS_HEADERS, ...rl.headers, "cache-control": "no-store" },
      });
    }
  }

  const status = !isBatch && forward.length === 0 && rejected.size > 0 ? 403 : 200;
  return NextResponse.json(isBatch ? out : out[0], {
    status,
    headers: { ...CORS_HEADERS, ...rl.headers, "cache-control": "no-store", "x-offbook-upstream": upstream },
  });
}

export async function GET() {
  return NextResponse.json(
    {
      ok: true,
      usage: "POST JSON-RPC (reads + eth_sendRawTransaction) for BSC Testnet (97)",
      rateLimit: "600 requests / 60s sliding window",
    },
    { headers: CORS_HEADERS },
  );
}
