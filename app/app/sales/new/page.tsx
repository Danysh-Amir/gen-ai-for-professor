import Link from "next/link";
import { addSale } from "@/app/app/store-actions";
import { CITIES, Field } from "@/components/store";
import { Empty, Flash, PageHeader, Panel } from "@/components/ui";
import { money } from "@/lib/format";
import { requireUser } from "@/lib/session";

export default async function NewSale({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const params = await searchParams;
  const { supabase, profile } = await requireUser();
  const [{ data: products }, { data: couriers }] = await Promise.all([
    supabase.from("products").select("sku, name, price").eq("user_id", profile.id).order("name"),
    supabase.from("orders").select("rider_ref").eq("user_id", profile.id).not("rider_ref", "is", null).limit(1000),
  ]);
  const courierList = [...new Set((couriers ?? []).map((c) => c.rider_ref as string))].sort();
  const today = new Date().toISOString().slice(0, 10);

  return (
    <>
      <PageHeader eyebrow="Sell" title="Record a sale" description="For orders taken on WhatsApp, Instagram, by phone or in person. Leave the price blank to use the product's list price." />
      <Flash params={params} />
      {!products?.length ? (
        <Empty title="Add a product first" body="Sales are recorded against products in your catalogue, so costs and stock stay accurate." href="/app/products/new" cta="Add a product" />
      ) : (
        <form action={addSale}>
          <Panel title="Order">
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              <Field label="Product">
                <select name="sku" className="field" required defaultValue={params.sku ?? ""}>
                  <option value="" disabled>Choose a product</option>
                  {products.map((p) => <option key={p.sku} value={p.sku}>{p.name} · {money(p.price)}</option>)}
                </select>
              </Field>
              <Field label="Quantity"><input name="quantity" type="number" min={1} max={999} defaultValue={1} className="field" required /></Field>
              <Field label="Order date"><input name="order_date" type="date" defaultValue={today} className="field" required /></Field>
              <Field label="Price per unit" hint="Blank uses the list price"><input name="price" type="number" step="0.01" min={0} className="field" /></Field>
              <Field label="Discount on the order"><input name="discount" type="number" step="0.01" min={0} defaultValue={0} className="field" /></Field>
              <Field label="Order ID" hint="Blank creates one"><input name="order_id" maxLength={80} className="field font-mono" /></Field>
            </div>
          </Panel>
          <Panel title="Delivery and payment">
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              <Field label="Payment">
                <select name="payment_method" className="field" defaultValue="cod"><option value="cod">Cash on delivery</option><option value="prepaid">Prepaid</option></select>
              </Field>
              <Field label="City">
                <input name="city" list="cities" className="field" maxLength={80} />
                <datalist id="cities">{CITIES.map((c) => <option key={c} value={c} />)}</datalist>
              </Field>
              <Field label="Courier">
                <input name="rider_ref" list="couriers" className="field" maxLength={80} />
                <datalist id="couriers">{courierList.map((c) => <option key={c} value={c} />)}</datalist>
              </Field>
              <Field label="Customer" hint="Phone or name, for refusal history"><input name="customer_ref" className="field" maxLength={80} /></Field>
              <Field label="Delivery charged to customer"><input name="delivery_charge" type="number" step="0.01" min={0} defaultValue={0} className="field" /></Field>
              <Field label="What the courier charges you" hint="Blank uses your default"><input name="shipping_cost" type="number" step="0.01" min={0} className="field" /></Field>
              <Field label="Status">
                <select name="outcome" className="field" defaultValue="pending"><option value="pending">On the way</option><option value="delivered">Delivered</option><option value="refused">Refused</option><option value="returned">Returned</option></select>
              </Field>
            </div>
          </Panel>
          <div className="flex flex-wrap gap-2">
            <button className="btn">Save sale</button>
            <button name="again" value="1" className="btn-quiet">Save and add another</button>
            <Link href="/app/sales" className="btn-quiet">Cancel</Link>
          </div>
        </form>
      )}
    </>
  );
}
