import { cookies } from "next/headers";
import { CopyButton } from "@/components/copy-button";
import { SubmitButton } from "@/components/submit-button";
import { Badge, Flash, Notice, PageHeader, Panel, Table } from "@/components/ui";
import { dateTime, num } from "@/lib/format";
import { requireUser } from "@/lib/session";
import { createKey, revokeKey } from "./actions";

const SITE = "https://gen-ai-five-sigma.vercel.app";

export default async function ApiPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const params = await searchParams;
  const { supabase, profile } = await requireUser();
  const { data: keys } = await supabase.from("api_keys").select("id, name, prefix, created_at, last_used_at, calls, revoked_at").eq("user_id", profile.id).order("created_at", { ascending: false });
  const fresh = params.created ? (await cookies()).get("rs_new_key")?.value : undefined;
  const example = fresh ?? "rs_live_…";
  return (
    <>
      <PageHeader title="API" description="Pull your findings, returns, orders and summary into your own tools: a spreadsheet, a BI dashboard or your own app. Read-only; a key only ever sees this account." />
      <Flash params={params} />
      {fresh && (
        <Notice tone="ok">
          <p className="font-medium">Your new key. Copy it now: it won&apos;t be shown again.</p>
          <div className="mt-2 flex items-center gap-2"><code className="break-all rounded bg-raised px-2 py-1 text-xs">{fresh}</code><CopyButton text={fresh} /></div>
        </Notice>
      )}

      <Panel title="Keys">
        <form action={createKey} className="mb-4 flex flex-col gap-2 sm:flex-row">
          <input name="name" maxLength={60} placeholder="What it's for, e.g. Google Sheets" className="field sm:max-w-xs" />
          <SubmitButton pending="Creating…">Create key</SubmitButton>
        </form>
        {keys?.length ? (
          <Table head={["Name", "Key", "Calls", "Last used", ""]} align={["left", "left", "right", "left", "right"]}>
            {keys.map((k) => (
              <tr key={k.id} className="border-t border-line">
                <td className="py-2">{k.name}</td>
                <td className="py-2 font-mono text-xs">{k.prefix}…</td>
                <td className="py-2 text-right tabular-nums">{num(k.calls)}</td>
                <td className="py-2 text-sm text-muted">{k.last_used_at ? dateTime(k.last_used_at) : "Never"}</td>
                <td className="py-2 text-right">
                  {k.revoked_at ? <Badge>Revoked</Badge> : (
                    <form action={revokeKey}><input type="hidden" name="id" value={k.id} /><SubmitButton quiet pending="Revoking…">Revoke</SubmitButton></form>
                  )}
                </td>
              </tr>
            ))}
          </Table>
        ) : <p className="text-sm text-muted">No keys yet.</p>}
      </Panel>

      <div className="mt-5">
        <Panel title="How to call it">
          <div className="grid gap-4 text-sm">
            <p>Send the key as a bearer token. Every response is JSON with a <code>data</code> field.</p>
            <pre className="overflow-x-auto rounded-lg bg-raised p-3 text-xs">{`curl -H "Authorization: Bearer ${example}" \\
  "${SITE}/api/v1/findings?limit=20"`}</pre>
            <Table head={["Endpoint", "Returns"]}>
              {[
                ["/api/v1/summary", "Totals: returns, refunds, orders, refused parcels, open findings, top causes"],
                ["/api/v1/findings", "Findings with severity, confidence, metrics and the AI explanation"],
                ["/api/v1/returns", "Return records with the cause the AI sorted them into"],
                ["/api/v1/orders", "Orders with city, courier, payment method and delivery outcome"],
              ].map(([e, d]) => <tr key={e} className="border-t border-line"><td className="py-2 font-mono text-xs">{e}</td><td className="py-2">{d}</td></tr>)}
            </Table>
            <p className="text-muted">Optional query parameters: <code>limit</code> (1 to 1,000, default 100) and <code>since</code> (a date, YYYY-MM-DD). A wrong or revoked key gets a 401.</p>
            <p className="text-muted">In Google Sheets, an Apps Script <code>UrlFetchApp.fetch(url, {"{"} headers: {"{"} Authorization: &quot;Bearer …&quot; {"}"} {"}"})</code> pulls the same data on a schedule.</p>
          </div>
        </Panel>
      </div>
    </>
  );
}
