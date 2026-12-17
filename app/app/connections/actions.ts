"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { flash } from "@/lib/flash";
import { requireUser } from "@/lib/session";
import { PROVIDERS, isProvider } from "@/lib/integrations/catalogue";
import { checkLeopards, checkPostex } from "@/lib/integrations/couriers";
import { checkWhatsapp } from "@/lib/integrations/whatsapp";
import * as shopify from "@/lib/integrations/shopify";
import * as woo from "@/lib/integrations/woocommerce";
import { syncConnection } from "@/lib/integrations/sync";

const PAGE = "/app/connections";
const go = (message: string, kind: "error" | "notice" = "error"): Promise<never> => flash(PAGE, message, kind);

async function origin() {
  const h = await headers();
  const host = h.get("x-forwarded-host") ?? h.get("host") ?? "";
  return `${host.startsWith("localhost") ? "http" : "https"}://${host}`;
}

/** Shopify and WooCommerce: send the customer to approve read-only access on the store's own page. */
export async function startStoreSignIn(form: FormData) {
  const { supabase } = await requireUser();
  const provider = String(form.get("provider"));
  const input = String(form.get("shop") ?? "");
  if (provider === "shopify") {
    if (!shopify.shopifyConfigured()) return go("Shopify sign-in is not switched on for this site yet. Upload a Shopify orders export in the meantime.");
    const shop = shopify.normalizeShop(input);
    if (!shop) return go("Enter your Shopify address, for example your-store.myshopify.com.");
    const { data: state, error } = await supabase.rpc("oauth_state_create", { p_provider: "shopify", p_shop: shop });
    if (error || !state) return go("Could not start the Shopify sign-in. Try again.");
    redirect(shopify.authorizeUrl(shop, state as string, `${await origin()}/api/connect/shopify/callback`));
  }
  if (provider === "woocommerce") {
    const store = woo.normalizeStore(input);
    if (!store) return go("Enter your store's web address, for example https://shop.example.pk. It must use https.");
    const { data: state, error } = await supabase.rpc("oauth_state_create", { p_provider: "woocommerce", p_shop: store });
    if (error || !state) return go("Could not start the WooCommerce sign-in. Try again.");
    redirect(woo.authorizeUrl(store, state as string, await origin()));
  }
  return go("That store platform is not available yet.");
}

/** Couriers: check the key with the courier first, then store it encrypted. */
export async function connectCourier(form: FormData) {
  const { supabase } = await requireUser();
  const provider = String(form.get("provider"));
  if (provider !== "leopards" && provider !== "postex" && provider !== "whatsapp") return go("That connection is not available yet.");
  const p = PROVIDERS[provider];
  const secret: Record<string, string> = {};
  for (const f of p.fields) {
    const v = String(form.get(f.name) ?? "").trim();
    if (f.optional && !v) continue;
    if (!v || v.length > 500) return go(`Enter the ${f.label.toLowerCase()} from your ${p.name} account.`);
    secret[f.name] = v;
  }
  let detail: string;
  try {
    detail = provider === "leopards"
      ? await checkLeopards({ api_key: secret.api_key, api_password: secret.api_password })
      : provider === "postex" ? await checkPostex({ token: secret.token })
      : await checkWhatsapp({ phone_number_id: secret.phone_number_id, access_token: secret.access_token });
  } catch (e) {
    return go(e instanceof Error ? e.message : `${p.name} did not accept these details.`);
  }
  const { error } = await supabase.rpc("connection_save", { p_provider: provider, p_label: provider === "whatsapp" ? detail : `${p.name} account`, p_shop: provider === "whatsapp" ? secret.phone_number_id : null, p_secret: secret });
  if (error) return go("The connection could not be saved. Try again.");
  revalidatePath(PAGE);
  return go(provider === "whatsapp"
    ? `WhatsApp is connected (${detail}). Send confirmations from the Cash on delivery page.`
    : `${p.name} is connected (${detail}). Parcel status syncs from your store's tracking numbers.`, "notice");
}

export async function syncNow(form: FormData) {
  const { supabase } = await requireUser();
  const provider = String(form.get("provider"));
  if (!isProvider(provider)) return go("Unknown connection.");
  let message: string;
  try {
    message = (await syncConnection(supabase, provider)).message;
  } catch (e) {
    return go(e instanceof Error ? e.message : "The sync failed. Try again in a minute.");
  }
  revalidatePath("/app", "layout");
  return go(message, "notice");
}

export async function disconnect(form: FormData) {
  const { supabase } = await requireUser();
  const provider = String(form.get("provider"));
  if (!isProvider(provider)) return go("Unknown connection.");
  const { error } = await supabase.rpc("connection_remove", { p_provider: provider });
  if (error) return go("Could not disconnect. Try again.");
  revalidatePath(PAGE);
  return go(`${PROVIDERS[provider].name} is disconnected and its saved details were deleted. Data already imported stays.`, "notice");
}
