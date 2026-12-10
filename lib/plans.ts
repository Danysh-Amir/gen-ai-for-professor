// Mirrors the plan_limits table; the database is what actually enforces these.
export const CONTACT_EMAIL = "admin.return.signal@gmail.com";
/** The 30-minute Google Meet event on the ReturnSignal Calendly account. */
export const CALENDLY_URL = "https://calendly.com/return-signal/30min";

export type Plan = {
  id: "trial" | "starter" | "growth" | "enterprise";
  name: string;
  price: number;
  records: number | null; // null: no practical limit
  byRequest?: boolean; // custom quote: book a meeting first, then the plan is activated through the test checkout
  summary: string;
  includes: string[];
  selfServe: boolean;
};

export const PLANS: Plan[] = [
  {
    id: "trial", name: "Trial", price: 0, records: 100, selfServe: true,
    summary: "Try it on your own returns before you pay anything.",
    includes: ["100 return records a month", "CSV and Excel upload", "Cause classification with a review queue", "Scorecards, findings and draft follow-ups", "The labelled sample file is free"],
  },
  {
    id: "starter", name: "Starter", price: 29, records: 2000, selfServe: true,
    summary: "For shops that handle returns every week.",
    includes: ["2,000 return records a month", "Everything in Trial", "Adjustable flag rules", "Owners and due dates on findings", "Weekly summary"],
  },
  {
    id: "growth", name: "Growth", price: 49, records: 5000, selfServe: true,
    summary: "For growing stores with several vendors and couriers.",
    includes: ["5,000 return records a month", "Everything in Starter", "Price-band rules per vendor", "Store and CRM connections on request", "Before-and-after tracking on every fix"],
  },
  {
    id: "enterprise", name: "Pro", price: 99, records: null, selfServe: true, byRequest: true,
    summary: "For large catalogues, several stores or custom data. Priced after a call about your needs.",
    includes: ["No practical record limit", "Everything in Growth", "Connections to your store, CRM and couriers set up for you", "Rules tuned to your categories", "A named contact"],
  },
];

export const planById = (id: string) => PLANS.find((p) => p.id === id);
/** What a plan costs, as shown to customers. Pro has no list price: it is quoted after a meeting. */
export const priceLabel = (p: Plan) => (p.byRequest ? "Custom quote" : `$${p.price}`);
/** The price stored for Pro is only a placeholder used in the owner dashboard until real quotes are recorded. */
export const checkoutHref = (id: Plan["id"]) => `/app/checkout?plan=${id}`;
