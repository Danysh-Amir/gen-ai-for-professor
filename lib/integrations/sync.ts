import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { PROVIDERS, outcomeOf, type ProviderId } from "./catalogue";
import { trackLeopards, trackPostex, type Tracked } from "./couriers";
import * as shopify from "./shopify";
import * as woo from "./woocommerce";

// One sync = pull what changed, stage it as an upload that waits for the customer, and record the result.
// Store data never skips the column check or the "Check your data" questions: it lands in Uploads like a CSV would.

export type SyncResult = { message: string; uploads: string[] };
const CHUNK = 30000;
const daysAgo = (n: number) => new Date(Date.now() - n * 864e5).toISOString();

async function stage(supabase: SupabaseClient, provider: ProviderId, kind: "orders" | "returns", headers: string[], mapping: Record<string, string>, rows: Record<string, string>[]) {
  const ids: string[] = [];
  const stamp = new Date().toISOString().slice(0, 16).replace("T", " ");
  for (let i = 0; i < rows.length; i += CHUNK) {
    const part = rows.length > CHUNK ? ` part ${i / CHUNK + 1}` : "";
    const { data, error } = await supabase.rpc("connection_stage_upload", {
      p_provider: provider, p_kind: kind, p_filename: `${PROVIDERS[provider].name} ${kind} ${stamp}${part}`,
      p_headers: headers, p_mapping: mapping, p_rows: rows.slice(i, i + CHUNK),
    });
    if (error) throw new Error(`Could not save the synced ${kind}: ${error.message}`);
    if (data) ids.push(data as string);
  }
  return ids;
}

export async function syncConnection(supabase: SupabaseClient, provider: ProviderId): Promise<SyncResult> {
  if (provider === "whatsapp") return { message: "WhatsApp has nothing to pull. Send order confirmations from the Cash on delivery page; replies arrive by themselves.", uploads: [] };
  const { data: conn } = await supabase.from("connections").select("provider, shop_domain, last_sync_at").eq("provider", provider).maybeSingle();
  if (!conn) throw new Error("Connect the account first.");
  const { data: secret, error } = await supabase.rpc("connection_secret", { p_provider: provider });
  if (error || !secret) throw new Error("The saved details could not be read. Connect the account again.");
  await supabase.rpc("connection_mark", { p_provider: provider, p_status: "syncing", p_message: null, p_records: 0 });

  try {
    let result: SyncResult;
    if (provider === "shopify" || provider === "woocommerce") {
      // First sync goes back 60 days; later ones overlap a day so nothing is missed (duplicates are imported once).
      const since = conn.last_sync_at ? new Date(new Date(conn.last_sync_at).getTime() - 864e5).toISOString() : daysAgo(60);
      const pulled = provider === "shopify"
        ? await shopify.pullShopify(conn.shop_domain, secret.access_token, since)
        : await woo.pullWoo(conn.shop_domain, secret, since);
      const uploads = [
        ...(await stage(supabase, provider, "orders", shopify.ORDER_HEADERS, shopify.ORDER_MAPPING, pulled.orderRows)),
        ...(await stage(supabase, provider, "returns", shopify.RETURN_HEADERS, shopify.RETURN_MAPPING, pulled.returnRows)),
      ];
      if (pulled.shipments.length) await supabase.rpc("shipments_save", { p_rows: pulled.shipments });
      const message = pulled.orders === 0
        ? "Up to date: no orders changed since the last sync."
        : `${pulled.orders} orders and ${pulled.returnRows.length} refunded items are waiting in Uploads for you to check and import.`;
      await supabase.rpc("connection_mark", { p_provider: provider, p_status: "connected", p_message: message, p_records: pulled.orderRows.length + pulled.returnRows.length });
      result = { message, uploads };
    } else {
      const { data: due } = await supabase.from("shipments").select("tracking, order_id").eq("courier", provider).eq("final", false).limit(500);
      const numbers = (due ?? []).map((d) => d.tracking as string);
      if (!numbers.length) {
        const message = "No open parcels to check. Tracking numbers arrive with orders from a connected store.";
        await supabase.rpc("connection_mark", { p_provider: provider, p_status: "connected", p_message: message, p_records: 0 });
        return { message, uploads: [] };
      }
      const tracked: Tracked[] = provider === "leopards" ? await trackLeopards(secret, numbers) : await trackPostex(secret, numbers);
      const byTracking = new Map((due ?? []).map((d) => [d.tracking as string, d.order_id as string | null]));
      const updates = tracked.map((t) => ({ tracking: t.tracking, status: t.status, final: outcomeOf(t.status).final }));
      await supabase.rpc("shipments_update", { p_rows: updates });
      const outcomes = tracked.map((t) => ({ order_id: byTracking.get(t.tracking) ?? t.order_id, outcome: outcomeOf(t.status).outcome, courier: PROVIDERS[provider].name }))
        .filter((o) => o.order_id && o.outcome !== "pending");
      const { data: changed } = await supabase.rpc("orders_set_outcome", { p_rows: outcomes });
      if ((changed as number) > 0) await supabase.rpc("refresh_insights");
      const message = `Checked ${tracked.length} of ${numbers.length} parcels; ${changed ?? 0} orders updated to delivered, refused or returned.`;
      await supabase.rpc("connection_mark", { p_provider: provider, p_status: "connected", p_message: message, p_records: tracked.length });
      result = { message, uploads: [] };
    }
    return result;
  } catch (e) {
    const message = e instanceof Error ? e.message : "The sync failed.";
    await supabase.rpc("connection_mark", { p_provider: provider, p_status: "error", p_message: message, p_records: 0 });
    await supabase.rpc("log_failure", { p_source: `Website: ${PROVIDERS[provider].name} sync`, p_message: message, p_upload: null });
    throw e;
  }
}
