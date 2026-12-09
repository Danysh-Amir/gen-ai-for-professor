import Link from "next/link";
import { notFound } from "next/navigation";
import { rereadFile, runAnalysis } from "@/app/app/actions";
import { AutoRefresh } from "@/components/auto-refresh";
import { SubmitButton } from "@/components/submit-button";
import { UploadStatus } from "@/components/upload-status";
import { Badge, Flash, Notice, PageHeader, Panel, Stats, Table } from "@/components/ui";
import { dateTime, FIELDS, money, num, ORDER_ONLY } from "@/lib/format";
import { requireUser } from "@/lib/session";

export const maxDuration = 60;

type Issue = { level: "error" | "warning"; message: string };
type Detail = Record<string, { column: string; confidence: number; source: string }>;

const olderThanMinutes = (time: string, minutes: number) => Date.now() - new Date(time).getTime() > minutes * 60_000;

export default async function UploadPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<Record<string, string | undefined>> }) {
  const { supabase, profile } = await requireUser();
  const { id } = await params;
  const { data: upload } = await supabase.from("uploads").select("*").eq("id", id).eq("user_id", profile.id).maybeSingle();
  if (!upload) notFound();
  const { data: analysis } = await supabase.from("analyses").select("*").eq("upload_id", id).order("created_at", { ascending: false }).limit(1).maybeSingle();

  const working = upload.status === "mapping" || upload.status === "analyzing";
  const slow = working && olderThanMinutes(upload.updated_at, 5);
  const canMap = upload.headers && (upload.status === "needs_confirmation" || upload.status === "failed");
  const headers: string[] = upload.headers ?? [];
  const detail: Detail = upload.ai_mapping ?? {};
  const mapping: Record<string, string> = upload.column_mapping ?? {};
  const issues: Issue[] = upload.validation ?? [];
  const fields = upload.kind === "orders" ? FIELDS.filter((f) => ["order_id", "sku", "date", "customer_ref", "vendor_ref", "rider_ref", "price", ...ORDER_ONLY].includes(f.key)) : FIELDS.filter((f) => !ORDER_ONLY.includes(f.key));

  return (
    <>
      <PageHeader title={upload.filename} description={`${upload.kind === "orders" ? "Orders" : "Returns"} file uploaded ${dateTime(upload.created_at)}`}>
        {upload.is_sample && <Badge tone="warn">Sample data</Badge>}
        <UploadStatus status={upload.status} />
      </PageHeader>
      <Flash params={await searchParams} />

      {working && (
        <>
          <AutoRefresh />
          <Notice>
            {upload.status === "mapping" ? "Reading your file and matching the columns." : "Importing and classifying your records. Large files take a few minutes."}
            {" "}This page updates on its own; you can also leave and come back.
            {slow && " It is taking longer than usual. If it does not finish, it will be marked as failed and you can retry."}
          </Notice>
        </>
      )}

      {(upload.status === "failed" || upload.status === "uploaded") && (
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
            { label: "Refund value", value: upload.kind === "orders" ? "–" : money(analysis?.metrics?.refunds) },
            { label: "Sent to review", value: upload.kind === "orders" ? "–" : num(analysis?.metrics?.needs_review), href: "/app/incidents?view=review", note: analysis?.metrics?.suspicious ? `${analysis.metrics.suspicious} contained text trying to instruct the AI` : undefined },
          ]} />
          <div className="mb-4 flex flex-wrap gap-2"><Link href="/app" className="btn">Open dashboard</Link><Link href="/app/findings" className="btn-quiet">See findings</Link></div>
        </>
      )}

      {issues.length > 0 && (
        <Panel title="Data quality">
          <ul className="grid gap-2 text-sm">
            {issues.map((issue) => <li key={issue.message} className="flex items-start gap-2"><Badge tone={issue.level === "error" ? "danger" : "warn"}>{issue.level}</Badge><span>{issue.message}</span></li>)}
          </ul>
        </Panel>
      )}

      {canMap && (
        <Panel title="Check the column matches">
          <p className="mb-4 text-sm text-muted">Change anything that is wrong. Leave a field as “Not in this file” if you do not have it.</p>
          <form action={runAnalysis}>
            <input type="hidden" name="upload_id" value={upload.id} />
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
            <div className="mt-5"><SubmitButton pending="Starting analysis…">{upload.status === "failed" ? "Run analysis again" : "Confirm and analyse"}</SubmitButton></div>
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
    </>
  );
}
