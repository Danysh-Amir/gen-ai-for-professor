import Link from "next/link";
import { markRemitted, setOutcome } from "@/app/app/store-actions";
import { Meter } from "@/components/store";
import { Badge, Empty, Flash, Initials, PageHeader, Panel, SplitBar, Stats, Table, Meter as Bar } from "@/components/ui";
import { day, money, num } from "@/lib/format";
import { requireUser } from "@/lib/session";

type Queue = { order_id: string; sku: string; city: string | null; courier: string | null; customer: string | null; value: number | null; date: string; score: number; reasons: string[] };
type Cash = { courier: string; orders: number; amount: number; oldest_days: number };
type Report = { base_rate: number; history: number; queue: Queue[]; cash: Cash[] };

export default async function Cod({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const params = await searchParams;
  const { supabase } = await requireUser();
  const { data } = await supabase.rpc("cod_report");
  const r = data as Report | null;
  if (!r || (r.history === 0 && r.queue.length === 0)) {
    return (
      <>
        <PageHeader eyebrow="Orders" title="Cash on delivery" description="Which parcels are likely to be refused, and how much cash couriers still owe you." />
        <Flash params={params} />
        <Empty title="No cash-on-delivery orders yet" body="Record sales with the payment set to cash on delivery, or upload an orders file with a payment column. Refusal history builds the risk scores." href="/app/sales/new" cta="Record a sale" />
      </>
    );
  }
  const risky = r.queue.filter((q) => q.score >= 30);
  const owed = r.cash.reduce((s, c) => s + Number(c.amount), 0);
  const atRisk = risky.reduce((s, q) => s + Number(q.value ?? 0), 0);

  return (
    <>
      <PageHeader eyebrow="Orders" title="Cash on delivery" description={`Each pending COD parcel is scored on its city, courier and customer refusal history. Your overall refusal rate is ${r.base_rate}% across ${num(r.history)} completed COD orders.`} />
      <Flash params={params} />
      <Stats items={[
        { label: "Parcels on the way", value: num(r.queue.length), tone: "accent" },
        { label: "Likely to be refused", value: num(risky.length), note: `${money(atRisk)} of orders scoring 30 or more` },
        { label: "Cash couriers owe you", tone: "warn", value: money(owed), note: `${num(r.cash.reduce((s, c) => s + c.orders, 0))} delivered, not yet paid` },
        { label: "Refusal rate", value: `${r.base_rate}%`, note: "COD orders refused at the door" },
      ]} />

      <SplitBar title="Risk on parcels now on the way" note="Scored on city, courier and customer refusal history" parts={[
        { label: "High risk (50+)", value: r.queue.filter((q) => q.score >= 50).length, color: "#ff5f7e" },
        { label: "Worth a call (30–49)", value: r.queue.filter((q) => q.score >= 30 && q.score < 50).length, color: "#ffb547" },
        { label: "Normal", value: r.queue.filter((q) => q.score < 30).length, color: "#36e39b" },
      ]} />

      <Panel title="Confirm before dispatch" note="Call or WhatsApp the top of this list first" flush>
        {r.queue.length ? (
          <Table head={["Order", "Risk", "Why", "Value", "Outcome"]} align={["left", "left", "left", "right"]}>
            {r.queue.slice(0, 40).map((q) => (
              <tr key={`${q.order_id}-${q.sku}`}>
                <td className="td pl-6"><span className="font-mono text-xs text-ink/90">{q.order_id}</span><div className="text-xs text-muted">{q.city ?? "–"} · {q.courier ?? "–"} · {day(q.date)}</div></td>
                <td className="td w-40"><div className="flex items-center gap-2.5"><span className={`num-display grid h-9 w-9 shrink-0 place-items-center rounded-full border-2 text-sm font-semibold ${q.score >= 50 ? "border-danger/70 bg-danger-soft text-danger shadow-[0_0_14px_-4px_var(--color-danger)]" : q.score >= 30 ? "border-warn/70 bg-warn-soft text-warn" : "border-line-strong text-muted"}`}>{q.score}</span><Meter value={q.score} max={100} tone={q.score >= 50 ? "danger" : q.score >= 30 ? "warn" : "accent"} /></div></td>
                <td className="td text-xs text-muted">{q.reasons.length ? q.reasons.join(" · ") : "Normal for your store"}</td>
                <td className="td tnum text-right">{money(q.value)}</td>
                <td className="td">
                  <div className="flex gap-1">
                    {(["delivered", "refused"] as const).map((o) => (
                      <form key={o} action={setOutcome}>
                        <input type="hidden" name="order_id" value={q.order_id} /><input type="hidden" name="outcome" value={o} /><input type="hidden" name="back" value="/app/cod" />
                        <button className="btn-quiet px-2 py-1 text-xs">{o === "delivered" ? "Delivered" : "Refused"}</button>
                      </form>
                    ))}
                  </div>
                </td>
              </tr>
            ))}
          </Table>
        ) : <p className="p-5 text-sm text-muted">No COD parcels on the way.</p>}
      </Panel>

      <Panel title="Cash held by couriers" note="Delivered and paid by the buyer, not yet sent to you" flush>
        {r.cash.length ? (
          <Table head={["Courier", "Orders", "Owed", "Oldest unpaid", ""]} align={["left", "right", "right", "right", "right"]}>
            {r.cash.map((c) => (
              <tr key={c.courier}>
                <td className="td pl-6"><Link href={`/app/partners/rider/${encodeURIComponent(c.courier)}`} className="flex items-center gap-3 font-medium hover:text-accent"><Initials text={c.courier} />{c.courier}</Link></td>
                <td className="td tnum text-right">{num(c.orders)}</td>
                <td className="td tnum text-right font-semibold text-warn">{money(c.amount)}<div className="ml-auto mt-1.5 w-24"><Bar value={Number(c.amount)} max={Math.max(...r.cash.map((x) => Number(x.amount)))} tone="warn" /></div></td>
                <td className="td text-right">{c.oldest_days > 21 ? <Badge tone="danger">{c.oldest_days} days</Badge> : c.oldest_days > 14 ? <Badge tone="warn">{c.oldest_days} days</Badge> : <span className="tnum text-sm text-muted">{c.oldest_days} days</span>}</td>
                <td className="td text-right">
                  <form action={markRemitted}><input type="hidden" name="courier" value={c.courier} /><button className="btn-quiet px-2 py-1 text-xs">Mark paid</button></form>
                </td>
              </tr>
            ))}
          </Table>
        ) : <p className="p-5 text-sm text-muted">Every courier is paid up.</p>}
      </Panel>
      <p className="text-xs text-muted">Couriers usually settle COD within 7 to 14 days. Anything older than three weeks is worth a call.</p>
    </>
  );
}
