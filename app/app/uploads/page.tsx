import Link from "next/link";
import { FilePicker } from "@/components/file-picker";
import { SubTabs } from "@/components/nav";
import { TABS as SECTION_TABS } from "@/components/tabs";
import { uploadFile, useSample as loadSample } from "@/app/app/actions";
import { SubmitButton } from "@/components/submit-button";
import { UploadStatus } from "@/components/upload-status";
import { Badge, Flash, Meter, PageHeader, Panel, Stats, Table } from "@/components/ui";
import { dateTime, num } from "@/lib/format";
import { requireUser } from "@/lib/session";

export default async function Uploads({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const { supabase, profile } = await requireUser();
  const { data: uploads, error } = await supabase.from("uploads").select("*").eq("user_id", profile.id).order("created_at", { ascending: false }).limit(50);
  if (error) throw new Error("uploads");
  return (
    <>
      <PageHeader title="Uploads" description="Every file you have given ReturnSignal, and what happened to it. Messy exports are fine: the AI matches columns by meaning, in any language, and asks you before anything is used." />
      <SubTabs tabs={SECTION_TABS.uploads} />
      <Flash params={await searchParams} />
      {uploads.length > 0 && <Stats items={[
        { label: "Files", value: num(uploads.length), tone: "accent", note: `${uploads.filter((u) => u.kind === "orders").length} orders · ${uploads.filter((u) => u.kind !== "orders").length} returns` },
        { label: "Rows imported", value: num(uploads.reduce((s, u) => s + (u.imported_count ?? 0), 0)), tone: "ok", note: `of ${num(uploads.reduce((s, u) => s + (u.row_count ?? 0), 0))} rows read` },
        { label: "Waiting on you", value: num(uploads.filter((u) => /review|mapping|confirm/.test(String(u.status))).length), tone: "warn", note: "column matches to confirm" },
        { label: "Failed", value: num(uploads.filter((u) => /fail|error/.test(String(u.status))).length), tone: "danger", note: "open one to see why" },
      ]} />}
      <Panel title="Add a file" className="glow">
        <form action={uploadFile} className="grid gap-3 sm:grid-cols-[1fr_14rem_auto] sm:items-start">
          <label><span className="label">One file, or up to 5 to combine (.csv or .xlsx, up to 30,000 rows each and 4 MB in total)</span><FilePicker multiple />
            <span className="mt-1 block text-xs text-muted">Data split across files, such as returns in one and supplier or courier in another, or one export per month? Choose them together and the AI will propose how to combine them.</span></label>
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
                <td className="td pl-6"><Link href={`/app/uploads/${u.id}`} className="inline-flex items-center gap-2.5 font-medium transition-colors hover:text-accent"><span aria-hidden className={`grid h-8 w-8 place-items-center rounded-lg text-[10px] font-bold ${u.kind === "orders" ? "bg-accent-soft text-accent-strong" : "bg-warn-soft text-warn"}`}>{/\.xlsx?$/i.test(u.filename ?? "") ? "XLS" : "CSV"}</span>{u.filename}</Link> {u.is_sample && <Badge tone="warn">Sample</Badge>}
                  {u.role === "part" && u.batch_id && <> <Link href={`/app/uploads/combine/${u.batch_id}`}><Badge tone="info">Part of a set</Badge></Link></>}</td>
                <td className="td">{u.kind === "orders" ? "Orders" : "Returns"}</td>
                <td className="td"><UploadStatus status={u.status} /></td>
                <td className="td w-40">{u.imported_count == null ? "–" : <span className="block"><span className="num text-sm">{num(u.imported_count)} <span className="text-muted">of {num(u.row_count)}</span></span><span className="mt-1.5 block"><Meter value={u.imported_count} max={Math.max(1, u.row_count ?? 1)} tone="ok" /></span></span>}</td>
                <td className="td whitespace-nowrap">{dateTime(u.created_at)}</td>
              </tr>
            ))}
          </Table>
        ) : <p className="p-4 text-sm text-muted">Nothing uploaded yet.</p>}
      </Panel>
    </>
  );
}
