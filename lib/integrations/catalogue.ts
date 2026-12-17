// Which connections are live, and what each one needs. Shared by the page and the server code.

export type ProviderId = "shopify" | "woocommerce" | "leopards" | "postex";
export type Field = { name: string; label: string; type?: "text" | "password" | "url"; placeholder?: string; hint?: string };
export type Provider = {
  id: ProviderId; name: string; kind: "store" | "courier"; how: "signin" | "keys";
  syncs: string; fields: Field[]; where?: string[]; docs?: string;
};

export const PROVIDERS: Record<ProviderId, Provider> = {
  shopify: {
    id: "shopify", name: "Shopify", kind: "store", how: "signin",
    syncs: "orders, refunds, return reasons and tracking numbers",
    fields: [{ name: "shop", label: "Store address", type: "text", placeholder: "your-store.myshopify.com" }],
  },
  woocommerce: {
    id: "woocommerce", name: "WooCommerce", kind: "store", how: "signin",
    syncs: "orders, refunds and their reasons",
    fields: [{ name: "shop", label: "Store address", type: "url", placeholder: "https://shop.example.pk" }],
  },
  leopards: {
    id: "leopards", name: "Leopards", kind: "courier", how: "keys",
    syncs: "delivery status of your parcels: delivered, refused or returned",
    fields: [
      { name: "api_key", label: "API key", type: "password" },
      { name: "api_password", label: "API password", type: "password" },
    ],
    where: ["Sign in to your Leopards merchant portal.", "Open API Settings, then API Management.", "Copy the API key (press Generate if there is none) and the API password you set there."],
  },
  postex: {
    id: "postex", name: "PostEx", kind: "courier", how: "keys",
    syncs: "delivery status of your parcels: delivered, refused or returned",
    fields: [{ name: "token", label: "API token", type: "password" }],
    where: ["Sign in to your PostEx merchant dashboard.", "Open the Settings menu, then Developer Guide.", "Copy the API token."],
  },
};

export const isProvider = (v: string): v is ProviderId => v in PROVIDERS;

/** Outcome of a courier status, in the words orders use. Anything else is still on its way. */
export function outcomeOf(status: string): { outcome: "delivered" | "refused" | "returned" | "pending"; final: boolean } {
  const s = status.toLowerCase();
  if (/refus|reject|not accepted/.test(s)) return { outcome: "refused", final: true };
  if (/return|rts|rto/.test(s)) return { outcome: "returned", final: /returned to (shipper|origin|merchant)|return delivered|rts delivered|rto delivered|returned$/.test(s) || /^returned/.test(s) };
  if (/cancel/.test(s)) return { outcome: "pending", final: true };
  if (/deliver/.test(s) && !/undeliver|out for deliver|attempt/.test(s)) return { outcome: "delivered", final: true };
  return { outcome: "pending", final: false };
}

/** Which courier a tracking company name belongs to. */
export function courierOf(company: string | null | undefined): string {
  const c = (company ?? "").toLowerCase();
  if (c.includes("leopard")) return "leopards";
  if (c.includes("postex") || c.includes("post ex")) return "postex";
  if (/\btcs\b/.test(c)) return "tcs";
  return c ? "other" : "other";
}
