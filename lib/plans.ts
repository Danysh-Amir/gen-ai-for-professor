// Mirrors the plan_limits table; the database is what actually enforces these.
export const CONTACT_EMAIL = "admin.return.signal@gmail.com";

export type Plan = {
  id: "trial" | "starter" | "growth" | "enterprise";
  name: string;
  price: number | null; // null: agreed on a call
  records: number | null;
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
    id: "enterprise", name: "Enterprise", price: null, records: null, selfServe: false,
    summary: "For large catalogues, several stores or custom data.",
    includes: ["Volume to fit your store", "Connections to your store, CRM and couriers", "Cash-on-delivery refusal risk (on the roadmap)", "Rules tuned to your categories", "A named contact"],
  },
];

export const planById = (id: string) => PLANS.find((p) => p.id === id);
export const enterpriseMail = `mailto:${CONTACT_EMAIL}?subject=${encodeURIComponent("ReturnSignal Enterprise")}&body=${encodeURIComponent("Hi, we would like to talk about ReturnSignal Enterprise.\n\nStore name:\nOrders per month:\nStore platform and CRM:\nBest time for a call:")}`;
