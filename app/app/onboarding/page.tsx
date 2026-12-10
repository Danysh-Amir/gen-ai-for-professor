import Link from "next/link";
import { saveCompany, uploadFile, useSample as loadSample } from "@/app/app/actions";
import { loadDemoStore } from "@/app/app/store-actions";
import { SubmitButton } from "@/components/submit-button";
import { Flash, PageHeader, Panel } from "@/components/ui";
import { MARKETS } from "@/lib/format";
import { requireUser } from "@/lib/session";

const STEPS = ["Your shop", "Your first data", "Check the columns"];

export default async function Onboarding({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const { profile } = await requireUser();
  const params = await searchParams;
  const step = params.step === "2" ? 2 : 1;
  return (
    <div className="max-w-xl">
      <PageHeader title="Set up ReturnSignal" description="Three steps to a first result, usually under three minutes. Start with whatever you have: returns, orders, or our demo store." />
      <ol className="mb-5 flex gap-2 text-xs">
        {STEPS.map((label, i) => (
          <li key={label} aria-current={i + 1 === step ? "step" : undefined} className={`flex-1 border-t-2 pt-2 ${i + 1 <= step ? "border-accent font-medium text-ink" : "border-line-strong text-muted"}`}>{i + 1}. {label}</li>
        ))}
      </ol>
      <Flash params={params} />
      {step === 1 ? (
        <Panel>
          <form action={saveCompany} className="grid gap-4">
            <label><span className="label">Shop or company name</span><input name="company" className="field" defaultValue={profile.company ?? ""} maxLength={80} required /></label>
            <label><span className="label">Where you sell</span>
              <select name="market" className="field" defaultValue={profile.market ?? "US"}>
                {Object.entries(MARKETS).map(([k, m]) => <option key={k} value={k}>{m.label}</option>)}
              </select>
              <span className="mt-1 block text-xs text-muted">Sets your currency and sales calendar. You can change both later in Plan and settings.</span></label>
            <label className="flex gap-2 text-sm"><input type="checkbox" name="monitoring" defaultChecked className="mt-0.5" />Write me a summary every Monday</label>
            <div><SubmitButton pending="Saving…">Continue</SubmitButton></div>
          </form>
        </Panel>
      ) : (
        <>
          <Panel title="Upload your returns">
            <p className="mb-3 text-sm text-muted">Any export with a reason or note for each return. The AI sorts every one by cause and finds patterns.</p>
            <form action={uploadFile} className="grid gap-3">
              <input type="hidden" name="from" value="onboarding" /><input type="hidden" name="kind" value="returns" />
              <label><span className="label">Returns file (.csv or .xlsx, up to 4 MB)</span><input type="file" name="file" accept=".csv,.xlsx" required className="file-drop" /></label>
              <div><SubmitButton pending="Uploading and reading…">Upload returns</SubmitButton></div>
            </form>
          </Panel>
          <Panel title="Or upload your orders">
            <p className="mb-3 text-sm text-muted">An orders or sales export. With product costs it gives you profit per order, stock cover and cash on delivery.</p>
            <form action={uploadFile} className="grid gap-3">
              <input type="hidden" name="from" value="onboarding" /><input type="hidden" name="kind" value="orders" />
              <label><span className="label">Orders file (.csv or .xlsx, up to 4 MB)</span><input type="file" name="file" accept=".csv,.xlsx" required className="file-drop" /></label>
              <div><SubmitButton quiet pending="Uploading and reading…">Upload orders</SubmitButton></div>
            </form>
          </Panel>
          <Panel title="Or look around first">
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <p className="mb-3 text-sm text-muted">81 invented return records, labelled as sample data.</p>
                <form action={loadSample}><input type="hidden" name="kind" value="returns" /><SubmitButton quiet pending="Reading the sample…">Use sample returns</SubmitButton></form>
              </div>
              <div>
                <p className="mb-3 text-sm text-muted">A full demo shop: products, 15 months of orders, stock and couriers. Remove it any time.</p>
                <form action={loadDemoStore}><SubmitButton quiet pending="Building the demo shop…">Load the demo shop</SubmitButton></form>
              </div>
            </div>
          </Panel>
          <p className="mb-3 text-sm text-muted">The dashboard keeps a short checklist of what is left to set up, so you can skip anything for now.</p>
          <Link href="/app/onboarding" className="link text-sm">Back</Link>
        </>
      )}
    </div>
  );
}
