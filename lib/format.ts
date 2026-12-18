import { cache } from "react";

export const CATEGORIES: Record<string, string> = {
  size_fit: "Size or fit mismatch",
  not_as_described: "Not as described",
  defect_quality: "Defect or quality",
  damaged_delivery: "Damaged in delivery",
  wrong_missing: "Wrong or missing item",
  delivery_delay: "Delay or failed delivery",
  change_of_mind: "Change of mind",
  unusual_activity: "Unusual activity",
  unknown: "Not enough information to sort",
};

/** One colour per cause, the same in every chart, dot and tag. */
export const CAUSE_COLORS: Record<string, string> = {
  size_fit: "#8f82ff",
  damaged_delivery: "#ff8a3d",
  defect_quality: "#22d3ee",
  change_of_mind: "#d08bff",
  wrong_missing: "#ff4d6d",
  not_as_described: "#ffc94d",
  delivery_delay: "#36e39b",
  unusual_activity: "#ff6fd1",
  unknown: "#3b3f48",
};
export const causeColor = (category: string | null | undefined) => (category && CAUSE_COLORS[category]) || "#4a4e57";

/** How each kind of party is named in sentences. */
export const PARTY_NAMES: Record<string, string> = { sku: "SKU", vendor: "vendor", rider: "rider or courier", customer: "customer", category: "cause" };

export const FIELDS: { key: string; label: string; hint: string }[] = [
  { key: "order_id", label: "Order ID", hint: "Needed with or instead of SKU" },
  { key: "sku", label: "SKU", hint: "Product code" },
  { key: "product", label: "Product name", hint: "" },
  { key: "reason", label: "Return reason", hint: "Needed with or instead of notes" },
  { key: "notes", label: "Support notes", hint: "" },
  { key: "refund_amount", label: "Refund amount", hint: "" },
  { key: "date", label: "Date", hint: "" },
  { key: "customer_ref", label: "Customer", hint: "For repeat-claim patterns" },
  { key: "vendor_ref", label: "Vendor", hint: "For vendor scorecards" },
  { key: "rider_ref", label: "Rider or courier", hint: "For delivery scorecards" },
  { key: "price", label: "Item price", hint: "Selling price, for vendor price-band rules" },
  { key: "quantity", label: "Quantity", hint: "Units in the order line" },
  { key: "payment_method", label: "Payment method", hint: "COD or prepaid" },
  { key: "city", label: "City", hint: "For courier and refusal comparisons" },
  { key: "outcome", label: "Delivery status", hint: "Delivered, refused, returned or pending" },
  { key: "shipping_cost", label: "Delivery cost", hint: "What the courier charges you" },
  { key: "discount", label: "Discount", hint: "" },
];

/** Languages the AI can write reports, explanations, drafts and summaries in. It reads returns in any language. */
export const REPORT_LANGUAGES = ["English", "Spanish", "French", "German", "Italian", "Portuguese", "Polish", "Dutch", "Arabic", "Urdu", "Roman Urdu", "Hindi", "Turkish", "Chinese"];

/** Fields only orders files carry. */
export const ORDER_ONLY = ["quantity", "payment_method", "city", "outcome", "shipping_cost", "discount"];

export const CURRENCIES = {
  GBP: { label: "Pound sterling (£)", locale: "en-GB", digits: 2 },
  USD: { label: "US dollar ($)", locale: "en-US", digits: 2 },
  PKR: { label: "Pakistani rupee (Rs)", locale: "en-PK", digits: 0 },
  EUR: { label: "Euro (€)", locale: "en-IE", digits: 2 },
} as const;
export type Currency = keyof typeof CURRENCIES;

export const MARKETS = {
  UK: { label: "United Kingdom", currency: "GBP" },
  US: { label: "United States", currency: "USD" },
  PK: { label: "Pakistan", currency: "PKR" },
  Other: { label: "Somewhere else", currency: "USD" },
} as const;
export type Market = keyof typeof MARKETS;

// The signed-in shop's currency, held for the length of one request (set by requireUser).
const currencyStore = cache(() => ({ code: "USD" as Currency, timeZone: "UTC" }));
export function setCurrency(code: string | null | undefined) {
  if (code && code in CURRENCIES) currencyStore().code = code as Currency;
}

const ZONES: Record<string, string> = { UK: "Europe/London", US: "America/New_York", PK: "Asia/Karachi" };
/** Times are shown in the shop's own time zone, from where it sells. */
export function setMarket(market: string | null | undefined) {
  currencyStore().timeZone = ZONES[market ?? ""] ?? "UTC";
}

export const money = (n: number | string | null | undefined) => {
  if (n == null) return "–";
  const c = CURRENCIES[currencyStore().code];
  return new Intl.NumberFormat(c.locale, { style: "currency", currency: currencyStore().code, minimumFractionDigits: c.digits, maximumFractionDigits: c.digits }).format(Number(n));
};

export const num = (n: number | string | null | undefined, digits = 0) =>
  n == null ? "–" : new Intl.NumberFormat("en-US", { maximumFractionDigits: digits }).format(Number(n));

export const day = (value: string | null | undefined) =>
  value ? new Intl.DateTimeFormat("en-GB", {
    day: "numeric", month: "short", year: "numeric",
    // A plain date has no time of day, so it is read as written; a timestamp uses the shop's time zone.
    timeZone: value.length <= 10 ? "UTC" : currencyStore().timeZone,
  }).format(new Date(value)).replace("Sept", "Sep") : "–";

export const dateTime = (value: string | null | undefined) =>
  value ? new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: currencyStore().timeZone }).format(new Date(value)).replace("Sept", "Sep") : "–";

/** "2026-09" → "Sep 2026" (en-GB writes "Sept 26", which reads like a date). */
export const monthLabel = (m: string) =>
  new Intl.DateTimeFormat("en-US", { month: "short", year: "numeric", timeZone: "UTC" }).format(new Date(`${m.slice(0, 7)}-01T00:00:00Z`));
