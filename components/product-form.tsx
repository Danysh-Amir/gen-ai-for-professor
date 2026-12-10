import { saveProduct } from "@/app/app/store-actions";
import { Field } from "@/components/store";

type Product = { sku: string; name: string; category: string | null; vendor_ref: string | null; unit_cost: number; price: number; packaging_cost: number; lead_time_days: number; safety_days: number };

export function ProductForm({ product, vendors }: { product?: Product; vendors: string[] }) {
  return (
    <form action={saveProduct} className="space-y-4" key={product ? JSON.stringify(product) : "new"}>
      <input type="hidden" name="mode" value={product ? "edit" : "create"} />
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <Field label="SKU">
          {product ? <><input value={product.sku} disabled className="field font-mono opacity-70" /><input type="hidden" name="sku" value={product.sku} /></>
            : <input name="sku" required maxLength={80} className="field font-mono" placeholder="TEE-BLK-M" />}
        </Field>
        <Field label="Name"><input name="name" required maxLength={120} defaultValue={product?.name} className="field" /></Field>
        <Field label="Category"><input name="category" maxLength={60} defaultValue={product?.category ?? ""} className="field" list="categories" />
          <datalist id="categories">{["Fashion", "Footwear", "Beauty", "Home", "Electronics", "Accessories"].map((c) => <option key={c} value={c} />)}</datalist></Field>
        <Field label="Vendor"><input name="vendor_ref" maxLength={80} defaultValue={product?.vendor_ref ?? ""} className="field" list="vendors" />
          <datalist id="vendors">{vendors.map((v) => <option key={v} value={v} />)}</datalist></Field>
        <Field label="Selling price"><input name="price" type="number" step="0.01" min={0} required defaultValue={product?.price} className="field" /></Field>
        <Field label="Unit cost" hint="What you pay the vendor per unit"><input name="unit_cost" type="number" step="0.01" min={0} required defaultValue={product?.unit_cost} className="field" /></Field>
        <Field label="Packaging per order"><input name="packaging_cost" type="number" step="0.01" min={0} defaultValue={product?.packaging_cost ?? 0} className="field" /></Field>
        <Field label="Vendor lead time (days)" hint="From order to stock on your shelf"><input name="lead_time_days" type="number" min={0} max={365} defaultValue={product?.lead_time_days ?? 14} className="field" /></Field>
        <Field label="Safety stock (days)" hint="Extra cover for slow deliveries"><input name="safety_days" type="number" min={0} max={365} defaultValue={product?.safety_days ?? 7} className="field" /></Field>
        {!product && <Field label="Units in stock now" hint="Recorded as opening stock"><input name="opening_stock" type="number" min={0} defaultValue={0} className="field" /></Field>}
      </div>
      {product && (
        <label className="flex items-start gap-2 text-sm">
          <input type="checkbox" name="backdate" value="1" className="mt-1" />
          <span>Also use this unit cost for past sales<span className="block text-xs text-muted">Leave unticked to keep past profit as it was: each sale keeps the cost it was sold at.</span></span>
        </label>
      )}
      <button className="btn">{product ? "Save changes" : "Add product"}</button>
    </form>
  );
}
