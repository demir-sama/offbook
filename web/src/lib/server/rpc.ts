import { keccak256, type Hex } from "viem";
import { SERVER_RPC_URLS } from "@/lib/deployments";

export type JsonRpcRequest = { jsonrpc?: string; id?: string | number | null; method: string; params?: unknown };
export type JsonRpcResponse = { jsonrpc: "2.0"; id: string | number | null; result?: unknown; error?: { code: number; message: string; data?: unknown } };

const TIMEOUT_MS = 8_000;

/** POST one JSON-RPC payload to a single upstream. Throws on transport / HTTP / non-JSON failures. */
async function postUpstream(url: string, payload: unknown): Promise<unknown> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), TIMEOUT_MS);
  try {
    const res = await fetch(url, {
      method: "POST",
      headers: { "content-type": "application/json", accept: "application/json" },
      body: JSON.stringify(payload),
      signal: ctrl.signal,
      cache: "no-store",
    });
    if (!res.ok) throw new Error(`HTTP ${res.status} from upstream`);
    const text = await res.text();
    return JSON.parse(text) as unknown;
  } finally {
    clearTimeout(timer);
  }
}

function isAlreadyKnownRawTxError(body: unknown): boolean {
  if (!body || typeof body !== "object") return false;
  const msg = ((body as { error?: { message?: string } }).error?.message ?? "").toLowerCase();
  return /already known|known transaction|tx already in mempool/.test(msg);
}

function extractRawTxRequest(payload: unknown): { id: string | number | null; rawTx: Hex } | null {
  if (!payload || typeof payload !== "object" || Array.isArray(payload)) return null;
  const p = payload as JsonRpcRequest;
  if (p.method !== "eth_sendRawTransaction") return null;
  const firstParam = Array.isArray(p.params) ? p.params[0] : null;
  if (typeof firstParam !== "string" || !firstParam.startsWith("0x")) return null;
  return { id: p.id ?? null, rawTx: firstParam as Hex };
}

function isRetryableRpcError(body: unknown): boolean {
  if (!body || typeof body !== "object") return true;
  const err = (body as { error?: { code?: number | string; message?: string } }).error;
  if (!err) return false;
  const msg = (err.message ?? "").toLowerCase();
  const code = Number(err.code);

  // Real onchain execution reverts are authoritative answers — do not fail over.
  if (msg.includes("execution reverted") && !/rate limit|being rate limited|exceeds defined limit|too many requests/.test(msg)) {
    return false;
  }

  // Rate limits / upstream throttling / transient node outages / block range caps: try next RPC.
  if (code === 429 || code === -32005 || code === -32097) return true;
  if (/rate limit|being rate limited|rate limited|too many requests|limit exceeded|exceeds defined limit|exceeded.*limit|request limit|timeout|timed out|unavailable|capacity|busy|overloaded|try again|header not found|missing trie node|maximum block range/.test(msg)) {
    return true;
  }
  return false;
}

/**
 * Send a JSON-RPC payload (single or batch) with failover across BSC testnet RPCs.
 * Returns the upstream response body and the RPC host that answered.
 */
export async function rpcWithFailover(payload: unknown): Promise<{ body: unknown; upstream: string }> {
  const errors: string[] = [];
  const rawTxReq = extractRawTxRequest(payload);
  let priorAttemptFailed = false;

  for (const url of SERVER_RPC_URLS) {
    try {
      const body = await postUpstream(url, payload);
      // If an earlier upstream timed out after broadcasting eth_sendRawTransaction, a later
      // upstream replying "already known" confirms the signed tx is already in the mempool.
      if (rawTxReq && priorAttemptFailed && isAlreadyKnownRawTxError(body)) {
        return {
          body: { jsonrpc: "2.0", id: rawTxReq.id, result: keccak256(rawTxReq.rawTx) },
          upstream: new URL(url).host,
        };
      }
      const items = Array.isArray(body) ? body : [body];
      if (items.length === 0 || items.some((i) => isRetryableRpcError(i))) {
        const firstErr = items.find((i) => (i as { error?: { message?: string } })?.error)?.error?.message ?? "retryable error";
        errors.push(`${new URL(url).host}: ${firstErr}`);
        priorAttemptFailed = true;
        continue;
      }
      return { body, upstream: new URL(url).host };
    } catch (e) {
      errors.push(`${new URL(url).host}: ${e instanceof Error ? e.message : String(e)}`);
      priorAttemptFailed = true;
    }
  }
  throw new Error(`All BSC testnet RPCs failed: ${errors.join("; ")}`);
}

/** Single JSON-RPC call with failover. Throws if the node returns an error. */
export async function rpcCall<T = unknown>(method: string, params: unknown[] = []): Promise<T> {
  const { body } = await rpcWithFailover({ jsonrpc: "2.0", id: 1, method, params });
  const res = body as JsonRpcResponse;
  if (res.error) throw new Error(`${method} failed: ${res.error.message}`);
  return res.result as T;
}
