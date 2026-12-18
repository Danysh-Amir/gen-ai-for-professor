import Link from "next/link";
import { redirect } from "next/navigation";
import { acceptAllSuggestions, reviewIncident } from "@/app/app/actions";
import { ReviewKeys } from "@/components/review-keys";
import { SubmitButton } from "@/components/submit-button";
import { Badge, Empty, Flash, PageHeader, Panel, Table, Tabs } from "@/components/ui";
import { CATEGORIES, causeColor, day, money } from "@/lib/format";
import { requireUser } from "@/lib/session";

const PAGE = 25;
const options = Object.entries(CATEGORIES).map(([value, label]) => <option key={value} value={value}>{label}</option>);
// Numbered so the 1 to 9 shortcuts are easy to learn.
/** How sure the AI was, as a small ring. */
function Sure({ value }: { value: number }) {
  const C = 2 * Math.PI * 16, pct = Math.max(0, Math.min(1, value));
  const color = pct >= 0.8 ? "#36e39b" : pct >= 0.5 ? "#ffb547" : "#ff5f7e";
  return (
    <span className="relative grid h-11 w-11 shrink-0 place-items-center" title={`${Math.round(pct * 100)}% sure`}>
      <svg width="44" height="44" viewBox="0 0 40 40" className="absolute inset-0 -rotate-90" aria-hidden>
        <circle cx="20" cy="20" r="16" fill="none" stroke="var(--color-line-strong)" strokeWidth="4" />
        <circle cx="20" cy="20" r="16" fill="none" stroke={color} strokeWidth="4" strokeLinecap="round" strokeDasharray={`${pct * C} ${C}`} />
      </svg>
      <span className="num text-[11px] font-semibold" style={{ color }}>{Math.round(pct * 100)}</span>
    </span>
  );
}

/** A cause as a tinted pill in its own colour. */
function CauseTag({ category }: { category: string | null }) {
  if (!category) return <span className="text-muted">Not classified</span>;
  const c = causeColor(category);
  return <span className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-medium whitespace-nowrap" style={{ background: `color-mix(in srgb, ${c} 16%, transparent)`, color: `color-mix(in srgb, ${c} 75%, white)`, boxShadow: `inset 0 0 0 1px color-mix(in srgb, ${c} 35%, transparent)` }}><span className="h-1.5 w-1.5 rounded-full" style={{ background: c }} />{CATEGORIES[category] ?? category}</span>;
}

const numbered = Object.entries(CATEGORIES).map(([value, label], i) => <option key={value} value={value}>{i < 9 ? `${i + 1}. ` : ""}{label}</option>);

export default async function Incidents({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const { supabase, profile } = await requireUser();
  const params = await searchParams;
  const review = params.view === "review";
  const page = Math.max(1, Number(params.page) || 1);

  let query = supabase.from("incidents").select("*", { count: "exact" }).eq("user_id", profile.id);
  if (review) query = query.eq("needs_review", true).eq("review_status", "pending");
  if (params.category && params.category in CATEGORIES) query = query.eq("category", params.category);
  if (params.sku) query = query.eq("sku", params.sku);
  // Search by order number, customer, product code or reason. Characters that would break the filter are dropped.
  const q = (params.q ?? "").replace(/[,()%*\\]/g, " ").trim().slice(0, 60);
  if (q) query = query.or(`order_id.ilike.%${q}%,customer_ref.ilike.%${q}%,sku.ilike.%${q}%,reason_raw.ilike.%${q}%`);
  // A real calendar date only: 2026-13-45 matches the pattern but would make the database query fail.
  const isDate = (v?: string) => Boolean(v && /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(v)) && new Date(v).toISOString().slice(0, 10) === v);
  if (isDate(params.from)) query = query.gte("incident_date", params.from!);
  if (isDate(params.to)) query = query.lte("incident_date", params.to!);
  const { data: rows, count, error } = await query.order("created_at", { ascending: false }).order("row_no").range((page - 1) * PAGE, page * PAGE - 1);

  const filters: Record<string, string> = Object.fromEntries(
    (["category", "sku", "q", "from", "to"] as const).filter((k) => params[k] && (k !== "from" && k !== "to" || isDate(params[k]))).map((k) => [k, params[k] as string]));
  const link = (p: number) => `?${new URLSearchParams({ ...(review ? { view: "review" } : {}), ...filters, page: String(p) })}`;
  // A page past the end makes the database refuse the range: go back to the first page instead of failing.
  if (error && page > 1) redirect(`/app/incidents${link(1)}`);
  if (error) throw new Error("incidents");
  const filtered = Object.keys(filters).length > 0;

  return (
    <>
      <PageHeader eyebrow="Returns" title={review ? "Review queue" : "All returns"} description={review ? "Returns the AI wasn't sure about. Pick the right cause; your decision replaces the AI's." : "Each record with the cause it was sorted into. Your decisions replace the model's."} />
      <Flash params={params} />
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <Tabs items={[{ href: "/app/incidents", label: "All records", active: !review }, { href: "/app/incidents?view=review", label: "Review queue", active: review }]} />
        {!review && (
          <form className="ml-auto flex flex-wrap items-center gap-2">
            <input name="q" type="search" aria-label="Search" placeholder="Order, customer, product or reason" defaultValue={params.q ?? ""} className="field w-64" />
            <select name="category" aria-label="Cause" defaultValue={params.category ?? ""} className="field w-48"><option value="">All causes</option>{options}</select>
            <input name="sku" aria-label="Product code" placeholder="Product code" defaultValue={params.sku ?? ""} className="field w-32" />
            <label className="flex items-center gap-1 text-xs text-muted">From<input name="from" type="date" defaultValue={params.from ?? ""} className="field w-36" /></label>
            <label className="flex items-center gap-1 text-xs text-muted">to<input name="to" type="date" defaultValue={params.to ?? ""} className="field w-36" /></label>
            <button className="btn-quiet">Filter</button>
            {filtered && <Link href="/app/incidents" className="text-sm text-muted hover:text-ink">Clear</Link>}
            <a href={`/app/export?${new URLSearchParams({ kind: "returns", ...filters })}`} className="btn-quiet" download>Export CSV</a>
          </form>
        )}
      </div>

      {!review && (
        <div className="mb-5 flex flex-wrap gap-2">
          {Object.keys(CATEGORIES).map((k) => (
            <Link key={k} href={params.category === k ? "/app/incidents" : `/app/incidents?category=${k}`} className={`rounded-full transition-opacity ${params.category && params.category !== k ? "opacity-40 hover:opacity-100" : ""}`}><CauseTag category={k} /></Link>
          ))}
        </div>
      )}
      {!rows.length ? (
        <Empty title={review ? "Nothing waiting for review" : filtered ? "No records match" : "No returns yet"}
          body={review ? "Records the model is unsure about appear here." : filtered ? "Try another cause or SKU, or clear the filter." : "Upload a returns file and every record appears here with its cause."}
          href={review || filtered ? undefined : "/app/uploads"} cta="Upload returns" />
      ) : review ? (
        <>
        <ReviewKeys />
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <p className="text-xs text-muted">Shortcuts: <kbd>J</kbd>/<kbd>K</kbd> move, <kbd>1</kbd>–<kbd>9</kbd> pick a cause, <kbd>N</kbd> add a note, <kbd>Enter</kbd> save.</p>
          <form action={acceptAllSuggestions}>
            <SubmitButton quiet pending="Accepting…">Accept all AI suggestions</SubmitButton>
          </form>
        </div>
        <ul className="grid gap-3">
          {rows.map((r) => (
            <li key={r.id} data-review-card tabIndex={0} className="panel glow p-6 outline-none focus-visible:ring-2 focus-visible:ring-accent focus-within:ring-1 focus-within:ring-accent/40">
              <div className="flex items-start gap-4">
                <Sure value={r.confidence ?? 0} />
                <div className="min-w-0 flex-1">
                  <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted"><span className="font-mono text-ink/80">{r.order_id ?? "no order ID"}</span><span>·</span>{r.product ?? r.sku ?? "unknown product"}<span>·</span>{day(r.incident_date)}{r.suspicious_input && <Badge tone="danger">Text tries to instruct the AI</Badge>}</p>
                  {r.reason_raw ? <blockquote className="mt-3 border-l-2 border-accent/60 pl-4 text-[15px] leading-relaxed">“{r.reason_raw}”</blockquote> : <p className="mt-3 pl-4 text-sm text-muted italic">The customer gave no reason.</p>}
                  {r.notes_raw && <p className="mt-2 pl-4 text-sm text-muted">Note: {r.notes_raw}</p>}
                  <p className="mt-3 flex flex-wrap items-center gap-2 text-xs text-muted">
                    {r.category === "unknown" || !r.category ? <>The AI could not tell why this came back.</> : <>AI suggests <CauseTag category={r.category} /></>}
                    <span>{r.ai_rationale}{r.language && r.language !== "English" && <> Written in {r.language}.</>}</span>
                  </p>
                </div>
              </div>
              <form action={reviewIncident} className="mt-4 flex flex-wrap gap-2 border-t border-line pt-4">
                <input type="hidden" name="id" value={r.id} /><input type="hidden" name="previous" value={r.category ?? ""} />
                <select name="category" aria-label="Correct cause" defaultValue={r.category ?? "unknown"} className="field w-56">{numbered}</select>
                <input name="note" type="text" maxLength={500} aria-label="Note (optional)" placeholder="Note for your team (optional)" className="field min-w-48 flex-1" />
                <SubmitButton pending="Saving…">Save decision</SubmitButton>
              </form>
            </li>
          ))}
        </ul>
        </>
      ) : (
        <Panel flush>
          <Table head={["Order", "Product", "What was said", "Cause", "Refund", "Date"]}>
            {rows.map((r) => (
              <tr key={r.id}>
                <td className="td pl-6 font-mono text-xs whitespace-nowrap text-ink/90">{r.order_id ?? "–"}</td>
                <td className="td"><span className="font-mono text-xs">{r.sku ?? "–"}</span><br /><span className="text-muted">{r.product}</span></td>
                <td className="td min-w-56">{r.reason_raw}{r.notes_raw && <span className="block text-muted">{r.notes_raw}</span>}</td>
                <td className="td">
                  <CauseTag category={r.category} />
                  <span className="mt-1 block">{r.review_status === "pending" && r.needs_review ? <Badge tone="warn">needs review</Badge> : r.review_status === "corrected" || r.review_status === "confirmed" ? <Badge tone="ok">checked by you</Badge> : null}</span>
                </td>
                <td className="td num font-medium whitespace-nowrap">{money(r.refund_amount)}</td>
                <td className="td whitespace-nowrap">{day(r.incident_date)}</td>
              </tr>
            ))}
          </Table>
        </Panel>
      )}
      {(count ?? 0) > PAGE && (
        <nav aria-label="Pages" className="mt-3 flex items-center gap-3 text-sm text-muted">
          {page > 1 && <Link href={link(page - 1)} className="btn-quiet">Previous</Link>}
          Page {page} of {Math.ceil((count ?? 0) / PAGE)}
          {page * PAGE < (count ?? 0) && <Link href={link(page + 1)} className="btn-quiet">Next</Link>}
        </nav>
      )}
    </>
  );
}
