// Mirrors the plan_limits table; the database is what actually enforces these.
export const CONTACT_EMAIL = "admin.return.signal@gmail.com";
/** The 30-minute Google Meet event on the ReturnSignal Calendly account. */
export const CALENDLY_URL = "https://calendly.com/return-signal/30min";

export type Plan = {
  id: "trial" | "starter" | "growth" | "enterprise";
  name: string;
  price: number;
  records: number | null; // null: no practical limit
  byRequest?: boolean; // custom quote: book a meeting first, then the plan is activated through checkout
  summary: string;
  includes: string[];
  selfServe: boolean;
};

export const PLANS: Plan[] = [
  {
    id: "trial", name: "Trial", price: 0, records: 5000, selfServe: true,
    summary: "Try it on your own returns before you pay anything.",
    includes: ["5,000 return records a month", "Files of up to 30,000 rows and 4 MB", "CSV and Excel upload", "Cause classification with a review queue", "Scorecards, findings and draft follow-ups", "The labelled sample file is free"],
  },
  {
    id: "starter", name: "Starter", price: 29, records: 20000, selfServe: true,
    summary: "For shops that handle returns every week.",
    includes: ["20,000 return records a month", "Everything in Trial", "Adjustable flag rules", "Owners and due dates on findings", "Weekly summary"],
  },
  {
    id: "growth", name: "Growth", price: 49, records: 50000, selfServe: true,
    summary: "For growing stores with several vendors and couriers.",
    includes: ["50,000 return records a month", "Everything in Starter", "Price-band rules per vendor", "Early access to store and CRM connections as they launch", "Before-and-after tracking on every fix"],
  },
  {
    id: "enterprise", name: "Pro", price: 99, records: 1000000, selfServe: true, byRequest: true,
    summary: "For large catalogues, several stores or custom data. Priced after a call about your needs.",
    includes: ["1,000,000 return records a month", "Everything in Growth", "Custom data imports set up for you, and live connections as they launch", "Rules tuned to your categories", "A named contact"],
  },
];

export const planById = (id: string) => PLANS.find((p) => p.id === id);
/** What a plan costs, as shown to customers. Pro has no list price: it is quoted after a meeting. */
export const priceLabel = (p: Plan) => (p.byRequest ? "Custom quote" : `$${p.price}`);
/** The price stored for Pro is only a placeholder used in the owner dashboard until real quotes are recorded. */
export const checkoutHref = (id: Plan["id"]) => `/app/checkout?plan=${id}`;

// Features that the pricing page lists for a higher plan. The record limit is enforced in the database;
// these are checked by the pages and server actions (and, for price-band rules and scheduled summaries, by the database).
const RANK: Record<string, number> = { trial: 0, starter: 1, growth: 2, enterprise: 3 };
export const FEATURE_PLAN = {
  rules: "starter", owners: "starter", weekly: "starter", priceBands: "growth", beforeAfter: "growth",
} as const satisfies Record<string, Plan["id"]>;
export type Feature = keyof typeof FEATURE_PLAN;
/** Whether an account's plan includes a feature. The owner account sees everything. */
export const allows = (profile: { plan: string; role?: string }, feature: Feature) =>
  profile.role === "owner" || (RANK[profile.plan] ?? 0) >= RANK[FEATURE_PLAN[feature]];
/** "Starter" or "Growth": the lowest plan that includes a feature, for upgrade notes. */
export const featurePlanName = (feature: Feature) => planById(FEATURE_PLAN[feature])?.name ?? "a paid plan";
