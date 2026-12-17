import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";

// WhatsApp Business Cloud API (Meta). Free test number and 1,000 free service conversations a month.
// A business may start a conversation only with an approved template; replies come back by webhook.
const GRAPH = "https://graph.facebook.com/v21.0";

export type WaSecret = { phone_number_id: string; access_token: string; template?: string; language?: string };

/** Pakistani mobile numbers as WhatsApp expects them: 03001234567 or +92 300 1234567 -> 923001234567. */
export function waNumber(raw: string | null | undefined): string | null {
  const d = (raw ?? "").replace(/\D/g, "");
  if (/^03\d{9}$/.test(d)) return `92${d.slice(1)}`;
  if (/^923\d{9}$/.test(d)) return d;
  if (/^3\d{9}$/.test(d)) return `92${d}`;
  if (d.length >= 11 && d.length <= 15 && !d.startsWith("0")) return d;
  return null;
}

/** The message a seller can also send by hand through a wa.me link. */
export function confirmText(shop: string, order: string, amount: string) {
  return `Assalam o Alaikum! ${shop} se aap ka order ${order} (${amount}) cash on delivery par bhejna hai. Confirm karne ke liye 1 reply karein, cancel ke liye 2. Shukriya!`;
}

export async function checkWhatsapp(s: WaSecret) {
  if (!/^\d{6,20}$/.test(s.phone_number_id)) throw new Error("The phone number ID is the long number under WhatsApp > API Setup, not the phone number itself.");
  const res = await fetch(`${GRAPH}/${s.phone_number_id}?fields=display_phone_number,verified_name`, {
    headers: { Authorization: `Bearer ${s.access_token}` }, cache: "no-store", signal: AbortSignal.timeout(10000),
  });
  const body = await res.json().catch(() => null);
  if (!res.ok) throw new Error(`Meta did not accept these details: ${body?.error?.message ?? `HTTP ${res.status}`}`);
  return `${body.verified_name ?? "WhatsApp"} ${body.display_phone_number ?? ""}`.trim();
}

/** Sends the confirmation template. hello_world (Meta's test template) takes no parameters. */
export async function sendConfirmation(s: WaSecret, to: string, params: { shop: string; order: string; amount: string }) {
  const name = s.template?.trim() || "hello_world";
  const template = name === "hello_world"
    ? { name, language: { code: "en_US" } }
    : { name, language: { code: s.language?.trim() || "en" }, components: [{ type: "body", parameters: [params.shop, params.order, params.amount].map((text) => ({ type: "text", text })) }] };
  const res = await fetch(`${GRAPH}/${s.phone_number_id}/messages`, {
    method: "POST",
    headers: { Authorization: `Bearer ${s.access_token}`, "Content-Type": "application/json" },
    body: JSON.stringify({ messaging_product: "whatsapp", to, type: "template", template }),
    cache: "no-store", signal: AbortSignal.timeout(10000),
  });
  const body = await res.json().catch(() => null);
  if (!res.ok) throw new Error(body?.error?.error_data?.details ?? body?.error?.message ?? `HTTP ${res.status}`);
  return String(body?.messages?.[0]?.id ?? "");
}

/** Meta signs every webhook with the app secret (X-Hub-Signature-256). */
export function signatureOk(raw: string, header: string | null) {
  const secret = process.env.WHATSAPP_APP_SECRET;
  if (!secret || !header?.startsWith("sha256=")) return false;
  const want = Buffer.from(createHmac("sha256", secret).update(raw).digest("hex"));
  const got = Buffer.from(header.slice(7));
  return want.length === got.length && timingSafeEqual(want, got);
}
