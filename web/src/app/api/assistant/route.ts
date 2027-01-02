import { NextResponse } from "next/server";
import { z } from "zod";
import { decodeFunctionResult, encodeFunctionData, type Hex } from "viem";
import { addresses, BSC_TESTNET_CHAIN_ID, contractsDeployed } from "@/lib/deployments";
import { testnetDemoOracleAbi } from "@/lib/abi/TestnetDemoOracle";
import { ensureSchema, getDb } from "@/lib/server/db";
import { rpcCall } from "@/lib/server/rpc";
import { cacheGet, cacheSet, checkRateLimit, clientIdentifier } from "@/lib/server/redis";
import {
  answerQuestion,
  FALLBACK_TELEMETRY,
  knowledgeBase,
  type AssistantLang,
  type AssistantReply,
  type LiveTelemetry,
} from "@/lib/assistant-engine";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const BodySchema = z.object({
  message: z.string().trim().min(1, "message is required").max(1000, "message too long"),
  lang: z.enum(["en", "zh"]).optional(),
  history: z
    .array(
      z.object({
        role: z.enum(["user", "assistant"]),
        content: z.string().max(4000),
      }),
    )
    .max(20)
    .optional(),
});

const TELEMETRY_TIMEOUT_MS = 3500;
const TELEMETRY_CACHE_KEY = "offbook:assistant:telemetry:v1";

function withTimeout<T>(p: Promise<T>, ms: number, fallback: T): Promise<T> {
  return new Promise<T>((resolve) => {
    const timer = setTimeout(() => resolve(fallback), ms);
    p.then(
      (v) => {
        clearTimeout(timer);
        resolve(v);
      },
      () => {
        clearTimeout(timer);
        resolve(fallback);
      },
    );
  });
}

async function fetchOraclePrice(): Promise<number | null> {
  if (!contractsDeployed) return null;
  try {
    const data = encodeFunctionData({ abi: testnetDemoOracleAbi, functionName: "getPrice" });
    const raw = await rpcCall<Hex>("eth_call", [{ to: addresses.oracle, data }, "latest"]);
    const [p] = decodeFunctionResult({ abi: testnetDemoOracleAbi, functionName: "getPrice", data: raw }) as [bigint, number];
    const usd = Number(p) / 1_000_000;
    return Number.isFinite(usd) && usd > 0 ? usd : null;
  } catch {
    return null;
  }
}

type DbStats = Pick<LiveTelemetry, "encryptedOps" | "uniqueBorrowers" | "lastIndexedBlock" | "syncLagSeconds" | "breakdown"> | null;

async function fetchDbStats(): Promise<DbStats> {
  const sql = getDb();
  if (!sql) return null;
  try {
    await ensureSchema();
    const [byTypeRows, uniqueRows, stateRows] = await Promise.all([
      sql`SELECT event_name, COUNT(*)::int AS count FROM vault_events GROUP BY event_name`,
      sql`SELECT COUNT(DISTINCT borrower)::int AS count FROM vault_events WHERE borrower IS NOT NULL`,
      sql`SELECT last_synced_block::text AS block, updated_at FROM indexer_state WHERE chain_id = ${BSC_TESTNET_CHAIN_ID}`,
    ]);
    const counts: Record<string, number> = {};
    let total = 0;
    for (const r of byTypeRows) {
      const c = Number(r.count ?? 0);
      counts[String(r.event_name)] = c;
      total += c;
    }
    const updatedAt = stateRows[0]?.updated_at ? new Date(String(stateRows[0].updated_at)).getTime() : null;
    return {
      encryptedOps: total,
      uniqueBorrowers: Number(uniqueRows[0]?.count ?? 0),
      lastIndexedBlock: stateRows[0]?.block ? String(stateRows[0].block) : null,
      syncLagSeconds: updatedAt ? Math.max(0, (Date.now() - updatedAt) / 1000) : null,
      breakdown: {
        deposits: counts.CollateralDeposited ?? 0,
        borrows: counts.Borrowed ?? 0,
        repays: counts.Repaid ?? 0,
        withdrawals: counts.CollateralWithdrawn ?? 0,
        liquidationChecks: counts.LiquidationCheckRequested ?? 0,
        healthyChecks: counts.LiquidationCheckHealthy ?? 0,
        liquidations: counts.VaultLiquidated ?? 0,
      },
    };
  } catch {
    return null;
  }
}

/** Live protocol telemetry with cache + hard timeout; never throws. */
export async function getLiveStats(): Promise<LiveTelemetry> {
  try {
    const cached = await withTimeout(cacheGet<LiveTelemetry>(TELEMETRY_CACHE_KEY), 800, null);
    if (cached && typeof cached.bnbPriceUsd === "number") return cached;

    const [price, db] = await Promise.all([
      withTimeout(fetchOraclePrice(), TELEMETRY_TIMEOUT_MS, null),
      withTimeout(fetchDbStats(), TELEMETRY_TIMEOUT_MS, null),
    ]);

    const telemetry: LiveTelemetry = {
      ...FALLBACK_TELEMETRY,
      bnbPriceUsd: price ?? FALLBACK_TELEMETRY.bnbPriceUsd,
      ...(db ?? {}),
      live: price !== null || db !== null,
    };
    if (telemetry.live) {
      void cacheSet(TELEMETRY_CACHE_KEY, telemetry, 15).catch(() => undefined);
    }
    return telemetry;
  } catch {
    return FALLBACK_TELEMETRY;
  }
}

/** Optional LLM enrichment. Returns null on any failure so the deterministic answer is kept. */
async function enrichWithLlm(
  base: AssistantReply,
  message: string,
  lang: AssistantLang,
  telemetry: LiveTelemetry,
  history: Array<{ role: "user" | "assistant"; content: string }>,
): Promise<string | null> {
  const gatewayKey = process.env.AI_GATEWAY_API_KEY?.trim();
  const openaiKey = process.env.OPENAI_API_KEY?.trim();
  if (!gatewayKey && !openaiKey) return null;

  const url = gatewayKey ? "https://ai-gateway.vercel.sh/v1/chat/completions" : "https://api.openai.com/v1/chat/completions";
  const model = gatewayKey
    ? process.env.ASSISTANT_MODEL?.trim() || "openai/gpt-4o-mini"
    : process.env.ASSISTANT_MODEL?.trim() || "gpt-4o-mini";

  const system =
    "You are the OffBook Skill Agent. Answer ONLY from the knowledge base and the draft answer below. " +
    "Never invent addresses, numbers, audits, or features. Plain text only, no markdown. Keep it concise. " +
    (lang === "zh" ? "Reply in Simplified Chinese." : "Reply in English.") +
    "\n\nKNOWLEDGE BASE:\n" +
    knowledgeBase(telemetry) +
    "\n\nDRAFT ANSWER:\n" +
    base.answer +
    (base.steps ? "\nSteps:\n" + base.steps.map((s, i) => i + 1 + ". " + s).join("\n") : "");

  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 6000);
  try {
    const res = await fetch(url, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        authorization: "Bearer " + (gatewayKey || openaiKey),
      },
      body: JSON.stringify({
        model,
        temperature: 0.2,
        max_tokens: 500,
        messages: [
          { role: "system", content: system },
          ...history.slice(-6).map((h) => ({ role: h.role, content: h.content.slice(0, 1500) })),
          { role: "user", content: message },
        ],
      }),
      signal: ctrl.signal,
    });
    if (!res.ok) return null;
    const json = (await res.json()) as { choices?: Array<{ message?: { content?: string } }> };
    const text = json.choices?.[0]?.message?.content?.trim();
    if (!text || text.length < 20) return null;
    return text.replace(/[*#`]/g, "");
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

export async function POST(req: Request) {
  const started = Date.now();
  let rlHeaders: Record<string, string> = {};
  try {
    const rl = await checkRateLimit("api", clientIdentifier(req));
    rlHeaders = rl.headers;
    if (!rl.allowed) {
      return NextResponse.json(
        { ok: false, error: "Rate limit exceeded. Please wait a moment and try again." },
        { status: 429, headers: rl.headers },
      );
    }
  } catch {
    // Rate limiter failure must not break the assistant.
  }

  const MAX_BODY_BYTES = 32 * 1024;
  const contentLength = Number(req.headers.get("content-length") ?? 0);
  if (Number.isFinite(contentLength) && contentLength > MAX_BODY_BYTES) {
    return NextResponse.json({ ok: false, error: "Request body too large" }, { status: 413, headers: rlHeaders });
  }

  let raw: unknown;
  try {
    const text = await req.text();
    if (Buffer.byteLength(text, "utf8") > MAX_BODY_BYTES) {
      return NextResponse.json({ ok: false, error: "Request body too large" }, { status: 413, headers: rlHeaders });
    }
    raw = JSON.parse(text);
  } catch {
    return NextResponse.json({ ok: false, error: "Invalid JSON body" }, { status: 400, headers: rlHeaders });
  }

  const parsed = BodySchema.safeParse(raw);
  if (!parsed.success) {
    return NextResponse.json(
      { ok: false, error: "Invalid request", issues: parsed.error.issues.map((i) => ({ path: i.path.join("."), message: i.message })) },
      { status: 400, headers: rlHeaders },
    );
  }

  const { message, history = [] } = parsed.data;
  const lang: AssistantLang = parsed.data.lang ?? (/[\u4e00-\u9fff]/.test(message) ? "zh" : "en");

  try {
    const telemetry = await getLiveStats();
    const reply = answerQuestion({ message, lang, history, telemetry });

    const enriched = await enrichWithLlm(reply, message, lang, telemetry, history);
    const finalReply: AssistantReply = enriched ? { ...reply, answer: enriched, engine: "skill-agent+llm" } : reply;

    return NextResponse.json(
      {
        ok: true,
        lang,
        ...finalReply,
        telemetry: {
          live: telemetry.live,
          uniqueBorrowers: telemetry.uniqueBorrowers,
          plaintextLeakedBytes: telemetry.plaintextLeakedBytes,
          lastIndexedBlock: telemetry.lastIndexedBlock,
          syncLagSeconds: telemetry.syncLagSeconds == null ? null : Math.round(telemetry.syncLagSeconds),
        },
        latencyMs: Date.now() - started,
      },
      { status: 200, headers: { ...rlHeaders, "cache-control": "no-store" } },
    );
  } catch {
    // Last-resort deterministic answer with fallback telemetry — the assistant never fails.
    const reply = answerQuestion({ message, lang, history, telemetry: FALLBACK_TELEMETRY });
    return NextResponse.json(
      { ok: true, lang, ...reply, latencyMs: Date.now() - started },
      { status: 200, headers: { ...rlHeaders, "cache-control": "no-store" } },
    );
  }
}
