import Link from "next/link";
import { recordStock, removeStockMove } from "@/app/app/store-actions";
import { Field } from "@/components/store";
import { Badge, Empty, Flash, Initials, PageHeader, Panel, SplitBar, Stats, Table, type Tone } from "@/components/ui";
import { day, money, num } from "@/lib/format";
import { requireUser } from "@/lib/session";

type Item = {
  sku: string; name: string; vendor_ref: string | null; on_hand: number; daily: number; lead_time_days: number; safety_days: number;
  days_cover: number | null; reorder_point: number; suggested_qty: number; status: string; stock_value: number; last_sale: string | null; dead: boolean;
};
type Seasonal = { event: string; starts: string; sku: string; name: string; uplift: number; extra_units: number; order_by: string };
type Plan = { as_of: string; items: Item[]; events: { name: string; starts: string; ends: string }[]; seasonal: Seasonal[] };

const TONE: Record<string, Tone> = { "order now": "danger", "order soon": "warn", ok: "ok", "no recent sales": "neutral", "no sales": "neutral" };
const daysBetween = (a: string, b: string) => Math.round((new Date(b).getTime() - new Date(a).getTime()) / 86400000);

export default async function Stock({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const params = await searchParams;
  const { supabase, profile } = await requireUser();
  const [{ data }, { data: moves }] = await Promise.all([
    supabase.rpc("stock_plan"),
    supabase.from("stock_movements").select("id, sku, quantity, kind, note, moved_at").eq("user_id", profile.id)
      .order("created_at", { ascending: false }).limit(8),
  ]);
  const plan = data as Plan | null;
  const items = plan?.items ?? [];
  if (!items.length) {
    return (
      <>
        <PageHeader eyebrow="Products" title="Stock" description="What you have, how fast it sells, and when to reorder." />
        <Flash params={params} />
        <Empty title="No stock tracked yet" body="Add products with their opening stock. Sales take units out automatically; returns in good condition put them back." href="/app/products/new" cta="Add a product" />
      </>
    );
  }
  const urgent = items.filter((i) => i.status === "order now");
  const dead = items.filter((i) => i.dead);
  const value = items.reduce((s, i) => s + Math.max(0, i.stock_value), 0);
  const deadValue = dead.reduce((s, i) => s + Math.max(0, i.stock_value), 0);

  return (
    <>
      <PageHeader eyebrow="Products" title="Stock" description={`Stock on hand from what you received, minus what went out, plus refused parcels and good-condition returns. Demand is the last 30 days to ${day(plan?.as_of)}.`} />
      <Flash params={params} />
      <Stats items={[
        { label: "Stock value at cost", tone: "accent", value: money(value), note: `${num(items.reduce((s, i) => s + Math.max(0, i.on_hand), 0))} units` },
        { label: "Order now", tone: urgent.length ? "danger" : "ok", value: num(urgent.length), note: urgent.length ? urgent.map((u) => u.name).join(", ") : "Nothing will run out within lead time" },
        { label: "Order soon", value: num(items.filter((i) => i.status === "order soon").length), note: "Inside the safety buffer" },
        { label: "Dead stock", tone: dead.length ? "danger" : "ok", value: money(deadValue), note: `${dead.length} ${dead.length === 1 ? "product" : "products"} with no sale in 60 days` },
      ]} />

      <SplitBar title="Stock health" note="Products by status" parts={[
        { label: "Order now", value: urgent.length, color: "#ff5f7e" },
        { label: "Order soon", value: items.filter((i) => i.status === "order soon").length, color: "#ffb547" },
        { label: "Healthy", value: items.filter((i) => i.status === "ok" && !i.dead).length, color: "#36e39b" },
        { label: "Dead or no sales", value: items.filter((i) => i.dead || i.status.startsWith("no")).length, color: "#3b3f48" },
      ]} />

      {plan!.seasonal.length > 0 && (
        <Panel title="Stock up before the next peak" action={<span className="text-xs text-muted">based on the same event last year</span>}>
          <ul className="divide-y divide-line">
            {plan!.seasonal.map((s) => {
              const left = daysBetween(plan!.as_of, s.order_by);
              return (
                <li key={`${s.event}-${s.sku}`} className="flex flex-wrap items-center justify-between gap-3 py-3 first:pt-0 last:pb-0">
                  <div className="min-w-0">
                    <p className="text-sm font-medium"><Link href={`/app/products/${encodeURIComponent(s.sku)}`} className="link">{s.name}</Link> sold {s.uplift}× its normal rate in the three weeks before {s.event} last year.</p>
                    <p className="mt-0.5 text-xs text-muted">{s.event} starts around {day(s.starts)}. Order about {num(s.extra_units)} extra units by {day(s.order_by)} to have them on the shelf in time.</p>
                  </div>
                  <Badge tone={left < 0 ? "danger" : left <= 14 ? "warn" : "info"}>{left < 0 ? `${-left} days late` : `${left} days to order`}</Badge>
                </li>
              );
            })}
          </ul>
        </Panel>
      )}

      <Panel title="Restock plan" note="The bar is days of stock left; the tick is the vendor's lead time" flush>
        <Table head={["Product", "On hand", "Sells a day", "Days of cover", "Reorder at", "Suggested order", "Status"]} align={["left", "right", "right", "left", "right", "right", "left"]}>
          {items.map((i) => (
            <tr key={i.sku}>
              <td className="td pl-6"><Link href={`/app/products/${encodeURIComponent(i.sku)}`} className="flex items-center gap-3 hover:text-accent"><Initials text={i.name} /><span><span className="font-medium">{i.name}</span><span className="block text-xs text-muted">{i.vendor_ref ?? i.sku} · {i.lead_time_days}-day lead time</span></span></Link></td>
              <td className={`td tnum text-right ${i.on_hand < 0 ? "text-danger" : ""}`}>{num(i.on_hand)}</td>
              <td className="td tnum text-right">{num(i.daily, 1)}</td>
              <td className="td w-44">
                {i.days_cover == null ? <span className="text-muted">–</span> : (() => {
                  const scale = Math.max(60, i.lead_time_days * 2);
                  const color = i.status === "order now" ? "#ff5f7e" : i.status === "order soon" ? "#ffb547" : "#36e39b";
                  return (
                    <span className="flex items-center gap-2.5">
                      <span className="num w-8 text-right text-sm font-semibold" style={{ color }}>{num(i.days_cover)}</span>
                      <span className="relative block h-2 flex-1 rounded-full bg-well">
                        <span className="grow-x absolute inset-y-0 left-0 rounded-full" style={{ width: `${Math.min(100, (i.days_cover / scale) * 100)}%`, background: color, boxShadow: `0 0 12px -3px ${color}` }} />
                        <span className="absolute -top-1 -bottom-1 w-0.5 rounded bg-ink/70" style={{ left: `${Math.min(100, (i.lead_time_days / scale) * 100)}%` }} title={`${i.lead_time_days}-day lead time`} />
                      </span>
                    </span>
                  );
                })()}
              </td>
              <td className="td tnum text-right text-muted">{num(i.reorder_point)}</td>
              <td className="td tnum text-right font-semibold">{i.suggested_qty > 0 ? num(i.suggested_qty) : "–"}</td>
              <td className="td"><Badge tone={TONE[i.status] ?? "neutral"}>{i.dead ? "dead stock" : i.status}</Badge></td>
            </tr>
          ))}
        </Table>
      </Panel>
      <p className="mb-6 -mt-2 text-xs text-muted">Suggested order covers lead time, safety days and the next 30 days of sales. Negative stock means sales were recorded before stock was entered.</p>

      <div className="grid gap-5 lg:grid-cols-2">
        <Panel title="Record stock">
          <form action={recordStock} className="grid gap-3 sm:grid-cols-2">
            <Field label="Product"><select name="sku" required className="field">{items.map((i) => <option key={i.sku} value={i.sku}>{i.name}</option>)}</select></Field>
            <Field label="Type"><select name="kind" className="field"><option value="received">Received from vendor</option><option value="adjustment">Adjustment</option></select></Field>
            <Field label="Units"><input name="quantity" type="number" required className="field" /></Field>
            <Field label="Note"><input name="note" maxLength={200} className="field" /></Field>
            <div><button className="btn">Record</button></div>
          </form>
        </Panel>
        <Panel title="Coming up">
          {plan!.events.length ? (
            <ul className="space-y-2 text-sm">
              {plan!.events.map((e) => <li key={`${e.name}-${e.starts}`} className="flex justify-between gap-3"><span>{e.name}</span><span className="tnum text-muted">{day(e.starts)}</span></li>)}
            </ul>
          ) : <p className="text-sm text-muted">No sales events in the next four months.</p>}
          <p className="mt-3 text-xs text-muted">Sales dates for your market, set in Plan and settings. Dates are estimates: Prime Day is announced each year, and Eid moves with the moon sighting.</p>
        </Panel>
      </div>
      {(moves ?? []).length > 0 && (
        <Panel title="Recent stock moves" flush>
          <Table head={["Date", "Product", "Units", "Type", ""]} align={["left", "left", "right"]}>
            {(moves ?? []).map((m) => (
              <tr key={m.id}>
                <td className="td text-sm tnum">{day(m.moved_at)}</td>
                <td className="td text-sm">{items.find((i) => i.sku === m.sku)?.name ?? m.sku}{m.note && <div className="text-xs text-muted">{m.note}</div>}</td>
                <td className="td tnum text-right">{m.quantity > 0 ? "+" : ""}{num(m.quantity)}</td>
                <td className="td text-sm text-muted">{m.kind === "received" ? "Received" : m.kind === "opening" ? "Opening stock" : "Adjustment"}</td>
                <td className="td text-right">
                  <form action={removeStockMove}><input type="hidden" name="id" value={m.id} /><input type="hidden" name="back" value="/app/stock" />
                    <button className="text-xs text-muted hover:text-danger" aria-label={`Remove this stock move of ${m.sku}`}>Remove</button></form>
                </td>
              </tr>
            ))}
          </Table>
        </Panel>
      )}
      {dead.length > 0 && (
        <Panel title="Dead stock">
          <p className="mb-3 text-sm text-muted">These have not sold in 60 days. Bundle them, discount them, or return them to the vendor before they tie up more cash.</p>
          <ul className="space-y-1.5 text-sm">{dead.map((d) => <li key={d.sku} className="flex justify-between gap-3"><Link href={`/app/products/${encodeURIComponent(d.sku)}`} className="link">{d.name}</Link><span className="tnum text-muted">{num(d.on_hand)} units · {money(d.stock_value)} · last sale {d.last_sale ? day(d.last_sale) : "never"}</span></li>)}</ul>
        </Panel>
      )}
    </>
  );
}
