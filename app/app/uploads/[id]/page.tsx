import Link from "next/link";
import { notFound } from "next/navigation";
import { deleteUpload, rereadFile, runAnalysis, savePartMapping } from "@/app/app/actions";
import { AutoRefresh } from "@/components/auto-refresh";
import { Progress } from "@/components/progress";
import { SubmitButton } from "@/components/submit-button";
import { UploadStatus } from "@/components/upload-status";
import { Badge, Flash, Notice, PageHeader, Panel, Stats, Table } from "@/components/ui";
import { dateTime, FIELDS, money, num, ORDER_ONLY } from "@/lib/format";
import { settledByChecks } from "@/lib/checks";
import { requireUser } from "@/lib/session";

export const maxDuration = 60;

type Issue = { level: "error" | "warning" | "info"; message: string };
type Detail = Record<string, { column: string; confidence: number; source: string }>;


export default async function UploadPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<Record<string, string | undefined>> }) {
  const { supabase, profile } = await requireUser();
  const { id } = await params;
  const { data: upload } = await supabase.from("uploads").select("*").eq("id", id).eq("user_id", profile.id).maybeSingle();
  if (!upload) notFound();
  const { data: analysis } = await supabase.from("analyses").select("*").eq("upload_id", id).order("created_at", { ascending: false }).limit(1).maybeSingle();

  const working = upload.status === "mapping" || upload.status === "analyzing";
  const canMap = upload.headers && (upload.status === "needs_confirmation" || upload.status === "failed");
  const headers: string[] = upload.headers ?? [];
  const detail: Detail = upload.ai_mapping ?? {};
  const mapping: Record<string, string> = upload.column_mapping ?? {};
  const validation: Issue[] = (upload.validation ?? []).filter((i: Issue) => !upload.checks_done_at || !settledByChecks(i.message, mapping));
  const issues: Issue[] = [...validation, ...(upload.data_notes ?? [])];
  const query = await searchParams;
  const part = upload.role === "part" && upload.batch_id;
  const combineHref = part ? `/app/uploads/combine/${upload.batch_id}` : null;
  const back = typeof query.back === "string" && query.back.startsWith("/app/uploads/combine/") ? query.back : combineHref;
  const errors = issues.filter((i) => i.level === "error");
  const fields = upload.kind === "orders" ? FIELDS.filter((f) => ["order_id", "sku", "date", "customer_ref", "vendor_ref", "rider_ref", "price", ...ORDER_ONLY].includes(f.key)) : FIELDS.filter((f) => !ORDER_ONLY.includes(f.key));

  return (
    <>
      <PageHeader title={upload.filename} description={`${upload.kind === "orders" ? "Orders" : "Returns"} file uploaded ${dateTime(upload.created_at)}`}>
        {upload.is_sample && <Badge tone="warn">Sample data</Badge>}
        <UploadStatus status={upload.status} />
      </PageHeader>
      <Flash params={query} />

      {part && upload.status !== "merged" && (
        <Notice>This file is one of a set you uploaded together. <Link href={combineHref!} className="link">See how the AI would combine them</Link>, or check this file&apos;s columns below first.</Notice>
      )}
      {upload.status === "merged" && (
        <Notice tone="ok">This file was combined with others. <Link href={combineHref ?? "/app/uploads"} className="link">Open the combined plan</Link>.</Notice>
      )}
      {upload.role === "combined" && upload.merged_from?.length > 0 && upload.status === "needs_confirmation" && (
        <Notice>Made from {upload.merged_from.length} files after you approved the plan. Check the columns once more, then run the analysis.</Notice>
      )}

      {working && (
        <>
          <AutoRefresh />
          {upload.status === "mapping"
            ? <Progress startedAt={upload.updated_at} typicalSeconds={25} steps={["Reading the file", "Matching each column by meaning", "Checking for problems"]} />
            : <Progress startedAt={upload.updated_at} typicalSeconds={Math.min(300, 30 + Math.round((upload.row_count ?? 100) / 3))}
                steps={upload.kind === "orders" ? ["Importing the orders", "Linking products and costs", "Updating profit and stock"] : ["Importing the rows", "Sorting each return by cause", "Looking for patterns", "Writing explanations"]} />}
        </>
      )}

      {(upload.status === "failed" || upload.status === "uploaded") && upload.role !== "combined" && (
        <Notice tone={upload.status === "failed" ? "danger" : "warn"}>
          <p>{upload.error ?? "This file has not been read yet."}</p>
          <form action={rereadFile} className="mt-2"><input type="hidden" name="upload_id" value={upload.id} /><SubmitButton quiet pending="Retrying…">{canMap ? "Read the file again" : "Try again"}</SubmitButton></form>
        </Notice>
      )}

      {upload.status === "done" && (
        <>
          <Stats items={[
            { label: "Rows in file", value: num(upload.row_count) },
            { label: "Imported", value: num(upload.imported_count), note: upload.skipped_count ? `${upload.skipped_count} skipped as empty or duplicate` : undefined },
            ...(upload.kind === "orders" ? [] : [
              { label: "Refunds", value: money(analysis?.metrics?.refunds) },
              { label: "Sent to review", value: num(analysis?.metrics?.needs_review), href: "/app/incidents?view=review", note: analysis?.metrics?.suspicious ? `${analysis.metrics.suspicious} contained text trying to instruct the AI` : undefined },
            ]),
          ]} />
          <div className="mb-4 flex flex-wrap gap-2"><Link href="/app" className="btn">Open dashboard</Link><Link href="/app/findings" className="btn-quiet">See findings</Link></div>
        </>
      )}

      {canMap && errors.length > 0 && (
        <Notice tone="danger">
          <p className="font-medium">Something the analysis needs is missing, so it will not start yet. Nothing has broken and nothing was lost.</p>
          <ul className="mt-2 list-disc space-y-1 pl-5">{errors.map((e) => <li key={e.message}>{e.message}</li>)}</ul>
          <p className="mt-2">If the data is in another file, <Link href="/app/uploads" className="link">upload them together</Link> and the AI will combine them.</p>
        </Notice>
      )}

      {issues.length > 0 && (
        <Panel title="What we noticed in your file">
          <ul className="grid gap-2 text-sm">
            {issues.filter((i) => i.level !== "error").map((issue) => (
              <li key={issue.message} className="flex items-start gap-2">
                <Badge tone={issue.level === "warning" ? "warn" : "info"}>{issue.level === "warning" ? "check" : "fixed"}</Badge><span>{issue.message}</span>
              </li>
            ))}
            {issues.every((i) => i.level === "error") && <li className="text-muted">Nothing else to report.</li>}
          </ul>
        </Panel>
      )}

      {canMap && (
        <Panel title="Check the column matches">
          <p className="mb-4 text-sm text-muted">Change anything that is wrong. Leave a field as “Not in this file” if you do not have it.</p>
          <form action={part ? savePartMapping : runAnalysis}>
            <input type="hidden" name="upload_id" value={upload.id} />
            {part && <input type="hidden" name="back" value={back ?? ""} />}
            <div className="grid gap-4 sm:grid-cols-2">
              {fields.map((field) => {
                const info = detail[field.key];
                return (
                  <label key={field.key}>
                    <span className="label">{field.label}
                      {info && info.column === mapping[field.key] && (info.confidence < 0.7 ? <> <Badge tone="warn">please check</Badge></> : null)}
                    </span>
                    <select name={`map_${field.key}`} className="field" defaultValue={mapping[field.key] ?? ""}>
                      <option value="">Not in this file</option>
                      {headers.map((h) => <option key={h} value={h}>{h}</option>)}
                    </select>
                    {field.hint && <span className="mt-1 block text-xs text-muted">{field.hint}</span>}
                  </label>
                );
              })}
            </div>
            <div className="mt-5 flex flex-wrap items-center gap-3">
              {part
                ? <><SubmitButton pending="Saving…">Save and go back to combining</SubmitButton><span className="text-xs text-muted">The analysis runs on the combined file.</span></>
                : <SubmitButton pending="Starting analysis…">{upload.status === "failed" ? "Run analysis again" : "Confirm and analyse"}</SubmitButton>}
            </div>
          </form>
        </Panel>
      )}

      {upload.sample_rows && upload.status !== "done" && (
        <Panel title="First rows of your file" flush>
          <Table head={headers}>
            {(upload.sample_rows as Record<string, unknown>[]).map((row, i) => (
              <tr key={i}>{headers.map((h) => <td key={h} className="td max-w-56 truncate">{String(row[h] ?? "")}</td>)}</tr>
            ))}
          </Table>
        </Panel>
      )}

      {!working && (
        <Panel title="Delete this file">
          <form action={deleteUpload} className="grid gap-3">
            <input type="hidden" name="upload_id" value={upload.id} />
            <p className="max-w-2xl text-sm text-muted">Removes the stored file and every record imported from it, then recalculates your findings and scorecards. This cannot be undone.</p>
            <label className="flex items-start gap-2 text-sm"><input type="checkbox" name="confirm" className="mt-0.5" />I understand that this file and its records will be deleted for good.</label>
            <div><SubmitButton quiet pending="Deleting…">Delete file and records</SubmitButton></div>
          </form>
        </Panel>
      )}
    </>
  );
}
