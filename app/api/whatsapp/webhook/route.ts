import { createClient } from "@supabase/supabase-js";
import { NextResponse, type NextRequest } from "next/server";
import { signatureOk } from "@/lib/integrations/whatsapp";
import { SUPABASE_KEY, SUPABASE_URL } from "@/lib/supabase";

// Meta's webhook for WhatsApp: GET is the one-time verification, POST carries buyer replies and delivery receipts.
// Env: WHATSAPP_VERIFY_TOKEN (any string you also type in Meta) and WHATSAPP_APP_SECRET (to check signatures).

export async function GET(request: NextRequest) {
  const q = request.nextUrl.searchParams;
  const token = process.env.WHATSAPP_VERIFY_TOKEN;
  if (token && q.get("hub.mode") === "subscribe" && q.get("hub.verify_token") === token) {
    return new NextResponse(q.get("hub.challenge") ?? "", { status: 200 });
  }
  return new NextResponse("forbidden", { status: 403 });
}

type Change = { value?: {
  metadata?: { phone_number_id?: string };
  messages?: { from?: string; type?: string; text?: { body?: string }; button?: { text?: string }; interactive?: { button_reply?: { title?: string } }; context?: { id?: string } }[];
  statuses?: { id?: string; status?: string }[];
} };

export async function POST(request: NextRequest) {
  const raw = await request.text();
  if (!signatureOk(raw, request.headers.get("x-hub-signature-256"))) return new NextResponse("bad signature", { status: 401 });
  let body: { entry?: { changes?: Change[] }[] };
  try { body = JSON.parse(raw); } catch { return NextResponse.json({ ok: false }, { status: 400 }); }
  const db = createClient(SUPABASE_URL, SUPABASE_KEY, { auth: { persistSession: false } });
  for (const entry of body.entry ?? []) {
    for (const change of entry.changes ?? []) {
      const v = change.value ?? {};
      const pid = v.metadata?.phone_number_id ?? "";
      for (const m of v.messages ?? []) {
        const text = m.text?.body ?? m.button?.text ?? m.interactive?.button_reply?.title ?? "";
        await db.rpc("wa_inbound", { p_phone_number_id: pid, p_from: m.from ?? "", p_text: text.slice(0, 300), p_context: m.context?.id ?? null });
      }
      for (const s of v.statuses ?? []) {
        if (s.id && s.status) await db.rpc("wa_status", { p_wa_id: s.id, p_status: s.status });
      }
    }
  }
  return NextResponse.json({ ok: true });
}
