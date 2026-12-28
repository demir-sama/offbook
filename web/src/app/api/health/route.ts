import { NextResponse } from "next/server";
import { createPublicClient, fallback, formatUnits, http } from "viem";
import { bscTestnet } from "viem/chains";
import { testnetDemoOracleAbi } from "@/lib/abi/TestnetDemoOracle";
import { addressUrl, addresses, contractsDeployed, SERVER_RPC_URLS } from "@/lib/deployments";

export const dynamic = "force-dynamic";

const RELAYER = "https://relayer.testnet.zama.org";

const client = createPublicClient({
  chain: bscTestnet,
  transport: fallback(
    SERVER_RPC_URLS.map((u) => http(u, { timeout: 8_000, retryCount: 1 })),
    { rank: false },
  ),
});

async function relayerStatus() {
  const started = Date.now();
  try {
    const res = await fetch(`${RELAYER}/v2/keyurl`, { signal: AbortSignal.timeout(8_000), cache: "no-store" });
    return { url: RELAYER, reachable: res.ok, status: res.status, latencyMs: Date.now() - started };
  } catch (e) {
    return {
      url: RELAYER,
      reachable: false,
      status: null,
      latencyMs: Date.now() - started,
      error: e instanceof Error ? e.message : String(e),
    };
  }
}

export async function GET() {
  const relayerPromise = relayerStatus();
  let chain: Record<string, unknown>;
  let ok = true;
  try {
    const [chainIdHex, blockNumber] = await Promise.all([
      client.request({ method: "eth_chainId" } as never) as Promise<string>,
      client.getBlockNumber(),
    ]);
    const chainId = Number(chainIdHex);
    let oracle: Record<string, unknown> | null = null;
    if (contractsDeployed) {
      const [price, decimals] = await client.readContract({
        address: addresses.oracle,
        abi: testnetDemoOracleAbi,
        functionName: "getPrice",
      });
      oracle = {
        address: addresses.oracle,
        price: price.toString(),
        decimals,
        priceUsd: formatUnits(price, decimals),
        display: "$" + Number(formatUnits(price, decimals)).toFixed(2),
        note: "TESTNET DEMO ORACLE — NOT FOR MAINNET",
      };
    }
    ok = chainId === 97;
    chain = { rpcReachable: true, chainId, blockNumber: blockNumber.toString(), oracle };
  } catch (e) {
    ok = false;
    chain = { rpcReachable: false, error: e instanceof Error ? e.message : String(e) };
  }
  const relayer = await relayerPromise;
  if (!relayer.reachable) ok = false;

  return NextResponse.json(
    {
      ok,
      service: "offbook-web",
      network: "BNB Smart Chain Testnet",
      time: new Date().toISOString(),
      contractsDeployed,
      contracts: {
        OffBookVault: { address: addresses.vault, url: addressUrl(addresses.vault) },
        CWBNB: { address: addresses.cwbnb, url: addressUrl(addresses.cwbnb) },
        TestnetDemoOracle: { address: addresses.oracle, url: addressUrl(addresses.oracle) },
        cUSDCMock: { address: addresses.cUSDCMock, url: addressUrl(addresses.cUSDCMock) },
        USDCMock: { address: addresses.usdcMock, url: addressUrl(addresses.usdcMock) },
      },
      bscTestnet: chain,
      zamaRelayer: relayer,
    },
    { status: ok ? 200 : 503, headers: { "cache-control": "no-store" } },
  );
}
