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
      <PageHeader title="Returns" description="Each record with the cause it was sorted into. Your decisions replace the model's." />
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

      {!rows.length ? (
        <Empty title={review ? "Nothing waiting for review" : filtered ? "No records match" : "No returns yet"}
          body={review ? "Records the model is unsure about appear here." : filtered ? "Try another cause or SKU, or clear the filter." : "Upload a returns file and every record appears here with its cause."}
          href={review || filtered ? undefined : "/app/uploads"} cta="Upload returns" />
      ) : review ? (
        <>
        <ReviewKeys />
        <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
          <p className="text-xs text-muted">Shortcuts: <kbd>J</kbd>/<kbd>K</kbd> move, <kbd>1</kbd>–<kbd>9</kbd> pick a cause, <kbd>N</kbd> add a note, <kbd>Enter</kbd> save.</p>
          <form action={acceptAllSuggestions}>
            <SubmitButton quiet pending="Accepting…">Accept all AI suggestions</SubmitButton>
          </form>
        </div>
        <ul className="grid gap-3">
          {rows.map((r) => (
            <li key={r.id} data-review-card tabIndex={0} className="panel p-5 outline-none focus-visible:ring-2 focus-visible:ring-accent focus-within:ring-1 focus-within:ring-line-strong">
              <p className="text-xs text-muted"><span className="font-mono">{r.order_id ?? "no order ID"}</span> · {r.product ?? r.sku ?? "unknown product"} · {day(r.incident_date)}</p>
              <p className="mt-2 text-sm">{r.reason_raw ?? <span className="text-muted">No reason given</span>}</p>
              {r.notes_raw && <p className="mt-1 text-sm text-muted">Note: {r.notes_raw}</p>}
              <p className="mt-2 flex flex-wrap items-center gap-2 text-xs text-muted">
                {r.suspicious_input && <Badge tone="danger">Text tries to instruct the AI</Badge>}
                {r.category === "unknown" || !r.category
                  ? <>The AI could not tell why this came back.</>
                  : <>AI suggestion: {CATEGORIES[r.category]} ({Math.round((r.confidence ?? 0) * 100)}% sure).</>} {r.ai_rationale}{r.language && r.language !== "English" && <> Written in {r.language}.</>}
              </p>
              <form action={reviewIncident} className="mt-3 flex flex-wrap gap-2 border-t border-line pt-3">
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
                <td className="td font-mono text-xs whitespace-nowrap">{r.order_id ?? "–"}</td>
                <td className="td"><span className="font-mono text-xs">{r.sku ?? "–"}</span><br /><span className="text-muted">{r.product}</span></td>
                <td className="td min-w-56">{r.reason_raw}{r.notes_raw && <span className="block text-muted">{r.notes_raw}</span>}</td>
                <td className="td">
                  {r.category ? <span className="inline-flex items-center gap-2"><span aria-hidden className="h-2 w-2 shrink-0 rounded-[3px]" style={{ background: causeColor(r.category) }} />{CATEGORIES[r.category]}</span> : <span className="text-muted">Not classified</span>}
                  <span className="mt-1 block">{r.review_status === "pending" && r.needs_review ? <Badge tone="warn">needs review</Badge> : r.review_status === "corrected" || r.review_status === "confirmed" ? <Badge tone="ok">checked by you</Badge> : null}</span>
                </td>
                <td className="td whitespace-nowrap">{money(r.refund_amount)}</td>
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
