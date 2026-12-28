import { NextResponse } from "next/server";
import {
  createPublicClient,
  decodeEventLog,
  fallback,
  http,
  type Hex,
  type Log,
} from "viem";
import { bscTestnet } from "viem/chains";
import { offBookVaultAbi } from "@/lib/abi/OffBookVault";
import { addresses, contractsDeployed, SERVER_RPC_URLS, txUrl, VAULT_DEPLOY_BLOCK } from "@/lib/deployments";

export const dynamic = "force-dynamic";

const TTL_MS = 10_000;
const CHUNK = 5_000n; // stay well under public RPC eth_getLogs range limits
const MAX_EVENTS = 40;

const LABELS: Record<string, string> = {
  CollateralDeposited: "Deposit cWBNB",
  Borrowed: "Borrow cUSDCMock",
  Repaid: "Repay cUSDCMock",
  CollateralWithdrawn: "Withdraw cWBNB",
  LiquidityFunded: "Liquidity funded",
  LiquidationCheckRequested: "Blind liquidation check",
  LiquidationCheckHealthy: "Check settled: healthy",
  VaultLiquidated: "Vault liquidated",
};

export type ActivityEvent = {
  event: string;
  label: string;
  txHash: Hex;
  blockNumber: string;
  logIndex: number;
  borrower: string | null;
  /** Public data only: oracle price captured by a liquidation check (6 decimals). Never position amounts. */
  oraclePrice: string | null;
  requestId: string | null;
  url: string;
};

type Payload = {
  chainId: 97;
  vault: string;
  fromBlock: string;
  toBlock: string;
  count: number;
  cachedAt: string;
  events: ActivityEvent[];
};

let cache: { at: number; payload: Payload } | null = null;
let inflight: Promise<Payload> | null = null;

const client = createPublicClient({
  chain: bscTestnet,
  transport: fallback(
    SERVER_RPC_URLS.map((u) => http(u, { timeout: 10_000, retryCount: 1 })),
    { rank: false },
  ),
});

async function load(): Promise<Payload> {
  const latest = await client.getBlockNumber();
  const logs: Log[] = [];
  for (let from = VAULT_DEPLOY_BLOCK; from <= latest; from += CHUNK) {
    const to = from + CHUNK - 1n > latest ? latest : from + CHUNK - 1n;
    const chunk = await client.getLogs({ address: addresses.vault, fromBlock: from, toBlock: to });
    logs.push(...chunk);
  }

  const events: ActivityEvent[] = [];
  for (const log of logs) {
    let decoded: { eventName: string; args: Record<string, unknown> } | null = null;
    try {
      const d = decodeEventLog({ abi: offBookVaultAbi, data: log.data, topics: log.topics });
      decoded = { eventName: d.eventName as string, args: (d.args ?? {}) as Record<string, unknown> };
    } catch {
      decoded = null;
    }
    if (!decoded || !LABELS[decoded.eventName]) continue;
    const a = decoded.args;
    events.push({
      event: decoded.eventName,
      label: LABELS[decoded.eventName],
      txHash: log.transactionHash as Hex,
      blockNumber: (log.blockNumber ?? 0n).toString(),
      logIndex: log.logIndex ?? 0,
      borrower: typeof a.borrower === "string" ? a.borrower : typeof a.funder === "string" ? a.funder : null,
      oraclePrice: typeof a.oraclePrice === "bigint" ? a.oraclePrice.toString() : null,
      requestId: typeof a.requestId === "bigint" ? a.requestId.toString() : null,
      url: txUrl(log.transactionHash as string),
    });
  }

  events.sort((x, y) => {
    const bx = BigInt(x.blockNumber);
    const by = BigInt(y.blockNumber);
    if (bx !== by) return bx > by ? -1 : 1;
    return y.logIndex - x.logIndex;
  });

  const sliced = events.slice(0, MAX_EVENTS);
  return {
    chainId: 97,
    vault: addresses.vault,
    fromBlock: VAULT_DEPLOY_BLOCK.toString(),
    toBlock: latest.toString(),
    count: sliced.length,
    cachedAt: new Date().toISOString(),
    events: sliced,
  };
}

export async function GET() {
  if (!contractsDeployed) {
    return NextResponse.json({ error: "Contracts not deployed" }, { status: 503 });
  }
  try {
    const now = Date.now();
    if (!cache || now - cache.at > TTL_MS) {
      inflight ??= load().finally(() => {
        inflight = null;
      });
      const payload = await inflight;
      cache = { at: Date.now(), payload };
    }
    return NextResponse.json(
      { ...cache.payload, cacheAgeMs: Date.now() - cache.at },
      { headers: { "cache-control": "public, max-age=5, s-maxage=10, stale-while-revalidate=30" } },
    );
  } catch (e) {
    if (cache) {
      return NextResponse.json({ ...cache.payload, stale: true }, { headers: { "cache-control": "no-store" } });
    }
    return NextResponse.json(
      { error: e instanceof Error ? e.message : "Failed to load activity" },
      { status: 502, headers: { "cache-control": "no-store" } },
    );
  }
}

