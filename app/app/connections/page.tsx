import Link from "next/link";
import { SubTabs } from "@/components/nav";
import { TABS as SECTION_TABS } from "@/components/tabs";
import { ConnectButton } from "@/components/connect-button";
import { LiveConnection, type ConnectionState } from "@/components/live-connection";
import { Badge, Flash, PageHeader, Panel } from "@/components/ui";
import { PROVIDERS, type ProviderId } from "@/lib/integrations/catalogue";
import { shopifyConfigured } from "@/lib/integrations/shopify";
import { requireUser } from "@/lib/session";
import { connectCourier, disconnect, startStoreSignIn, syncNow } from "./actions";

// Names on this page that link for real; the rest open the preview dialog.
const LIVE: Record<string, ProviderId> = { Shopify: "shopify", WooCommerce: "woocommerce", Leopards: "leopards", PostEx: "postex", "WhatsApp Business": "whatsapp" };
const RETURN_MESSAGES: Record<string, { text: string; error?: boolean }> = {
  "connected=shopify": { text: "Shopify is connected. Press Sync now to bring in the last 60 days of orders and refunds." },
  "connected=woocommerce": { text: "WooCommerce approved access. If the store doesn't show as connected below, refresh the page in a few seconds." },
  "failed=shopify": { text: "The Shopify sign-in did not complete, so nothing was saved. Try again from the same browser.", error: true },
};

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
    items: ["TCS", "Leopards", "PostEx", "M&P", "Trax", "Call Courier", "BlueEx", "Daewoo FastEx", "Pakistan Post"],
  },
  {
    title: "Support desk and messaging",
    body: "Talk to buyers where they are: confirm cash-on-delivery orders on WhatsApp before you ship.",
    items: ["Zendesk", "Freshdesk", "Gorgias", "WhatsApp Business"],
  },
];

export default async function Connections({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const { supabase } = await requireUser();
  const params = await searchParams;
  const { data: rows } = await supabase.from("connections").select("provider, status, label, last_sync_at, last_sync_status, last_error, synced_records");
  const state = new Map((rows ?? []).map((r) => [r.provider as ProviderId, r as NonNullable<ConnectionState>]));
  const back = Object.entries(params).map(([k, v]) => RETURN_MESSAGES[`${k}=${v}`]).find(Boolean);
  const actions = { start: startStoreSignIn, courier: connectCourier, sync: syncNow, disconnect };
  return (
    <>
      <PageHeader title="Connections" description="Connect Shopify, WooCommerce, Leopards, PostEx or WhatsApp to work without exporting files. CSV and Excel uploads work on every plan; the other connections are in preview." />
      {back && <p role="status" className={`rounded-lg px-4 py-3 text-sm ${back.error ? "bg-danger-soft text-danger" : "bg-ok-soft text-ok"}`}>{back.text}</p>}
      <Flash params={params} />
      <SubTabs tabs={SECTION_TABS.uploads} />

      <Panel title="Files" action={<Badge tone="ok">Live</Badge>}>
        <div className="flex flex-wrap items-center justify-between gap-3 text-sm">
          <p className="max-w-xl text-muted">Upload a returns export, and optionally an orders export with a price column. Orders give you return rates and vendor price-band rules.</p>
          <Link href="/app/uploads" className="btn">Upload a file</Link>
        </div>
      </Panel>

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
                    {LIVE[name] && <Badge tone="ok">Live</Badge>}
                  </span>
                  {LIVE[name]
                    ? <LiveConnection provider={PROVIDERS[LIVE[name]]} state={state.get(LIVE[name]) ?? null} actions={actions}
                        available={LIVE[name] !== "shopify" || shopifyConfigured()} />
                    : <ConnectButton name={name} />}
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
