import Link from "next/link";
import { notFound } from "next/navigation";
import { combineFiles } from "@/app/app/actions";
import { AutoRefresh } from "@/components/auto-refresh";
import { Progress } from "@/components/progress";
import { SubmitButton } from "@/components/submit-button";
import { UploadStatus } from "@/components/upload-status";
import { Badge, Flash, Notice, PageHeader, Panel, Table } from "@/components/ui";
import { num } from "@/lib/format";
import { requireUser } from "@/lib/session";

type File = { id: string; filename: string; status: string; error: string | null; rows: number | null; fields: string[]; main: boolean; mode: "stack" | "join" | "skip" };
type Lookup = { id: string; filename: string; key: string; key_options: string[]; matched: number; unused: number; conflicts: number; adds: string[] };
type Plan = {
  status: "waiting" | "nothing" | "ready"; kind: string; files: File[]; stacked?: number; duplicates?: number; lookups?: Lookup[];
  skipped?: { id: string; filename: string; why: string }[]; rows?: number; fields?: { key: string; label: string }[]; missing?: string[];
  preview?: Record<string, string>[];
};

const LABEL: Record<string, string> = {
  order_id: "Order ID", sku: "SKU", product: "Product", customer_ref: "Customer", vendor_ref: "Vendor", rider_ref: "Courier",
  reason: "Return reason", notes: "Notes", refund_amount: "Refund amount", date: "Date", price: "Price", quantity: "Quantity",
  payment_method: "Payment method", city: "City", outcome: "Delivery status", shipping_cost: "Shipping cost", discount: "Discount",
};
const label = (k: string) => LABEL[k] ?? k;
const list = (items: string[]) => (items.length < 2 ? items.join("") : `${items.slice(0, -1).join(", ")} and ${items[items.length - 1]}`);
const plural = (n: number, one: string, many = `${one}s`) => `${num(n)} ${n === 1 ? one : many}`;

export const maxDuration = 30;

export default async function CombinePage({ params, searchParams }: { params: Promise<{ batch: string }>; searchParams: Promise<Record<string, string | undefined>> }) {
  const { supabase } = await requireUser();
  const { batch } = await params;
  const query = await searchParams;
  if (!/^[0-9a-f-]{36}$/.test(batch)) notFound();

  const choice = { files: {} as Record<string, string>, keys: {} as Record<string, string> };
  for (const [name, value] of Object.entries(query)) {
    if (name.startsWith("mode_") && value) choice.files[name.slice(5)] = value;
    if (name.startsWith("key_") && value) choice.keys[name.slice(4)] = value;
  }
  const { data, error } = await supabase.rpc("combine_plan", { p_batch: batch, p_choice: choice });
  if (error) notFound();
  const plan = data as Plan;
  const { data: done } = await supabase.from("uploads").select("id, filename, status").eq("batch_id", batch).eq("role", "combined").order("created_at", { ascending: false }).limit(1).maybeSingle();
  const { data: firstPart } = await supabase.from("uploads").select("created_at").eq("batch_id", batch).order("created_at").limit(1).maybeSingle();

  const stackFiles = plan.files.filter((f) => f.mode === "stack");
  const back = `/app/uploads/combine/${batch}`;
  const hidden = Object.entries(query).filter(([k]) => k.startsWith("mode_") || k.startsWith("key_"));

  return (
    <>
      <PageHeader eyebrow="Uploads" title={`Combine ${plural(plan.files.length, "file")}`}
        description="The AI read each file on its own and matched its columns. Below is how it would put them together. Nothing is combined until you agree." />
      <Flash params={query} />

      {done && (
        <Notice tone="ok">
          These files were already combined into <Link href={`/app/uploads/${done.id}`} className="link">{done.filename}</Link>. You can change the plan and combine again if something was wrong.
        </Notice>
      )}

      {plan.status === "waiting" && (
        <>
          <AutoRefresh />
          <Progress startedAt={firstPart?.created_at ?? new Date().toISOString()} typicalSeconds={40} steps={["Reading each file", "Matching their columns", "Finding the shared order number", "Preparing the plan"]} />
        </>
      )}

      <Panel title="Your files" flush>
        <Table head={["File", "Rows", "Status", "Columns the AI found", ""]}>
          {plan.files.map((f) => (
            <tr key={f.id}>
              <td className="td">{f.filename}</td>
              <td className="td tnum">{f.rows == null ? "–" : num(f.rows)}</td>
              <td className="td"><UploadStatus status={f.status} /></td>
              <td className="td text-sm text-muted">{f.status === "failed" ? <span className="text-danger">{f.error}</span> : f.fields.length ? f.fields.map(label).join(", ") : "–"}</td>
              <td className="td text-right">{f.status === "needs_confirmation" && <Link href={`/app/uploads/${f.id}?back=${encodeURIComponent(back)}`} className="link text-sm">Check columns</Link>}</td>
            </tr>
          ))}
        </Table>
      </Panel>

      {plan.status === "nothing" && <Notice tone="warn">None of these files could be read, so there is nothing to combine. Open a file above to see what went wrong, or upload it again.</Notice>}

      {plan.status === "ready" && (
        <>
          <Panel title="Here is what I would do">
            <ol className="grid gap-3 text-sm leading-relaxed">
              <li className="flex items-start gap-3"><Badge tone="info">1</Badge><span>
                {stackFiles.length > 1
                  ? <>Put the rows of {list(stackFiles.map((f) => f.filename))} together, one under the other.</>
                  : <>Use <strong>{stackFiles[0]?.filename}</strong> as the main list of {plan.kind === "orders" ? "orders" : "returns"}.</>}
                {!!plan.duplicates && <> {plural(plan.duplicates, "row")} appeared more than once, so {plan.duplicates === 1 ? "it is" : "they are"} kept once.</>}
              </span></li>
              {plan.lookups?.map((l, i) => (
                <li key={l.id} className="flex items-start gap-3"><Badge tone="info">{i + 2}</Badge><span>
                  Fill in {l.adds.length ? list(l.adds.map(label)) : "missing details"} from <strong>{l.filename}</strong> by matching {label(l.key)}:{" "}
                  {plural(l.matched, "row")} of {num(plan.rows ?? 0)} matched.
                  {(plan.rows ?? 0) - l.matched > 0 && <> {plural((plan.rows ?? 0) - l.matched, "row")} found no match and will stay without those details.</>}
                  {l.unused > 0 && <> {plural(l.unused, "row")} in {l.filename} matched nothing and {l.unused === 1 ? "is" : "are"} not used.</>}
                  {l.conflicts > 0 && <> In {plural(l.conflicts, "row")} both files had a value and they disagreed; the main file&apos;s value was kept.</>}
                </span></li>
              ))}
              {plan.skipped?.map((s) => (
                <li key={s.id} className="flex items-start gap-3"><Badge tone="warn">–</Badge><span>Leave out <strong>{s.filename}</strong>. {s.why}</span></li>
              ))}
              <li className="flex items-start gap-3"><Badge tone="ok">=</Badge><span>
                One file with {plural(plan.rows ?? 0, "row")} and these columns: {list((plan.fields ?? []).map((f) => f.label))}.
              </span></li>
            </ol>
            {!!plan.missing?.length && (
              <Notice tone="danger">
                Even combined, these files have no {list(plan.missing)}. You can still combine them, but the analysis needs it: add a file that has it, or check whether the AI missed a column.
              </Notice>
            )}
          </Panel>

          <Panel title="Preview of the combined file" flush>
            <Table head={(plan.fields ?? []).map((f) => f.label)}>
              {(plan.preview ?? []).map((row, i) => (
                <tr key={i}>{(plan.fields ?? []).map((f) => <td key={f.key} className="td max-w-56 truncate">{row[f.key] ?? <span className="text-muted">–</span>}</td>)}</tr>
              ))}
            </Table>
          </Panel>

          <Panel title="Change the plan">
            <form method="get" className="grid gap-4">
              <div className="grid gap-4 sm:grid-cols-2">
                {plan.files.filter((f) => f.status === "needs_confirmation").map((f) => {
                  const lookup = plan.lookups?.find((l) => l.id === f.id);
                  return (
                    <div key={f.id} className="rounded-xl border border-line p-4">
                      <p className="truncate text-sm font-medium">{f.filename}</p>
                      <label className="mt-3 block"><span className="label">Use this file to</span>
                        <select name={`mode_${f.id}`} defaultValue={f.mode} className="field">
                          <option value="stack">Add its rows to the main list</option>
                          <option value="join">Fill in details by matching rows</option>
                          <option value="skip">Leave it out</option>
                        </select>
                      </label>
                      {lookup && lookup.key_options.length > 1 && (
                        <label className="mt-3 block"><span className="label">Match rows on</span>
                          <select name={`key_${f.id}`} defaultValue={lookup.key} className="field">
                            {lookup.key_options.map((k) => <option key={k} value={k}>{label(k)}</option>)}
                          </select>
                        </label>
                      )}
                    </div>
                  );
                })}
              </div>
              <div><button type="submit" className="btn-quiet">Update the preview</button></div>
            </form>
          </Panel>

          <Panel title="Does this look right?">
            <form action={combineFiles} className="grid gap-4">
              <input type="hidden" name="batch" value={batch} />
              {hidden.map(([k, v]) => <input key={k} type="hidden" name={k} value={v} />)}
              <label className="flex items-start gap-3 text-sm">
                <input type="checkbox" name="approve" value="yes" required className="mt-0.5 accent-[var(--color-accent)]" />
                <span>Yes, the plan and the preview look right. Combine these files into one, then let me check its columns before the analysis starts.</span>
              </label>
              <div className="flex flex-wrap items-center gap-3">
                <SubmitButton pending="Combining…">Combine these files</SubmitButton>
                <Link href="/app/uploads" className="btn-quiet">Keep them separate</Link>
              </div>
              <p className="text-xs text-muted">Keeping them separate leaves each file in your uploads, where you can check and analyse it on its own.</p>
            </form>
          </Panel>
        </>
      )}
    </>
  );
}
