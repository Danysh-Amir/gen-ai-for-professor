import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { SUPABASE_KEY, SUPABASE_URL } from "@/lib/supabase";

// WooCommerce posts the new read-only keys here from the store's own server after the owner approves.
// It carries no session, so the one-time state (sent as user_id) is what ties the keys to the customer.
export async function POST(request: NextRequest) {
  let body: Record<string, unknown>;
  try { body = await request.json(); } catch { return NextResponse.json({ ok: false }, { status: 400 }); }
  const state = String(body.user_id ?? ""), key = String(body.consumer_key ?? ""), secret = String(body.consumer_secret ?? "");
  if (!/^[0-9a-f]{64}$/.test(state) || !key.startsWith("ck_") || !secret.startsWith("cs_") || String(body.key_permissions ?? "read") !== "read") {
    return NextResponse.json({ ok: false }, { status: 400 });
  }
  const anon = createClient(SUPABASE_URL, SUPABASE_KEY, { auth: { persistSession: false } });
  const { data, error } = await anon.rpc("connection_save_from_state", {
    p_state: state, p_provider: "woocommerce", p_label: null, p_shop: null, p_secret: { consumer_key: key, consumer_secret: secret },
  });
  if (error || !data) return NextResponse.json({ ok: false }, { status: 400 });
  return NextResponse.json({ ok: true });
}
