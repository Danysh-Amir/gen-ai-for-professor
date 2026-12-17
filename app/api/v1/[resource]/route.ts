import { createClient } from "@supabase/supabase-js";
import { NextResponse, type NextRequest } from "next/server";
import { SUPABASE_KEY, SUPABASE_URL } from "@/lib/supabase";

// Public read-only API. Authorization: Bearer rs_live_...  Resources: summary, findings, returns, orders.
// Optional query: limit (1-1000, default 100), since (YYYY-MM-DD).
const RESOURCES = new Set(["summary", "findings", "returns", "orders"]);

export async function GET(request: NextRequest, { params }: { params: Promise<{ resource: string }> }) {
  const { resource } = await params;
  if (!RESOURCES.has(resource)) return NextResponse.json({ error: "not_found", resources: [...RESOURCES] }, { status: 404 });
  const key = (request.headers.get("authorization") ?? "").replace(/^Bearer\s+/i, "").trim();
  if (!/^rs_live_[0-9a-f]{64}$/.test(key)) return NextResponse.json({ error: "missing_or_malformed_key" }, { status: 401 });
  const limit = Number(request.nextUrl.searchParams.get("limit") ?? 100);
  const since = request.nextUrl.searchParams.get("since");
  if (since && !/^\d{4}-\d{2}-\d{2}$/.test(since)) return NextResponse.json({ error: "since_must_be_YYYY-MM-DD" }, { status: 400 });
  const db = createClient(SUPABASE_URL, SUPABASE_KEY, { auth: { persistSession: false } });
  const { data, error } = await db.rpc("api_call", { p_key: key, p_resource: resource, p_limit: Number.isFinite(limit) ? limit : 100, p_since: since });
  if (error) {
    if (error.message.includes("invalid_key")) return NextResponse.json({ error: "invalid_or_revoked_key" }, { status: 401 });
    console.error("api", error.message);
    return NextResponse.json({ error: "server_error" }, { status: 500 });
  }
  return NextResponse.json({ data, resource, generated_at: new Date().toISOString() }, { headers: { "Cache-Control": "no-store" } });
}
