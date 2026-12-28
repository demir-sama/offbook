import { NextResponse } from "next/server";
import { rpcWithFailover, type JsonRpcRequest } from "@/lib/server/rpc";

export const dynamic = "force-dynamic";

/** Read-only JSON-RPC methods the proxy forwards. Signing/broadcast methods are rejected. */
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
  "net_version",
]);

const MAX_BATCH = 50;

function reject(id: JsonRpcRequest["id"], message: string) {
  return { jsonrpc: "2.0" as const, id: id ?? null, error: { code: -32601, message } };
}

export async function POST(req: Request) {
  let payload: unknown;
  try {
    payload = await req.json();
  } catch {
    return NextResponse.json({ jsonrpc: "2.0", id: null, error: { code: -32700, message: "Parse error" } }, { status: 400 });
  }

  const isBatch = Array.isArray(payload);
  const items = (isBatch ? payload : [payload]) as JsonRpcRequest[];
  if (items.length === 0 || items.length > MAX_BATCH) {
    return NextResponse.json({ jsonrpc: "2.0", id: null, error: { code: -32600, message: "Invalid batch size" } }, { status: 400 });
  }

  const rejected = new Map<number, ReturnType<typeof reject>>();
  const forward: JsonRpcRequest[] = [];
  const forwardIndex: number[] = [];
  items.forEach((item, i) => {
    if (!item || typeof item !== "object" || typeof item.method !== "string") {
      rejected.set(i, reject(null, "Invalid Request"));
    } else if (!ALLOWED_METHODS.has(item.method)) {
      rejected.set(i, reject(item.id, `Method ${item.method} is not allowed by this read-only proxy`));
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
      // Map responses back by id when upstream returns a batch.
      forwardIndex.forEach((originalIndex, k) => {
        const want = forward[k].id ?? null;
        const match = isBatch
          ? (body.find((b) => (b as { id?: unknown })?.id === want) ?? body[k])
          : body[0];
        out[originalIndex] = match;
      });
    } catch (e) {
      const message = e instanceof Error ? e.message : "Upstream unavailable";
      forwardIndex.forEach((originalIndex, k) => {
        out[originalIndex] = { jsonrpc: "2.0", id: forward[k].id ?? null, error: { code: -32000, message } };
      });
      return NextResponse.json(isBatch ? out : out[0], { status: 502, headers: { "cache-control": "no-store" } });
    }
  }

  return NextResponse.json(isBatch ? out : out[0], {
    headers: { "cache-control": "no-store", "x-offbook-upstream": upstream },
  });
}

export async function GET() {
  return NextResponse.json({ ok: true, usage: "POST JSON-RPC (read-only methods) for BSC Testnet (97)" });
}
