import { NextResponse } from "next/server";
import { z } from "zod";
import {
  createPublicClient,
  formatEther,
  http,
  type Address,
  type Hex,
} from "viem";
import { bscTestnet } from "viem/chains";
import { addresses, addressUrl, contractsDeployed, txUrl, RPC_URL } from "@/lib/deployments";
import { offBookVaultAbi } from "@/lib/abi/OffBookVault";
import { cwbnbAbi } from "@/lib/abi/CWBNB";
import { cUSDCMockAbi } from "@/lib/abi/tokens";
import { ensureSchema, getDb } from "@/lib/server/db";
import { EVENT_LABELS, syncEvents } from "@/lib/server/indexer";
import { cacheGet, cacheSet, checkRateLimit, clientIdentifier } from "@/lib/server/redis";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const addressSchema = z.string().regex(/^0x[a-fA-F0-9]{40}$/, "address must be a 0x-prefixed 20-byte hex string");

const client = createPublicClient({ chain: bscTestnet, transport: http(RPC_URL, { timeout: 8_000 }) });

type EventRow = {
  event_name: string;
  tx_hash: string;
  block_number: string;
  log_index: number;
  request_id: string | null;
};

async function recentEvents(borrower: string) {
  const sql = getDb();
  if (!sql) return [];
  try {
    await ensureSchema();
    await syncEvents().catch(() => undefined);
    const rows = (await sql`
      SELECT event_name, tx_hash, block_number::text, log_index, request_id
      FROM vault_events
      WHERE borrower = ${borrower}
      ORDER BY block_number DESC, log_index DESC
      LIMIT 10
    `) as EventRow[];
    return rows.map((r) => ({
      event: r.event_name,
      label: EVENT_LABELS[r.event_name] ?? r.event_name,
      txHash: r.tx_hash,
      blockNumber: r.block_number,
      logIndex: r.log_index,
      requestId: r.request_id,
      url: txUrl(r.tx_hash),
    }));
  } catch {
    return [];
  }
}

/**
 * GET /api/borrower/[address]
 * Single round trip aggregating a borrower's PUBLIC vault state:
 * tBNB balance, operator approvals, pending blind-liquidation check state,
 * and the position's ciphertext handles. Never returns plaintext collateral or debt.
 */
export async function GET(req: Request, ctx: { params: Promise<{ address: string }> }) {
  const rl = await checkRateLimit("api", clientIdentifier(req));
  if (!rl.allowed) {
    return NextResponse.json({ ok: false, error: "Rate limit exceeded" }, { status: 429, headers: rl.headers });
  }

  const { address: rawParam } = await ctx.params;
  const parsed = addressSchema.safeParse(rawParam);
  if (!parsed.success) {
    return NextResponse.json(
      { ok: false, error: "Invalid address", details: parsed.error.issues.map((i) => i.message) },
      { status: 400, headers: rl.headers },
    );
  }
  if (!contractsDeployed) {
    return NextResponse.json({ ok: false, error: "Contracts not deployed" }, { status: 503, headers: rl.headers });
  }

  const address = parsed.data as Address;
  const borrower = address.toLowerCase();
  const cacheKey = `offbook:borrower:${borrower}`;
  const cached = await cacheGet<Record<string, unknown>>(cacheKey);
  if (cached) {
    return NextResponse.json({ ...cached, cached: true }, { headers: { ...rl.headers, "cache-control": "no-store" } });
  }

  try {
    const vault = { address: addresses.vault, abi: offBookVaultAbi } as const;
    const [balance, operatorCwbnb, operatorCusdc, pending, requestId, handles, events] = await Promise.all([
      client.getBalance({ address }),
      client.readContract({ address: addresses.cwbnb, abi: cwbnbAbi, functionName: "isOperator", args: [address, addresses.vault] }),
      client.readContract({ address: addresses.cUSDCMock, abi: cUSDCMockAbi, functionName: "isOperator", args: [address, addresses.vault] }),
      client.readContract({ ...vault, functionName: "pendingLiquidationCheck", args: [address] }),
      client.readContract({ ...vault, functionName: "pendingRequestId", args: [address] }),
      client.readContract({ ...vault, functionName: "getPositionHandles", args: [address] }),
      recentEvents(borrower),
    ]);

    const payload = {
      ok: true,
      address,
      tbnbBalance: formatEther(balance),
      tbnbBalanceWei: balance.toString(),
      operatorCwbnb: Boolean(operatorCwbnb),
      operatorCusdc: Boolean(operatorCusdc),
      pendingLiquidationCheck: Boolean(pending),
      pendingRequestId: (requestId as bigint).toString(),
      positionHandles: {
        collateral: (handles as readonly [Hex, Hex])[0],
        debt: (handles as readonly [Hex, Hex])[1],
      },
      recentEvents: events,
      vault: { address: addresses.vault, url: addressUrl(addresses.vault) },
      privacy: "Public handles and public state only. Plaintext collateral, debt and LTV are never exposed.",
      fetchedAt: new Date().toISOString(),
    };
    await cacheSet(cacheKey, payload, 5);
    return NextResponse.json(payload, { headers: { ...rl.headers, "cache-control": "no-store" } });
  } catch (e) {
    return NextResponse.json(
      { ok: false, error: e instanceof Error ? e.message.split("\n")[0] : String(e) },
      { status: 502, headers: rl.headers },
    );
  }
}

// Silence unused import warnings if tree-shaken differently
