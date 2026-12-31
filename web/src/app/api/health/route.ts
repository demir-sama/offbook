import { NextResponse } from "next/server";
import { decodeFunctionResult, encodeFunctionData, type Hex } from "viem";
import { addresses, addressUrl, BSC_TESTNET_CHAIN_ID, contractsDeployed } from "@/lib/deployments";
import { testnetDemoOracleAbi } from "@/lib/abi/TestnetDemoOracle";
import { rpcCall } from "@/lib/server/rpc";
import { dbHealth } from "@/lib/server/db";
import { cacheGet, cacheSet, checkRateLimit, clientIdentifier, redisHealth } from "@/lib/server/redis";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const ZAMA_RELAYER_URL = "https://relayer.testnet.zama.org";

const HEALTH_CACHE_KEY = "offbook:health:v1";

export async function GET(req: Request) {
  const rl = await checkRateLimit("api", clientIdentifier(req));
  if (!rl.allowed) {
    return NextResponse.json(
      { ok: false, error: "Rate limit exceeded" },
      { status: 429, headers: { ...rl.headers, "cache-control": "no-store" } },
    );
  }

  const fresh = new URL(req.url).searchParams.get("fresh") === "1";
  if (!fresh) {
    const cached = await cacheGet<Record<string, unknown>>(HEALTH_CACHE_KEY);
    if (cached) {
      return NextResponse.json(cached, {
        status: cached.ok ? 200 : 503,
        headers: { ...rl.headers, "cache-control": "no-store", "x-offbook-cache": "HIT" },
      });
    }
  }

  const started = Date.now();

  // Pillar 1: BSC Testnet RPC + live oracle
  const rpcStart = Date.now();
  let bscTestnetRpc: { connected: boolean; chainId?: number; blockNumber?: string; latencyMs: number; error?: string };
  let oracle: { priceUsd: number; raw: string; decimals: number } | null = null;
  try {
    const [chainHex, blockHex] = await Promise.all([
      rpcCall<Hex>("eth_chainId"),
      rpcCall<Hex>("eth_blockNumber"),
    ]);
    bscTestnetRpc = {
      connected: true,
      chainId: Number(BigInt(chainHex)),
      blockNumber: BigInt(blockHex).toString(),
      latencyMs: Date.now() - rpcStart,
    };
    if (contractsDeployed) {
      const data = encodeFunctionData({ abi: testnetDemoOracleAbi, functionName: "getPrice" });
      const raw = await rpcCall<Hex>("eth_call", [{ to: addresses.oracle, data }, "latest"]);
      const [price, decimals] = decodeFunctionResult({
        abi: testnetDemoOracleAbi,
        functionName: "getPrice",
        data: raw,
      }) as [bigint, number];
      oracle = { priceUsd: Number(price) / 10 ** decimals, raw: price.toString(), decimals };
    }
  } catch (e) {
    bscTestnetRpc = {
      connected: false,
      latencyMs: Date.now() - rpcStart,
      error: e instanceof Error ? e.message : String(e),
    };
  }

  // Pillars 2, 3, 4 in parallel
  const [zamaRelayer, neonPostgres, upstashRedis] = await Promise.all([
    (async () => {
      const t0 = Date.now();
      const ctrl = new AbortController();
      const timer = setTimeout(() => ctrl.abort(), 5_000);
      try {
        const res = await fetch(ZAMA_RELAYER_URL, { method: "HEAD", signal: ctrl.signal, cache: "no-store" });
        return { url: ZAMA_RELAYER_URL, reachable: res.status > 0 && res.status < 500, httpStatus: res.status, latencyMs: Date.now() - t0 };
      } catch (e) {
        return { url: ZAMA_RELAYER_URL, reachable: false, latencyMs: Date.now() - t0, error: e instanceof Error ? e.message : String(e) };
      } finally {
        clearTimeout(timer);
      }
    })(),
    dbHealth(),
    redisHealth(),
  ]);

  const ok = bscTestnetRpc.connected && bscTestnetRpc.chainId === BSC_TESTNET_CHAIN_ID && contractsDeployed && neonPostgres.connected;

  const payload = {
      ok,
      service: "offbook-web",
      network: "BNB Smart Chain Testnet",
      chainId: BSC_TESTNET_CHAIN_ID,
      time: new Date().toISOString(),
      latencyMs: Date.now() - started,
      contractsDeployed,
      oracle,
      infrastructure: {
        bscTestnetRpc,
        zamaRelayer,
        neonPostgres,
        upstashRedis,
      },
      // Top-level aliases for convenience
      bscTestnetRpc,
      zamaRelayer,
      neonPostgres,
      upstashRedis,
      contracts: {
        OffBookVault: { address: addresses.vault, url: addressUrl(addresses.vault) },
        CWBNB: { address: addresses.cwbnb, url: addressUrl(addresses.cwbnb) },
        TestnetDemoOracle: { address: addresses.oracle, url: addressUrl(addresses.oracle) },
        cUSDCMock: { address: addresses.cUSDCMock, url: addressUrl(addresses.cUSDCMock) },
        USDCMock: { address: addresses.usdcMock, url: addressUrl(addresses.usdcMock) },
      },
    };
  if (ok) {
    await cacheSet(HEALTH_CACHE_KEY, payload, 10);
  }
  return NextResponse.json(payload, {
    status: ok ? 200 : 503,
    headers: { ...rl.headers, "cache-control": "no-store", "x-offbook-cache": "MISS" },
  });
}
