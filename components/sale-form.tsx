import Link from "next/link";
import { addSale, updateSale } from "@/app/app/store-actions";
import { CITIES, Field } from "@/components/store";
import { Panel } from "@/components/ui";
import { money } from "@/lib/format";

export type SaleValues = {
  order_id: string; sku: string; quantity: number; price: number | null; discount: number | null; delivery_charge: number | null;
  shipping_cost: number | null; payment_method: string | null; city: string | null; outcome: string; order_date: string | null;
  rider_ref: string | null; customer_ref: string | null;
};

/** One form for recording a sale and for correcting one later. */
export function SaleForm({ products, couriers, sale, presetSku }: {
  products: { sku: string; name: string; price: number }[];
  couriers: string[];
  sale?: SaleValues;
  presetSku?: string;
}) {
  const editing = Boolean(sale);
  const today = new Date().toISOString().slice(0, 10);
  const product = sale ? products.find((p) => p.sku === sale.sku) : undefined;
  return (
    <form action={editing ? updateSale : addSale} key={sale ? JSON.stringify(sale) : "new"}>
      <Panel title="Order">
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <Field label="Product">
            {sale ? (
              <><input value={product ? `${product.name} (${sale.sku})` : sale.sku} disabled className="field opacity-70" /><input type="hidden" name="sku" value={sale.sku} /></>
            ) : (
              <select name="sku" className="field" required defaultValue={presetSku ?? ""}>
                <option value="" disabled>Choose a product</option>
                {products.map((p) => <option key={p.sku} value={p.sku}>{p.name} · {money(p.price)}</option>)}
              </select>
            )}
          </Field>
          <Field label="Quantity"><input name="quantity" type="number" min={1} max={10000} defaultValue={sale?.quantity ?? 1} className="field" required /></Field>
          <Field label="Order date"><input name="order_date" type="date" max={today} defaultValue={sale?.order_date ?? today} className="field" required /></Field>
          <Field label="Price per unit" hint={editing ? undefined : "Blank uses the list price"}>
            <input name="price" type="number" step="0.01" min={0} defaultValue={sale?.price ?? undefined} required={editing} className="field" />
          </Field>
          <Field label="Discount on the order"><input name="discount" type="number" step="0.01" min={0} defaultValue={sale?.discount ?? 0} className="field" /></Field>
          <Field label="Order ID" hint={editing ? "Order IDs cannot be changed" : "Blank creates one"}>
            {sale ? <><input value={sale.order_id} disabled className="field font-mono opacity-70" /><input type="hidden" name="order_id" value={sale.order_id} /></>
              : <input name="order_id" maxLength={80} className="field font-mono" />}
          </Field>
        </div>
      </Panel>
      <Panel title="Delivery and payment">
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <Field label="Payment">
            <select name="payment_method" className="field" defaultValue={sale?.payment_method ?? "cod"}><option value="cod">Cash on delivery</option><option value="prepaid">Prepaid</option></select>
          </Field>
          <Field label="City">
            <input name="city" list="cities" className="field" maxLength={80} defaultValue={sale?.city ?? ""} />
            <datalist id="cities">{CITIES.map((c) => <option key={c} value={c} />)}</datalist>
          </Field>
          <Field label="Courier">
            <input name="rider_ref" list="couriers" className="field" maxLength={80} defaultValue={sale?.rider_ref ?? ""} />
            <datalist id="couriers">{couriers.map((c) => <option key={c} value={c} />)}</datalist>
          </Field>
          <Field label="Customer" hint="Phone or name, for refusal history"><input name="customer_ref" className="field" maxLength={80} defaultValue={sale?.customer_ref ?? ""} /></Field>
          <Field label="Delivery charged to customer"><input name="delivery_charge" type="number" step="0.01" min={0} defaultValue={sale?.delivery_charge ?? 0} className="field" /></Field>
          <Field label="What the courier charges you" hint="Blank uses your default"><input name="shipping_cost" type="number" step="0.01" min={0} defaultValue={sale?.shipping_cost ?? undefined} className="field" /></Field>
          <Field label="Status">
            <select name="outcome" className="field" defaultValue={sale?.outcome ?? "pending"}><option value="pending">On the way</option><option value="delivered">Delivered</option><option value="refused">Refused</option><option value="returned">Returned</option></select>
          </Field>
        </div>
      </Panel>
      <div className="flex flex-wrap gap-2">
        <button className="btn">{editing ? "Save changes" : "Save sale"}</button>
        {!editing && <button name="again" value="1" className="btn-quiet">Save and add another</button>}
        <Link href="/app/sales" className="btn-quiet">Cancel</Link>
      </div>
    </form>
  );
}
