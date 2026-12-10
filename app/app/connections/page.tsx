import Link from "next/link";
import { SubTabs } from "@/components/nav";
import { TABS as SECTION_TABS } from "@/components/tabs";
import { Badge, PageHeader, Panel } from "@/components/ui";
import { CONTACT_EMAIL } from "@/lib/plans";
import { requireUser } from "@/lib/session";

const GROUPS = [
  {
    title: "Store platforms",
    body: "Orders, prices and refunds every day, without exporting files.",
    items: ["Shopify", "WooCommerce", "Amazon Seller Central", "eBay", "Etsy", "Daraz Seller Center", "Magento"],
  },
  {
    title: "CRM and sales",
    body: "Completed and lost sales, so return rates and repeat buyers are measured against everything you sold.",
    items: ["Salesforce", "HubSpot", "Zoho CRM", "Pipedrive"],
  },
  {
    title: "Couriers",
    body: "Delivery status and refusals, for courier scorecards and cash-on-delivery checks.",
    items: ["TCS", "Leopards", "PostEx", "M&P"],
  },
  {
    title: "Support desk",
    body: "The customer's own words about why something came back.",
    items: ["Zendesk", "Freshdesk", "Gorgias", "WhatsApp Business"],
  },
];

const request = (name: string, company: string | null) =>
  `mailto:${CONTACT_EMAIL}?subject=${encodeURIComponent(`Connection request: ${name}`)}&body=${encodeURIComponent(`Hi, we would like ReturnSignal to connect to ${name}.\n\nStore: ${company ?? ""}\nOrders per month:\n`)}`;

export default async function Connections() {
  const { profile } = await requireUser();
  const eligible = profile.plan === "growth" || profile.plan === "enterprise";
  return (
    <>
      <PageHeader title="Connections" description="Every plan works with CSV and Excel files today. Live connections are set up on request for Growth and Pro." />
      <SubTabs tabs={SECTION_TABS.uploads} />

      <Panel title="Files">
        <div className="flex flex-wrap items-center justify-between gap-3 text-sm">
          <p className="max-w-xl text-muted">Upload a returns export, and optionally an orders export with a price column. Orders give you return rates and vendor price-band rules.</p>
          <Link href="/app/uploads" className="btn">Upload a file</Link>
        </div>
      </Panel>

      {!eligible && (
        <p className="mb-5 rounded-xl border border-line bg-surface px-4 py-3 text-sm text-muted">
          You are on {profile.plan === "trial" ? "Trial" : "Starter"}. Connections are part of Growth and Pro. <Link href="/app/settings" className="link">See plans</Link>
        </p>
      )}

      <div className="grid gap-5 lg:grid-cols-2">
        {GROUPS.map((g) => (
          <section key={g.title} className="panel p-5">
            <h2 className="text-sm font-semibold">{g.title}</h2>
            <p className="mt-1 text-sm text-muted">{g.body}</p>
            <ul className="mt-4 divide-y divide-line/70">
              {g.items.map((name) => (
                <li key={name} className="flex items-center justify-between gap-3 py-2.5 text-sm">
                  <span className="flex items-center gap-3">
                    <span aria-hidden className="grid h-7 w-7 place-items-center rounded-md bg-raised text-[10px] font-bold text-muted ring-1 ring-line-strong">{name.slice(0, 2).toUpperCase()}</span>
                    {name}
                  </span>
                  {eligible ? <a href={request(name, profile.company)} className="link text-sm">Request</a> : <Badge>Growth and Pro</Badge>}
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>

      <Panel title="On the roadmap">
        <ul className="grid gap-2 text-sm sm:grid-cols-2">
          <li><span className="font-medium">Cash-on-delivery refusal risk.</span> <span className="text-muted">A risk score before you ship, from past refusals by area, customer and courier. Needs payment method and delivery outcome per order.</span></li>
          <li><span className="font-medium">Suggested rule limits.</span> <span className="text-muted">Ranges proposed from your own categories and price points, which you can accept or change.</span></li>
        </ul>
      </Panel>
    </>
  );
}
