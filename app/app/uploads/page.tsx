import Link from "next/link";
import { uploadFile, useSample as loadSample } from "@/app/app/actions";
import { SubmitButton } from "@/components/submit-button";
import { UploadStatus } from "@/components/upload-status";
import { Badge, Flash, PageHeader, Panel, Table } from "@/components/ui";
import { dateTime, num } from "@/lib/format";
import { requireUser } from "@/lib/session";

export default async function Uploads({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const { supabase, profile } = await requireUser();
  const { data: uploads, error } = await supabase.from("uploads").select("*").eq("user_id", profile.id).order("created_at", { ascending: false }).limit(50);
  if (error) throw new Error("uploads");
  return (
    <>
      <PageHeader title="Uploads" description="Every file you have given ReturnSignal, and what happened to it." />
      <Flash params={await searchParams} />
      <Panel title="Add a file">
        <form action={uploadFile} className="grid gap-3 sm:grid-cols-[1fr_14rem_auto] sm:items-start">
          <label><span className="label">File (.csv or .xlsx, up to 4 MB)</span><input type="file" name="file" accept=".csv,.xlsx" required className="file-drop" /></label>
          <label><span className="label">What is in it</span>
            <select name="kind" className="field"><option value="returns">Returns and refunds</option><option value="orders">Orders and sales (for profit, stock and return rates)</option></select>
          </label>
          <div className="sm:pt-[26px]"><SubmitButton pending="Uploading and reading…">Upload</SubmitButton></div>
        </form>
        <div className="mt-5 flex flex-wrap items-center gap-2 border-t border-line pt-4 text-sm text-muted">
          No file to hand? Load a labelled sample:
          <form action={loadSample}><input type="hidden" name="kind" value="returns" /><SubmitButton quiet>Sample returns</SubmitButton></form>
          <form action={loadSample}><input type="hidden" name="kind" value="orders" /><SubmitButton quiet>Sample orders</SubmitButton></form>
        </div>
      </Panel>
      <Panel title="History" flush>
        {uploads.length ? (
          <Table head={["File", "Type", "Status", "Imported", "Uploaded"]}>
            {uploads.map((u) => (
              <tr key={u.id}>
                <td className="td"><Link href={`/app/uploads/${u.id}`} className="transition-colors hover:text-accent">{u.filename}</Link> {u.is_sample && <Badge tone="warn">Sample</Badge>}</td>
                <td className="td">{u.kind === "orders" ? "Orders" : "Returns"}</td>
                <td className="td"><UploadStatus status={u.status} /></td>
                <td className="td">{u.imported_count == null ? "–" : `${num(u.imported_count)} of ${num(u.row_count)}`}</td>
                <td className="td whitespace-nowrap">{dateTime(u.created_at)}</td>
              </tr>
            ))}
          </Table>
        ) : <p className="p-4 text-sm text-muted">Nothing uploaded yet.</p>}
      </Panel>
    </>
  );
}
