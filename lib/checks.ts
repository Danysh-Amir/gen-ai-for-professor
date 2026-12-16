// "Check your data": the questions shown before a file is imported. Plain rules find the problems
// (supabase/migrations/0023_data_checks.sql); the customer answers each one, and nothing is guessed.

export type IssueKind = "duplicate" | "repeat_order" | "no_id" | "no_reason" | "bad_date" | "future_date" | "bad_refund" | "refund_over_price";

export type SampleRow = { row_no: number; order_id: string | null; sku: string | null; product: string | null; reason: string | null; date: string | null; refund: string | null; detail: Record<string, unknown> };
export type ValueGroup = { field: string; column: string; variants: { value: string; rows: number }[]; suggestion: string };
export type PriceItem = { key: string; rows: number; catalogue: number | null; name: string | null };
export type CheckPlan = {
  kind: "returns" | "orders";
  rows: number;
  issues: Partial<Record<IssueKind, { count: number; sample: SampleRow[]; row_nos: number[] }>>;
  values: ValueGroup[];
  price_key: "sku" | "product" | null;
  price_items: PriceItem[];
  price_items_more: number;
};

export type Decisions = {
  discard_kinds: IssueKind[];
  rows: Record<string, "keep" | "discard">;
  merges: { column: string; from: string[]; to: string }[];
  prices: Record<string, number>;
  constants: { rider_ref?: string; vendor_ref?: string; date?: string };
  refund_from_price: boolean;
};

/** Shown in this order. `keep` is the recommended answer, preselected in the dialog. */
export const ISSUES: Record<IssueKind, { title: string; body: string; keep: boolean; keepLabel: string; discardLabel: string }> = {
  duplicate: {
    title: "Rows that repeat an earlier row",
    body: "These rows match an earlier row in every detail. Importing them would count the same return twice.",
    keep: false, keepLabel: "Import them too", discardLabel: "Leave them out",
  },
  no_id: {
    title: "Rows with no order number or SKU",
    body: "Without either one, a return can't be linked to a product, a vendor or an order.",
    keep: false, keepLabel: "Import them anyway", discardLabel: "Leave them out",
  },
  repeat_order: {
    title: "Orders returned on more than one row",
    body: "Each of these orders appears on several rows with different details. That is normal when one order had several items, but it can also be the same refund claimed twice.",
    keep: true, keepLabel: "Keep them: separate items", discardLabel: "Leave them out",
  },
  no_reason: {
    title: "Rows with no reason",
    body: "The reason and the notes are both empty, so the cause can't be sorted and the analysis skips these rows either way. To include them, add the reason in your file and upload it again.",
    keep: false, keepLabel: "Keep them in the file", discardLabel: "Leave them out",
  },
  bad_date: {
    title: "Dates we can't read",
    body: "These dates don't exist or aren't in a format we recognise (for example 31/02/2026). Kept rows are imported without a date.",
    keep: true, keepLabel: "Keep them without a date", discardLabel: "Leave them out",
  },
  future_date: {
    title: "Dates in the future",
    body: "A return can't have happened after today, so these are probably typing mistakes. Kept rows are imported with the date as written.",
    keep: true, keepLabel: "Keep them as written", discardLabel: "Leave them out",
  },
  bad_refund: {
    title: "Refunds we can't read or below zero",
    body: "The refund is text, empty-looking or negative. Kept rows are imported, and an unreadable refund is left blank.",
    keep: true, keepLabel: "Keep them", discardLabel: "Leave them out",
  },
  refund_over_price: {
    title: "Refunds larger than the item price",
    body: "The refund is more than the price in the same row. Shipping or a goodwill payment can explain it; a typing mistake can too.",
    keep: true, keepLabel: "Keep them as written", discardLabel: "Leave them out",
  },
};
export const ISSUE_ORDER = Object.keys(ISSUES) as IssueKind[];

export const FIELD_NAMES: Record<string, string> = {
  sku: "SKU", product: "product name", vendor_ref: "vendor", rider_ref: "courier", city: "city", customer_ref: "customer",
};

export const COURIERS = ["TCS", "Leopards", "PostEx", "M&P", "Trax", "Call Courier", "BlueEx", "Rider", "Daewoo FastEx", "Pakistan Post"];

export type Step =
  | { type: "price" } | { type: "courier" } | { type: "date" } | { type: "refund" }
  | { type: "values"; field: string } | { type: "issue"; kind: IssueKind };

/** The dialogs this file needs, in order. An empty list means the file can be imported as it is. */
export function stepsFor(plan: CheckPlan, mapping: Record<string, string>): Step[] {
  const steps: Step[] = [];
  // Spellings first, so a product written two ways is priced once.
  for (const field of [...new Set(plan.values.map((v) => v.field))]) steps.push({ type: "values", field });
  if (!mapping.price && plan.price_items.length) steps.push({ type: "price" });
  if (!mapping.rider_ref) steps.push({ type: "courier" });
  if (!mapping.date) steps.push({ type: "date" });
  if (plan.kind === "returns" && !mapping.refund_amount) steps.push({ type: "refund" });
  for (const kind of ISSUE_ORDER) if (plan.issues[kind]?.count) steps.push({ type: "issue", kind });
  return steps;
}

const KINDS = new Set<string>(ISSUE_ORDER);
const text = (v: unknown, max: number) => (typeof v === "string" ? v.trim().slice(0, max) : "");

/** Accepts only the shape the database expects, whatever the browser sent. */
export function cleanDecisions(raw: unknown, headers: string[]): Decisions {
  const d = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const rows: Decisions["rows"] = {};
  for (const [k, v] of Object.entries((d.rows as object) ?? {})) if (/^\d{1,7}$/.test(k) && (v === "keep" || v === "discard")) rows[k] = v;
  const prices: Decisions["prices"] = {};
  for (const [k, v] of Object.entries((d.prices as object) ?? {}).slice(0, 500)) {
    const n = typeof v === "number" ? v : Number(v);
    if (k.length <= 200 && Number.isFinite(n) && n > 0 && n < 1e9) prices[k] = Math.round(n * 100) / 100;
  }
  const merges = (Array.isArray(d.merges) ? d.merges : []).slice(0, 300).flatMap((m) => {
    const column = text(m?.column, 200); const to = text(m?.to, 200);
    const from = (Array.isArray(m?.from) ? m.from : []).map((x: unknown) => text(x, 200)).filter((x: string) => x && x !== to).slice(0, 50);
    return headers.includes(column) && to && from.length ? [{ column, from, to }] : [];
  });
  const c = (d.constants ?? {}) as Record<string, unknown>;
  const constants: Decisions["constants"] = {};
  if (text(c.rider_ref, 80)) constants.rider_ref = text(c.rider_ref, 80);
  if (text(c.vendor_ref, 80)) constants.vendor_ref = text(c.vendor_ref, 80);
  if (/^\d{4}-\d{2}-\d{2}$/.test(text(c.date, 10)) && !Number.isNaN(Date.parse(text(c.date, 10)))) constants.date = text(c.date, 10);
  return {
    discard_kinds: (Array.isArray(d.discard_kinds) ? d.discard_kinds : []).filter((k): k is IssueKind => KINDS.has(k)),
    rows, merges, prices, constants, refund_from_price: d.refund_from_price === true,
  };
}

/** Intake warnings that the "Check your data" answers have already dealt with, hidden once the checks are done. */
export const SETTLED_BY_CHECKS = [/repeated rows? will be imported once/i, /empty order number/i, /no reason or notes/i, /could not be read/i, /No courier column/i, /No price column/i, /No date column/i, /No refund column/i];
export const settledByChecks = (message: string, mapping: Record<string, string>) =>
  SETTLED_BY_CHECKS.some((r) => r.test(message)) && (!/courier/i.test(message) || !!mapping.rider_ref) && (!/price/i.test(message) || !!mapping.price) && (!/No date/i.test(message) || !!mapping.date) && (!/No refund/i.test(message) || !!mapping.refund_amount);
