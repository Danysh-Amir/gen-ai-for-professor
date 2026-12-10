import { SaleForm } from "@/components/sale-form";
import { Empty, Flash, PageHeader } from "@/components/ui";
import { requireUser } from "@/lib/session";

export default async function NewSale({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const params = await searchParams;
  const { supabase, profile } = await requireUser();
  const [{ data: products }, { data: couriers }] = await Promise.all([
    supabase.from("products").select("sku, name, price").eq("user_id", profile.id).order("name"),
    supabase.from("orders").select("rider_ref").eq("user_id", profile.id).not("rider_ref", "is", null).limit(1000),
  ]);
  const courierList = [...new Set((couriers ?? []).map((c) => c.rider_ref as string))].sort();

  return (
    <>
      <PageHeader eyebrow="Orders" title="Record a sale" description="For orders taken on WhatsApp, Instagram, by phone or in person. Leave the price blank to use the product's list price." />
      <Flash params={params} />
      {!products?.length ? (
        <Empty title="Add a product first" body="Sales are recorded against products in your catalogue, so costs and stock stay accurate." href="/app/products/new" cta="Add a product" />
      ) : (
        <SaleForm products={products} couriers={courierList} presetSku={params.sku} />
      )}
    </>
  );
}
