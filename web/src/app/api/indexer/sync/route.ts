import { NextResponse } from "next/server";
import { syncEvents } from "@/lib/server/indexer";
import { checkRateLimit, clientIdentifier } from "@/lib/server/redis";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

async function handle(req: Request, force: boolean) {
  const rl = await checkRateLimit("api", clientIdentifier(req));
  if (!rl.allowed) {
    return NextResponse.json(
      { ok: false, error: "Rate limit exceeded" },
      { status: 429, headers: { ...rl.headers, "cache-control": "no-store" } },
    );
  }
  try {
    const result = await syncEvents({ force });
    return NextResponse.json(result, {
      status: result.ok ? 200 : 503,
      headers: { ...rl.headers, "cache-control": "no-store" },
    });
  } catch (e) {
    return NextResponse.json(
      { ok: false, error: e instanceof Error ? e.message : String(e) },
      { status: 500, headers: { ...rl.headers, "cache-control": "no-store" } },
    );
  }
}

export async function GET(req: Request) {
  return handle(req, false);
}

export async function POST(req: Request) {
  return handle(req, false);
}
