import Link from "next/link";
import { setOutcome } from "@/app/app/store-actions";
import { Outcome, OUTCOMES } from "@/components/store";
import { Empty, Flash, PageHeader, Panel, SplitBar, Stats, Table, Tabs } from "@/components/ui";
import { day, money, num } from "@/lib/format";
import { requireUser } from "@/lib/session";

const PAGE = 50;

export default async function Sales({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const params = await searchParams;
  const status = params.status && OUTCOMES[params.status] ? params.status : null;
  const q = (params.q ?? "").trim().slice(0, 60);
  const isDate = (v?: string) => Boolean(v && /^\d{4}-\d{2}-\d{2}$/.test(v));
  const from = isDate(params.from) ? params.from! : null;
  const to = isDate(params.to) ? params.to! : null;
  const page = Math.max(1, Number(params.page) || 1);
  const { supabase, profile } = await requireUser();

  let query = supabase.from("orders").select("order_id, sku, quantity, price, discount, payment_method, city, outcome, order_date, rider_ref, customer_ref, source", { count: "exact" }).eq("user_id", profile.id)
    .order("order_date", { ascending: false, nullsFirst: false }).order("order_id", { ascending: false })
    .range((page - 1) * PAGE, page * PAGE - 1);
  if (status) query = query.eq("outcome", status);
  const term = q.replace(/[%,()*\\]/g, "");
  if (term) query = query.or(`order_id.ilike.%${term}%,sku.ilike.%${term}%,city.ilike.%${term}%,customer_ref.ilike.%${term}%,rider_ref.ilike.%${term}%`);
  if (from) query = query.gte("order_date", from);
  if (to) query = query.lte("order_date", to);
  const [{ data: rows, count }, counts] = await Promise.all([
    query,
    Promise.all(Object.keys(OUTCOMES).map((o) => supabase.from("orders").select("order_id", { count: "exact", head: true }).eq("user_id", profile.id).eq("outcome", o).then((r) => [o, r.count ?? 0] as const))),
  ]);
  const byOutcome = Object.fromEntries(counts);
  const total = Object.values(byOutcome).reduce((a, b) => a + b, 0);
  const href = (p: Record<string, string | number | null>) => {
    const s = new URLSearchParams();
    const merged = { status, q: q || null, from, to, page: null, ...p };
    for (const [k, v] of Object.entries(merged)) if (v) s.set(k, String(v));
    return `/app/sales${s.size ? `?${s}` : ""}`;
  };
  const back = href({ page });

  return (
    <>
      <PageHeader eyebrow="Orders" title="Sales" description="Every order, from uploaded files, manual entry or the demo store. Update an order when the courier reports back, or open it to correct or delete it.">
        <Link href="/app/uploads?kind=orders" className="btn-quiet">Upload orders</Link>
        <Link href="/app/sales/new" className="btn">Record a sale</Link>
      </PageHeader>
      <Flash params={params} />
      {total === 0 ? (
        <Empty title="No sales recorded" body="Record a sale by hand, upload an orders file from your store, or load the demo store from the Profit page." href="/app/sales/new" cta="Record a sale" />
      ) : (
        <>
          <Stats items={[
            { label: "Orders", value: num(total), tone: "accent" },
            { label: "On the way", value: num(byOutcome.pending), href: href({ status: "pending" }) },
            { label: "Refused at the door", value: num(byOutcome.refused), note: total ? `${((byOutcome.refused / total) * 100).toFixed(1)}% of orders` : undefined, href: href({ status: "refused" }) },
            { label: "Marked returned", tone: "warn", value: num(byOutcome.returned), note: "Status on the order. Return records are under Returns.", href: href({ status: "returned" }) },
          ]} />
          <SplitBar title="Where your orders ended up" note="Click a part to see those orders" parts={[
            { label: "Delivered", value: byOutcome.delivered ?? 0, color: "#36e39b", href: href({ status: "delivered" }) },
            { label: "On the way", value: byOutcome.pending ?? 0, color: "#8f82ff", href: href({ status: "pending" }) },
            { label: "Refused", value: byOutcome.refused ?? 0, color: "#ff5f7e", href: href({ status: "refused" }) },
            { label: "Returned", value: byOutcome.returned ?? 0, color: "#ffb547", href: href({ status: "returned" }) },
          ]} />
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <Tabs items={[{ href: href({ status: null }), label: "All", active: !status }, ...Object.entries(OUTCOMES).map(([k, v]) => ({ href: href({ status: k }), label: v.label, active: status === k }))]} />
            <form className="flex flex-wrap items-center gap-2">
              {status && <input type="hidden" name="status" value={status} />}
              <input name="q" type="search" defaultValue={q} placeholder="Order, product, city, customer or courier" className="field w-64" aria-label="Search sales" />
              <label className="flex items-center gap-1 text-xs text-muted">From<input name="from" type="date" defaultValue={from ?? ""} className="field w-36" /></label>
              <label className="flex items-center gap-1 text-xs text-muted">to<input name="to" type="date" defaultValue={to ?? ""} className="field w-36" /></label>
              <button className="btn-quiet">Filter</button>
              <a href={`/app/export?${new URLSearchParams({ kind: "sales", ...(status ? { status } : {}), ...(q ? { q } : {}), ...(from ? { from } : {}), ...(to ? { to } : {}) })}`} className="btn-quiet" download>Export CSV</a>
            </form>
          </div>
          <Panel flush>
            <Table head={["Order", "Product", "Value", "Payment", "City and courier", "Status", "Update"]} align={["left", "left", "right"]}>
              {(rows ?? []).map((o) => (
                <tr key={`${o.order_id}-${o.sku}`}>
                  <td className="td pl-6"><span className="font-mono text-xs text-ink/90">{o.order_id}</span><div className="text-xs text-muted">{day(o.order_date)}{o.source === "manual" ? " · manual" : ""}</div></td>
                  <td className="td"><Link href={`/app/products/${encodeURIComponent(o.sku)}`} className="link">{o.sku || "–"}</Link>{o.quantity > 1 && <span className="text-xs text-muted"> × {o.quantity}</span>}</td>
                  <td className="td tnum text-right font-medium">{o.price == null ? "–" : money(o.price * o.quantity - (o.discount ?? 0))}</td>
                  <td className="td text-sm text-muted">{o.payment_method === "cod" ? <span className="inline-flex items-center gap-1.5"><span className="h-1.5 w-1.5 rounded-full bg-warn" />Cash on delivery</span> : o.payment_method === "prepaid" ? <span className="inline-flex items-center gap-1.5"><span className="h-1.5 w-1.5 rounded-full bg-ok" />Prepaid</span> : "–"}</td>
                  <td className="td text-sm">{o.city ?? "–"}<div className="text-xs text-muted">{o.rider_ref ?? ""}</div></td>
                  <td className="td"><Outcome value={o.outcome} /></td>
                  <td className="td">
                    <form action={setOutcome} className="flex gap-1">
                      <input type="hidden" name="order_id" value={o.order_id} />
                      <input type="hidden" name="back" value={back} />
                      <select name="outcome" defaultValue={o.outcome} className="field w-32 py-1 text-xs" aria-label={`Status of ${o.order_id}`}>
                        {Object.entries(OUTCOMES).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
                      </select>
                      <button className="btn-quiet px-2 py-1 text-xs">Save</button>
                      <Link href={`/app/sales/edit?order=${encodeURIComponent(o.order_id)}&sku=${encodeURIComponent(o.sku)}`} className="btn-quiet px-2 py-1 text-xs" aria-label={`Edit or delete ${o.order_id}`}>Edit</Link>
                    </form>
                  </td>
                </tr>
              ))}
            </Table>
          </Panel>
          {(count ?? 0) > PAGE && (
            <div className="flex items-center justify-between text-sm text-muted">
              <span>{(page - 1) * PAGE + 1}–{Math.min(page * PAGE, count ?? 0)} of {num(count)}</span>
              <div className="flex gap-2">
                {page > 1 && <Link href={href({ page: page - 1 })} className="btn-quiet">Newer</Link>}
                {page * PAGE < (count ?? 0) && <Link href={href({ page: page + 1 })} className="btn-quiet">Older</Link>}
              </div>
            </div>
          )}
        </>
      )}
    </>
  );
}
