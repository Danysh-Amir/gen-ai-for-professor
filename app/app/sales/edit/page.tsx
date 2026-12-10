import { deleteSale } from "@/app/app/store-actions";
import { SaleForm, type SaleValues } from "@/components/sale-form";
import { Empty, Flash, PageHeader, Panel } from "@/components/ui";
import { requireUser } from "@/lib/session";

export default async function EditSale({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const params = await searchParams;
  const { supabase, profile } = await requireUser();
  const orderId = (params.order ?? "").slice(0, 80);
  const sku = (params.sku ?? "").slice(0, 80);
  const [{ data: sale }, { data: products }, { data: couriers }] = await Promise.all([
    supabase.from("orders").select("order_id, sku, quantity, price, discount, delivery_charge, shipping_cost, payment_method, city, outcome, order_date, rider_ref, customer_ref")
      .eq("user_id", profile.id).eq("order_id", orderId).eq("sku", sku).maybeSingle(),
    supabase.from("products").select("sku, name, price").eq("user_id", profile.id).order("name"),
    supabase.from("orders").select("rider_ref").eq("user_id", profile.id).not("rider_ref", "is", null).limit(1000),
  ]);
  const courierList = [...new Set((couriers ?? []).map((c) => c.rider_ref as string))].sort();

  if (!sale) {
    return (
      <>
        <PageHeader eyebrow="Orders" title="Edit a sale" />
        <Empty title="Sale not found" body="It may have been deleted. Deleted sales can be restored from Activity." href="/app/activity" cta="Open activity" />
      </>
    );
  }
  return (
    <>
      <PageHeader eyebrow="Orders" title={`Edit sale ${sale.order_id}`} description="Changes update profit, stock and cash on delivery straight away. Every change is kept in Activity and can be undone." />
      <Flash params={params} />
      <SaleForm products={products ?? []} couriers={courierList} sale={sale as SaleValues} />
      <Panel title="Delete this sale">
        <form action={deleteSale} className="flex flex-wrap items-center justify-between gap-3">
          <input type="hidden" name="order_id" value={sale.order_id} />
          <input type="hidden" name="sku" value={sale.sku} />
          <p className="text-sm text-muted">Removes it from profit, stock and cash on delivery. You can restore it from Activity.</p>
          <button className="btn-quiet text-danger">Delete sale</button>
        </form>
      </Panel>
    </>
  );
}
