import Link from "next/link";
import { SubTabs } from "@/components/nav";
import { TABS as SECTION_TABS } from "@/components/tabs";
import { undoChange } from "@/app/app/store-actions";
import { Badge, Empty, Flash, PageHeader, Panel, Table } from "@/components/ui";
import { dateTime, num } from "@/lib/format";
import { requireUser } from "@/lib/session";

const PAGE = 50;

const KIND: Record<string, string> = {
  sale_added: "Sale", sale_edited: "Sale", sale_deleted: "Sale", outcome_changed: "Delivery status",
  cod_paid: "Cash on delivery", stock_moved: "Stock", stock_move_removed: "Stock",
  product_changed: "Product", product_removed: "Product", cost_backdated: "Product", fixed_cost_removed: "Costs",
  review_accepted: "Review queue",
};

export default async function Activity({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const params = await searchParams;
  const page = Math.max(1, Number(params.page) || 1);
  const { supabase, profile } = await requireUser();
  const { data: rows, count } = await supabase.from("activity_log").select("id, at, action, summary, undone_at", { count: "exact" })
    .eq("user_id", profile.id).order("at", { ascending: false }).range((page - 1) * PAGE, page * PAGE - 1);

  return (
    <>
      <PageHeader title="Activity" description="Every change to sales, stock, courier payments, products and fixed costs. Undo puts things back exactly as they were." />
      <SubTabs tabs={SECTION_TABS.settings} />
      <Flash params={params} />
      {!rows?.length ? (
        <Empty title="No changes yet" body="When you record, edit or delete a sale, move stock or mark a courier as paid, it shows here with an Undo button." href="/app/sales" cta="Open sales" />
      ) : (
        <>
          <Panel flush>
            <Table head={["When", "Area", "Change", ""]}>
              {rows.map((r) => (
                <tr key={r.id} className={r.undone_at ? "opacity-60" : ""}>
                  <td className="td whitespace-nowrap text-sm tnum text-muted">{dateTime(r.at)}</td>
                  <td className="td text-sm">{KIND[r.action] ?? "Other"}</td>
                  <td className="td text-sm">{r.summary}</td>
                  <td className="td text-right">
                    {r.undone_at ? <Badge tone="neutral">Undone</Badge> : (
                      <form action={undoChange}><input type="hidden" name="id" value={r.id} /><button className="btn-quiet px-2 py-1 text-xs">Undo</button></form>
                    )}
                  </td>
                </tr>
              ))}
            </Table>
          </Panel>
          {(count ?? 0) > PAGE && (
            <div className="flex items-center justify-between text-sm text-muted">
              <span>{(page - 1) * PAGE + 1}–{Math.min(page * PAGE, count ?? 0)} of {num(count)}</span>
              <div className="flex gap-2">
                {page > 1 && <Link href={`/app/activity?page=${page - 1}`} className="btn-quiet">Newer</Link>}
                {page * PAGE < (count ?? 0) && <Link href={`/app/activity?page=${page + 1}`} className="btn-quiet">Older</Link>}
              </div>
            </div>
          )}
        </>
      )}
    </>
  );
}
