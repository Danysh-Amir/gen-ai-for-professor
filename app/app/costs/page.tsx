import { addFixedCost, clearDemoStore, deleteFixedCost, loadDemoStore, saveCosts } from "@/app/app/store-actions";
import { SubTabs } from "@/components/nav";
import { TABS as SECTION_TABS } from "@/components/tabs";
import { Field } from "@/components/store";
import { Flash, PageHeader, Panel, Table } from "@/components/ui";
import { money, monthLabel } from "@/lib/format";
import { requireUser } from "@/lib/session";

export default async function Costs({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const { supabase, profile } = await requireUser();
  const [{ data: c }, { data: fixed }, { count: demo }] = await Promise.all([
    supabase.from("cost_settings").select("*").eq("user_id", profile.id).maybeSingle(),
    supabase.from("fixed_costs").select("id, month, label, amount").eq("user_id", profile.id).order("month", { ascending: false }).limit(36),
    supabase.from("orders").select("order_id", { count: "exact", head: true }).eq("user_id", profile.id).eq("source", "demo"),
  ]);
  const thisMonth = new Date().toISOString().slice(0, 7);

  return (
    <>
      <PageHeader title="Costs" description="The assumptions behind every profit figure. Product costs live on each product; these cover delivery, fees, returns and overheads." />
      <SubTabs tabs={SECTION_TABS.settings} />
      <Flash params={await searchParams} />
      <form action={saveCosts} key={JSON.stringify(c ?? {})}>
        <Panel title="Per order">
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <Field label="Marketplace or platform fee (%)" hint="Amazon, eBay, Shopify Payments, Daraz, card fees"><input name="platform_fee_pct" type="number" step="0.01" min={0} max={100} defaultValue={c?.platform_fee_pct ?? 0} className="field" /></Field>
            <Field label="Courier COD fee (%)" hint="Charged on cash the courier collects"><input name="cod_fee_pct" type="number" step="0.01" min={0} max={100} defaultValue={c?.cod_fee_pct ?? 0} className="field" /></Field>
            <Field label="Delivery cost per parcel" hint="Used when an order does not say"><input name="default_shipping_cost" type="number" step="0.01" min={0} defaultValue={c?.default_shipping_cost ?? 0} className="field" /></Field>
          </div>
        </Panel>
        <Panel title="Per return or refusal">
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <Field label="Return delivery cost" hint="Paid again when a parcel comes back"><input name="reverse_shipping_cost" type="number" step="0.01" min={0} defaultValue={c?.reverse_shipping_cost ?? 0} className="field" /></Field>
            <Field label="Handling per return" hint="Inspection, repacking, staff time"><input name="return_handling_cost" type="number" step="0.01" min={0} defaultValue={c?.return_handling_cost ?? 0} className="field" /></Field>
            <Field label="Damaged or defective stock written off (%)" hint="Share of unit cost lost"><input name="writeoff_pct" type="number" step="1" min={0} max={100} defaultValue={c?.writeoff_pct ?? 100} className="field" /></Field>
          </div>
          <button className="btn mt-5">Save assumptions</button>
        </Panel>
      </form>

      <Panel title="Monthly fixed costs" flush>
        <form action={addFixedCost} className="grid gap-3 border-b border-line p-5 sm:grid-cols-4 sm:items-end">
          <Field label="Month"><input name="month" type="month" defaultValue={thisMonth} required className="field" /></Field>
          <Field label="What"><input name="label" required maxLength={80} placeholder="Rent, salaries, ads" className="field" /></Field>
          <Field label="Amount"><input name="amount" type="number" step="0.01" min={0} required className="field" /></Field>
          <button className="btn">Add</button>
        </form>
        {fixed?.length ? (
          <Table head={["Month", "What", "Amount", ""]} align={["left", "left", "right", "right"]}>
            {fixed.map((f) => (
              <tr key={f.id}>
                <td className="td text-sm">{monthLabel(f.month)}</td><td className="td text-sm">{f.label}</td><td className="td tnum text-right">{money(f.amount)}</td>
                <td className="td text-right"><form action={deleteFixedCost}><input type="hidden" name="id" value={f.id} /><button className="text-xs text-muted hover:text-danger">Remove</button></form></td>
              </tr>
            ))}
          </Table>
        ) : <p className="p-5 text-sm text-muted">No fixed costs yet. They are taken off gross profit to show what the business really keeps.</p>}
      </Panel>

      <Panel title="Demo store">
        <p className="mb-3 text-sm text-muted">{demo ? `${demo.toLocaleString("en-US")} demo orders are loaded alongside your own data. Removing them leaves your uploads, products and sales untouched.` : "Fill the account with 15 months of sample sales, products, stock and costs to see every page working. Everything it adds is marked as demo."}</p>
        <form action={demo ? clearDemoStore : loadDemoStore}><button className="btn-quiet">{demo ? "Remove demo store" : "Load demo store"}</button></form>
      </Panel>
    </>
  );
}
