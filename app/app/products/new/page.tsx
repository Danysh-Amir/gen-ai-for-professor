import { ProductForm } from "@/components/product-form";
import { Flash, PageHeader, Panel } from "@/components/ui";
import { requireUser } from "@/lib/session";

export default async function NewProduct({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const { supabase, profile } = await requireUser();
  const { data } = await supabase.from("products").select("vendor_ref").eq("user_id", profile.id).not("vendor_ref", "is", null);
  const vendors = [...new Set((data ?? []).map((v) => v.vendor_ref as string))].sort();
  return (
    <>
      <PageHeader eyebrow="Products" title="Add a product" description="Price and unit cost are enough to start. Lead time drives restock suggestions." />
      <Flash params={await searchParams} />
      <Panel><ProductForm vendors={vendors} /></Panel>
    </>
  );
}
