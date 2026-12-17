import Link from "next/link";
import { markRemitted, setOutcome } from "@/app/app/store-actions";
import { Meter } from "@/components/store";
import { Badge, Empty, Flash, PageHeader, Panel, Stats, Table } from "@/components/ui";
import { day, money, num } from "@/lib/format";
import { requireUser } from "@/lib/session";
import { confirmText, waNumber } from "@/lib/integrations/whatsapp";
import { askOnWhatsapp } from "./actions";

type Queue = { order_id: string; sku: string; city: string | null; courier: string | null; customer: string | null; value: number | null; date: string; score: number; reasons: string[] };
type Cash = { courier: string; orders: number; amount: number; oldest_days: number };
type Report = { base_rate: number; history: number; queue: Queue[]; cash: Cash[] };

export default async function Cod({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const params = await searchParams;
  const { supabase, profile } = await requireUser();
  const [{ data }, { data: waRows }, { data: waConn }] = await Promise.all([
    supabase.rpc("cod_report"),
    supabase.from("wa_messages").select("order_id, status, decision, reply").eq("user_id", profile.id),
    supabase.from("connections").select("provider").eq("provider", "whatsapp").maybeSingle(),
  ]);
  const wa = new Map((waRows ?? []).map((w) => [w.order_id as string, w]));
  const waOn = !!waConn;
  const shop = profile.company || "Our shop";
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
        { label: "Parcels on the way", value: num(r.queue.length) },
        { label: "Likely to be refused", value: num(risky.length), note: `${money(atRisk)} of orders scoring 30 or more` },
        { label: "Cash couriers owe you", value: money(owed), note: `${num(r.cash.reduce((s, c) => s + c.orders, 0))} delivered, not yet paid` },
        { label: "Refusal rate", value: `${r.base_rate}%`, note: "COD orders refused at the door" },
      ]} />

      <Panel title="Confirm before dispatch" flush action={waOn && risky.length
          ? <form action={askOnWhatsapp}><button className="btn-quiet px-2 py-1 text-xs">Ask all {risky.length} risky buyers on WhatsApp</button></form>
          : <span className="text-xs text-muted">{waOn ? "No risky orders to ask" : <>Message buyers in one tap, or <Link href="/app/connections" className="link">connect WhatsApp</Link> to send and track replies automatically</>}</span>}>
        {r.queue.length ? (
          <Table head={["Order", "Risk", "Why", "Value", "Buyer on WhatsApp", "Outcome"]} align={["left", "left", "left", "right", "left"]}>
            {r.queue.slice(0, 40).map((q) => (
              <tr key={`${q.order_id}-${q.sku}`}>
                <td className="td"><span className="font-mono text-xs">{q.order_id}</span><div className="text-xs text-muted">{q.city ?? "–"} · {q.courier ?? "–"} · {day(q.date)}</div></td>
                <td className="td w-36"><div className="flex items-center gap-2"><span className={`tnum w-7 text-sm font-semibold ${q.score >= 50 ? "text-danger" : q.score >= 30 ? "text-warn" : "text-muted"}`}>{q.score}</span><Meter value={q.score} max={100} tone={q.score >= 50 ? "danger" : q.score >= 30 ? "warn" : "accent"} /></div></td>
                <td className="td text-xs text-muted">{q.reasons.length ? q.reasons.join(" · ") : "Normal for your store"}</td>
                <td className="td tnum text-right">{money(q.value)}</td>
                <td className="td text-xs">
                  {(() => {
                    const m = wa.get(q.order_id);
                    const phone = waNumber(q.customer);
                    if (m?.decision === "confirmed") return <Badge tone="ok">Confirmed</Badge>;
                    if (m?.decision === "cancelled") return <Badge tone="danger">Cancelled: don&apos;t ship</Badge>;
                    if (m) return <span className="text-muted" title={m.reply ?? undefined}>{m.reply ? `Replied: “${m.reply.slice(0, 40)}”` : m.status === "read" ? "Read, no reply yet" : m.status === "delivered" ? "Delivered" : m.status === "failed" ? "Not delivered" : "Sent"}</span>;
                    if (!phone) return <span className="text-muted">No mobile number</span>;
                    return waOn
                      ? <form action={askOnWhatsapp}><input type="hidden" name="order_id" value={q.order_id} /><button className="btn-quiet px-2 py-1 text-xs">Ask to confirm</button></form>
                      : <a className="link" target="_blank" rel="noreferrer" href={`https://wa.me/${phone}?text=${encodeURIComponent(confirmText(shop, q.order_id, money(q.value)))}`}>Open WhatsApp</a>;
                  })()}
                </td>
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

      <Panel title="Cash held by couriers" flush>
        {r.cash.length ? (
          <Table head={["Courier", "Orders", "Owed", "Oldest unpaid", ""]} align={["left", "right", "right", "right", "right"]}>
            {r.cash.map((c) => (
              <tr key={c.courier}>
                <td className="td"><Link href={`/app/partners/rider/${encodeURIComponent(c.courier)}`} className="link font-medium">{c.courier}</Link></td>
                <td className="td tnum text-right">{num(c.orders)}</td>
                <td className="td tnum text-right font-semibold">{money(c.amount)}</td>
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
