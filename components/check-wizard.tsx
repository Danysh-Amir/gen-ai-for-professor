"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { useFormStatus } from "react-dom";
import { COURIERS, FIELD_NAMES, ISSUES, type CheckPlan, type Decisions, type IssueKind, type Step } from "@/lib/checks";

type Props = {
  uploadId: string; filename: string; plan: CheckPlan; steps: Step[]; mapping: Record<string, string>;
  currency: string; action: (form: FormData) => Promise<void>;
};

const n = (v: number) => v.toLocaleString("en-GB");
const plural = (v: number, one: string, many = `${one}s`) => `${n(v)} ${v === 1 ? one : many}`;

/** One dialog per problem, one at a time. Nothing is imported until the last one is answered. */
export function CheckWizard({ uploadId, filename, plan, steps, mapping, currency, action }: Props) {
  const all: (Step | { type: "summary" })[] = [...steps, { type: "summary" }];
  const [at, setAt] = useState(0);
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => { const d = dialog.current; if (d && !d.open) d.showModal(); }, []);

  // Answers. Every question starts on the recommended answer, so "Next" is always a safe choice.
  const [prices, setPrices] = useState<Record<string, string>>(() =>
    Object.fromEntries(plan.price_items.map((p) => [p.key, p.catalogue ? String(p.catalogue) : ""])));
  const [skipPrices, setSkipPrices] = useState(false);
  const [courier, setCourier] = useState<string>("");
  const [courierOther, setCourierOther] = useState("");
  const [date, setDate] = useState<"blank" | "upload">("blank");
  const [refundFromPrice, setRefundFromPrice] = useState(false);
  const [spelling, setSpelling] = useState<Record<string, string>>(() =>
    Object.fromEntries(plan.values.map((g) => [`${g.field}|${g.suggestion}`, g.suggestion])));
  const [bulk, setBulk] = useState<Partial<Record<IssueKind, "keep" | "discard">>>(() =>
    Object.fromEntries(Object.keys(plan.issues).map((k) => [k, ISSUES[k as IssueKind].keep ? "keep" : "discard"])));
  const [rowChoice, setRowChoice] = useState<Record<string, "keep" | "discard">>({});

  const step = all[at];
  // The price list after the spelling answers: merged spellings become one product with their rows added up.
  const priceItems = useMemo(() => {
    const keyColumn = plan.price_key ? mapping[plan.price_key] : "";
    const to = new Map<string, string>();
    for (const g of plan.values) {
      const choice = spelling[`${g.field}|${g.suggestion}`];
      if (g.column === keyColumn && choice && choice !== "__separate") for (const v of g.variants) to.set(v.value, choice);
    }
    const out = new Map<string, { key: string; rows: number; catalogue: number | null; name: string | null }>();
    for (const p of plan.price_items) {
      const key = to.get(p.key) ?? p.key;
      const cur = out.get(key);
      if (cur) { cur.rows += p.rows; cur.catalogue ??= p.catalogue; cur.name ??= p.name; }
      else out.set(key, { ...p, key });
    }
    return [...out.values()].sort((a, b) => b.rows - a.rows);
  }, [plan.price_items, plan.price_key, plan.values, mapping, spelling]);
  const hasPrice = !!mapping.price || (!skipPrices && priceItems.some((p) => Number(prices[p.key]) > 0));
  const courierValue = courier === "other" ? courierOther.trim() : courier;

  const decisions: Decisions = useMemo(() => {
    const discard_kinds = (Object.entries(bulk) as [IssueKind, string][]).filter(([, v]) => v === "discard").map(([k]) => k);
    const merges = plan.values.flatMap((g) => {
      const to = spelling[`${g.field}|${g.suggestion}`];
      return to && to !== "__separate" ? [{ column: g.column, from: g.variants.map((v) => v.value).filter((v) => v !== to), to }] : [];
    });
    const keys = new Set(priceItems.map((p) => p.key));
    const cleanPrices = skipPrices ? {} : Object.fromEntries(Object.entries(prices).filter(([k, v]) => keys.has(k) && Number(v) > 0).map(([k, v]) => [k, Number(v)]));
    return {
      discard_kinds, rows: rowChoice, merges, prices: cleanPrices,
      constants: {
        ...(courierValue && courierValue !== "none" ? { rider_ref: courierValue } : {}),
        ...(date === "upload" ? { date: new Date().toISOString().slice(0, 10) } : {}),
      },
      refund_from_price: refundFromPrice && hasPrice,
    };
  }, [bulk, plan.values, spelling, skipPrices, prices, priceItems, rowChoice, courierValue, date, refundFromPrice, hasPrice]);

  // Exact count of rows left out: union of discarded kinds, minus rows kept one by one, plus rows discarded one by one.
  const leftOut = useMemo(() => {
    const out = new Set<number>();
    for (const [k, v] of Object.entries(bulk)) if (v === "discard") for (const r of plan.issues[k as IssueKind]?.row_nos ?? []) out.add(r);
    for (const [r, v] of Object.entries(rowChoice)) { if (v === "keep") out.delete(Number(r)); else out.add(Number(r)); }
    return out.size;
  }, [bulk, rowChoice, plan.issues]);

  const progress = Math.round((at / (all.length - 1)) * 100);
  const canNext = step.type !== "courier" || courier !== "" && (courier !== "other" || courierOther.trim() !== "");

  return (
    <dialog ref={dialog} onCancel={(e) => e.preventDefault()} aria-labelledby="check-title"
      className="m-auto w-[min(760px,94vw)] max-h-[90vh] overflow-hidden rounded-2xl border border-line-strong bg-surface p-0 text-ink backdrop:bg-black/75 backdrop:backdrop-blur-sm">
      <div className="flex max-h-[90vh] flex-col">
        <header className="border-b border-line px-6 pt-5 pb-4">
          <div className="flex items-baseline justify-between gap-4 text-sm text-muted">
            <span className="truncate">Checking {filename}</span>
            <span className="shrink-0 tnum">{step.type === "summary" ? "Ready to import" : `Question ${at + 1} of ${steps.length}`}</span>
          </div>
          <div className="mt-3 h-1 overflow-hidden rounded-full bg-raised" aria-hidden>
            <div className="h-full rounded-full bg-accent transition-[width] duration-300" style={{ width: `${progress}%` }} />
          </div>
        </header>

        <div key={at} className="slide-in min-h-0 flex-1 overflow-y-auto px-6 py-5">
          {step.type === "price" && (
            <Question title="What does each product sell for?"
              body={`The file has no price column. Without prices, sales value, profit and price-band rules stay blank. Prices from your catalogue are filled in already; type the rest in ${currency}.`}>
              <label className="mb-3 flex items-center gap-2 text-sm text-muted">
                <input type="checkbox" checked={skipPrices} onChange={(e) => setSkipPrices(e.target.checked)} />
                Leave prices blank for now
              </label>
              {!skipPrices && (
                <div className="overflow-hidden rounded-lg border border-line">
                  <table className="w-full text-sm">
                    <thead><tr><th className="th">{plan.price_key === "sku" ? "SKU" : "Product"}</th><th className="th text-right">Rows</th><th className="th w-40">Price ({currency})</th></tr></thead>
                    <tbody>
                      {priceItems.map((p) => (
                        <tr key={p.key}>
                          <td className="td"><span className="font-medium">{p.key}</span>{p.name && <span className="block text-xs text-muted">{p.name}</span>}</td>
                          <td className="td text-right tnum text-muted">{n(p.rows)}</td>
                          <td className="td py-2">
                            <input className="field py-1.5 tnum" inputMode="decimal" aria-label={`Price for ${p.key}`} value={prices[p.key] ?? ""}
                              onChange={(e) => setPrices({ ...prices, [p.key]: e.target.value.replace(/[^\d.]/g, "") })} placeholder="Blank" />
                            {p.catalogue ? <span className="mt-1 block text-xs text-muted">From your catalogue</span> : null}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
              {plan.price_items_more > 0 && <p className="mt-2 text-xs text-muted">{plural(plan.price_items_more, "more product")} not shown are left blank. Add them in Products to price them later.</p>}
            </Question>
          )}

          {step.type === "courier" && (
            <Question title="Which courier delivered these orders?" body="The file has no courier column. With one, returns can be compared by courier (for example damage in transit). Pick one only if every row used it.">
              <div className="grid gap-2 sm:grid-cols-2">
                {COURIERS.map((c) => <Choice key={c} name="courier" checked={courier === c} onChange={() => setCourier(c)}>{c}</Choice>)}
                <Choice name="courier" checked={courier === "other"} onChange={() => setCourier("other")}>Another courier</Choice>
                <Choice name="courier" checked={courier === "none"} onChange={() => setCourier("none")}>Several couriers, or I don&apos;t know</Choice>
              </div>
              {courier === "other" && <input autoFocus className="field mt-3" placeholder="Courier name" value={courierOther} maxLength={80} onChange={(e) => setCourierOther(e.target.value)} />}
              {courier === "none" && <p className="mt-3 text-sm text-muted">The courier stays blank. Courier scorecards fill in once you add a courier column or connect a courier account.</p>}
            </Question>
          )}

          {step.type === "date" && (
            <Question title="When did these returns happen?" body="The file has no date column, so trends by week or month can't be drawn.">
              <div className="grid gap-2">
                <Choice name="date" checked={date === "blank"} onChange={() => setDate("blank")}>Leave the date blank</Choice>
                <Choice name="date" checked={date === "upload"} onChange={() => setDate("upload")}>Use today&apos;s date for every row</Choice>
              </div>
            </Question>
          )}

          {step.type === "refund" && (
            <Question title="How much was refunded?" body="The file has no refund column, so the money lost to returns would show as zero.">
              <div className="grid gap-2">
                <Choice name="refund" checked={!refundFromPrice} onChange={() => setRefundFromPrice(false)}>Leave refunds blank</Choice>
                <Choice name="refund" checked={refundFromPrice} disabled={!hasPrice} onChange={() => setRefundFromPrice(true)}>
                  Use the item price as the refund{!hasPrice && <span className="block text-xs text-muted">Needs prices, from the file or the earlier question</span>}
                </Choice>
              </div>
            </Question>
          )}

          {step.type === "values" && (() => {
            const groups = plan.values.filter((g) => g.field === step.field);
            const name = FIELD_NAMES[step.field] ?? step.field;
            return (
              <Question title={`The same ${name} is written in different ways`}
                body={`In the "${groups[0].column}" column, these look like one ${name} typed differently (capitals, spaces or dashes). Choose the spelling to keep for each, or keep them apart if they really are different.`}>
                <div className="mb-3 flex flex-wrap gap-2">
                  <button type="button" className="btn-quiet py-1.5 text-xs" onClick={() => setSpelling({ ...spelling, ...Object.fromEntries(groups.map((g) => [`${g.field}|${g.suggestion}`, g.suggestion])) })}>Use the most common spelling for all</button>
                  <button type="button" className="btn-quiet py-1.5 text-xs" onClick={() => setSpelling({ ...spelling, ...Object.fromEntries(groups.map((g) => [`${g.field}|${g.suggestion}`, "__separate"])) })}>Keep all apart</button>
                </div>
                <ul className="grid gap-2">
                  {groups.map((g) => {
                    const key = `${g.field}|${g.suggestion}`;
                    return (
                      <li key={key} className="rounded-lg border border-line p-3">
                        <div className="flex flex-wrap gap-x-3 gap-y-1 text-sm">
                          {g.variants.map((v) => <span key={v.value}><span className="font-mono">{v.value}</span> <span className="text-muted tnum">× {n(v.rows)}</span></span>)}
                        </div>
                        <select className="field mt-2 py-1.5" aria-label={`Spelling for ${g.suggestion}`} value={spelling[key]} onChange={(e) => setSpelling({ ...spelling, [key]: e.target.value })}>
                          {g.variants.map((v) => <option key={v.value} value={v.value}>Merge into &ldquo;{v.value}&rdquo;</option>)}
                          <option value="__separate">They are different: keep them apart</option>
                        </select>
                      </li>
                    );
                  })}
                </ul>
              </Question>
            );
          })()}

          {step.type === "issue" && (() => {
            const info = ISSUES[step.kind]; const issue = plan.issues[step.kind]!;
            const chosen = bulk[step.kind];
            return (
              <Question title={`${info.title}: ${plural(issue.count, "row")}`} body={info.body}>
                <div className="grid gap-2 sm:grid-cols-2">
                  <Choice name={`bulk-${step.kind}`} checked={chosen === "keep"} onChange={() => setBulk({ ...bulk, [step.kind]: "keep" })}>
                    {info.keepLabel}{info.keep && <Rec />}
                  </Choice>
                  <Choice name={`bulk-${step.kind}`} checked={chosen === "discard"} onChange={() => setBulk({ ...bulk, [step.kind]: "discard" })}>
                    {info.discardLabel}{!info.keep && <Rec />}
                  </Choice>
                </div>
                <p className="mt-4 mb-2 text-sm text-muted">Or decide row by row{issue.count > issue.sample.length ? ` (first ${issue.sample.length} shown; the rest follow the choice above)` : ""}:</p>
                <div className="overflow-x-auto rounded-lg border border-line">
                  <table className="w-full text-sm">
                    <thead><tr><th className="th">Row</th><th className="th">Order</th><th className="th">SKU / product</th><th className="th">{step.kind.includes("date") ? "Date" : step.kind.includes("refund") ? "Refund" : "Reason"}</th><th className="th text-right">Keep?</th></tr></thead>
                    <tbody>
                      {issue.sample.map((r) => {
                        const own = rowChoice[r.row_no] ?? chosen;
                        return (
                          <tr key={r.row_no}>
                            <td className="td tnum text-muted">{r.row_no}</td>
                            <td className="td">{r.order_id ?? <span className="text-muted">none</span>}</td>
                            <td className="td">{r.sku ?? r.product ?? <span className="text-muted">none</span>}</td>
                            <td className="td max-w-56 truncate">{(step.kind.includes("date") ? r.date : step.kind.includes("refund") ? r.refund : r.reason) ?? <span className="text-muted">empty</span>}</td>
                            <td className="td py-2 text-right">
                              <button type="button" aria-pressed={own === "keep"} onClick={() => setRowChoice({ ...rowChoice, [r.row_no]: own === "keep" ? "discard" : "keep" })}
                                className={`rounded-md border px-2.5 py-1 text-xs font-medium ${own === "keep" ? "border-ok/40 bg-ok-soft text-ok" : "border-danger/40 bg-danger-soft text-danger"}`}>
                                {own === "keep" ? "Keep" : "Leave out"}
                              </button>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </Question>
            );
          })()}

          {step.type === "summary" && (
            <Question title="Ready to import" body="Here is what will happen. Go back to change any answer.">
              <ul className="grid gap-2 text-sm">
                <li className="flex justify-between gap-4 rounded-lg bg-raised px-3 py-2"><span>Rows imported</span><span className="tnum font-medium">{n(plan.rows - leftOut)} of {n(plan.rows)}</span></li>
                {leftOut > 0 && <li className="flex justify-between gap-4 px-3"><span className="text-muted">Left out by your choice</span><span className="tnum">{n(leftOut)}</span></li>}
                {decisions.merges.length > 0 && <li className="flex justify-between gap-4 px-3"><span className="text-muted">Spellings merged</span><span className="tnum">{n(decisions.merges.length)}</span></li>}
                {Object.keys(decisions.prices).length > 0 && <li className="flex justify-between gap-4 px-3"><span className="text-muted">Products given a price</span><span className="tnum">{n(Object.keys(decisions.prices).length)}</span></li>}
                {decisions.constants.rider_ref && <li className="flex justify-between gap-4 px-3"><span className="text-muted">Courier for every row</span><span>{decisions.constants.rider_ref}</span></li>}
                {decisions.constants.date && <li className="flex justify-between gap-4 px-3"><span className="text-muted">Date for every row</span><span>Today</span></li>}
                {decisions.refund_from_price && <li className="flex justify-between gap-4 px-3"><span className="text-muted">Refund</span><span>Item price</span></li>}
              </ul>
              {plan.rows - leftOut === 0 && <p className="mt-3 text-sm text-danger">Every row would be left out. Go back and keep some.</p>}
            </Question>
          )}
        </div>

        <footer className="flex items-center justify-between gap-3 border-t border-line px-6 py-4">
          {at === 0 ? <Link href={`/app/uploads/${uploadId}`} className="btn-quiet">Back to columns</Link>
            : <button type="button" className="btn-quiet" onClick={() => setAt(at - 1)}>Back</button>}
          {step.type === "summary" ? (
            <form action={action}>
              <input type="hidden" name="upload_id" value={uploadId} />
              <input type="hidden" name="decisions" value={JSON.stringify(decisions)} />
              <Import disabled={plan.rows - leftOut === 0} count={plan.rows - leftOut} kind={plan.kind} />
            </form>
          ) : <button type="button" className="btn" disabled={!canNext} onClick={() => setAt(at + 1)}>Next</button>}
        </footer>
      </div>
    </dialog>
  );
}

function Question({ title, body, children }: { title: string; body: string; children: React.ReactNode }) {
  return (
    <section>
      <h2 id="check-title" className="font-display text-xl font-semibold tracking-tight">{title}</h2>
      <p className="mt-1.5 mb-4 max-w-prose text-sm leading-relaxed text-muted">{body}</p>
      {children}
    </section>
  );
}

function Choice({ name, checked, onChange, disabled, children }: { name: string; checked: boolean; onChange: () => void; disabled?: boolean; children: React.ReactNode }) {
  return (
    <label className={`flex cursor-pointer items-start gap-2.5 rounded-lg border px-3 py-2.5 text-sm transition-colors ${checked ? "border-accent bg-accent-soft" : "border-line-strong hover:bg-raised"} ${disabled ? "cursor-not-allowed opacity-50" : ""}`}>
      <input type="radio" name={name} checked={checked} disabled={disabled} onChange={onChange} className="mt-0.5 accent-[var(--color-accent)]" />
      <span>{children}</span>
    </label>
  );
}

const Rec = () => <span className="ml-2 rounded bg-raised px-1.5 py-0.5 text-[11px] text-muted">Recommended</span>;

function Import({ disabled, count, kind }: { disabled: boolean; count: number; kind: string }) {
  const { pending } = useFormStatus();
  return <button type="submit" className="btn" disabled={disabled || pending}>{pending ? "Importing…" : `Import ${plural(count, "row")} and ${kind === "orders" ? "update orders" : "analyse"}`}</button>;
}
