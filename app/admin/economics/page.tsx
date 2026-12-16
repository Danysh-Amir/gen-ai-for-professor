import { saveEconomics } from "@/app/admin/actions";
import { SubmitButton } from "@/components/submit-button";
import { Badge, Flash, Notice, PageHeader, Panel, Table } from "@/components/ui";
import { num } from "@/lib/format";
import { requireOwner } from "@/lib/session";

type Economics = {
  usd_pkr: number; fixed_costs_usd: number; price_usd: number; growth_limit: number; model?: string | null;
  reference_price: { input_per_m: number; output_per_m: number };
  manual_minutes_per_record: number; hourly_cost_usd: number;
  steps: { workflow: string; calls: number; avg_input: number; avg_output: number; avg_cost_usd: number; avg_reference_usd: number; errors: number }[];
  per_run: { runs: number; input: number | null; output: number | null; records: number | null; cost_usd: number | null; reference_usd: number | null };
  month: { active_customers: number; cost_usd: number; reference_usd: number; classified_records: number };
};

export default async function EconomicsPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const { supabase } = await requireOwner();
  const { data, error } = await supabase.rpc("economics");
  if (error) throw new Error("economics");
  const e = data as Economics;
  const fx = Number(e.usd_pkr);
  const both = (v: number | null) => (v == null ? "–" : `$${Number(v).toFixed(5)} · Rs ${(Number(v) * fx).toFixed(3)}`);
  const active = e.month.active_customers;
  const perCustomer = active ? Number(e.month.reference_usd) / active : null;
  const perRecord = e.per_run.records && e.per_run.reference_usd != null ? Number(e.per_run.reference_usd) / Number(e.per_run.records) : null;
  const fullCustomer = perRecord == null ? null : perRecord * e.growth_limit;
  const margin = perCustomer == null ? null : e.price_usd - perCustomer;
  const breakEven = margin && margin > 0 ? Math.ceil(Number(e.fixed_costs_usd) / margin) : null;

  const rows: [string, string, string][] = [
    ["Tokens per analysis run", e.per_run.runs ? `${num(e.per_run.input)} in · ${num(e.per_run.output)} out` : "–", `measured over ${e.per_run.runs} runs, about ${num(e.per_run.records)} records each`],
    ["Cost per run, as billed", both(e.per_run.cost_usd), "measured tokens at the provider's price; free models bill zero"],
    ["Cost per run, at reference price", both(e.per_run.reference_usd), "estimate: measured tokens × reference price"],
    ["Cost per active customer this month", both(perCustomer), `estimate, ${active} active accounts`],
    ["Cost of a Growth customer using the full limit", both(fullCustomer), "estimate, extrapolated from cost per record"],
    ["Price (Growth)", `$${e.price_usd} · Rs ${num(e.price_usd * fx)}`, "per month"],
    ["Gross margin per paying customer", margin == null ? "–" : `${both(margin)} (${((margin / e.price_usd) * 100).toFixed(1)}%)`, "estimate, before fixed costs"],
    ["Paying customers to cover fixed costs", breakEven == null ? "–" : String(breakEven), `fixed costs entered: $${e.fixed_costs_usd} a month`],
  ];

  const minutes = Number(e.manual_minutes_per_record);
  const wage = Number(e.hourly_cost_usd);
  const manual = (records: number) => {
    const hours = (records * minutes) / 60;
    return `${num(hours, 1)} hours · $${num(hours * wage, 2)} · Rs ${num(hours * wage * fx)}`;
  };

  return (
    <>
      <PageHeader title="The numbers" description={`Computed from every recorded model call. Model in use: ${e.model ?? "not recorded"}.`} />
      <Flash params={await searchParams} />
      {!e.per_run.runs && <Notice tone="warn">No complete analysis runs have been recorded yet.</Notice>}
      <Panel title="Unit economics" flush>
        <Table head={["Measure", "Value", "Basis"]}>
          {rows.map(([a, b, c]) => <tr key={a}><td className="td">{a}</td><td className="td whitespace-nowrap">{b}</td><td className="td text-muted">{c}</td></tr>)}
        </Table>
      </Panel>
      <Panel title="By step" flush>
        <Table head={["Step", "Calls", "Avg tokens in", "Avg tokens out", "Avg at reference price", "Errors"]}>
          {e.steps.map((s) => <tr key={s.workflow}><td className="td">{s.workflow}</td><td className="td">{s.calls}</td><td className="td">{num(s.avg_input)}</td><td className="td">{num(s.avg_output)}</td><td className="td">{both(s.avg_reference_usd)}</td><td className="td">{s.errors}</td></tr>)}
        </Table>
      </Panel>
      <Panel title="Assumptions" action={<Badge tone="warn">estimates you enter</Badge>}>
        <form action={saveEconomics} className="grid gap-4 sm:grid-cols-2">
          <label><span className="label">Rupees per US dollar</span><input name="usd_pkr" type="number" step="0.01" min="0" defaultValue={e.usd_pkr} className="field" /></label>
          <label><span className="label">Fixed costs per month (USD)</span><input name="fixed_costs_usd" type="number" step="0.01" min="0" defaultValue={e.fixed_costs_usd} className="field" /></label>
          <label><span className="label">Reference input price per million tokens (USD)</span><input name="input_per_m" type="number" step="0.001" min="0" defaultValue={e.reference_price.input_per_m} className="field" /></label>
          <label><span className="label">Reference output price per million tokens (USD)</span><input name="output_per_m" type="number" step="0.001" min="0" defaultValue={e.reference_price.output_per_m} className="field" /></label>
          <label><span className="label">Customer&apos;s manual minutes per return (from interviews)</span><input name="manual_minutes_per_record" type="number" step="0.1" min="0" defaultValue={e.manual_minutes_per_record} className="field" /></label>
          <label><span className="label">Customer&apos;s staff cost per hour (USD)</span><input name="hourly_cost_usd" type="number" step="0.01" min="0" defaultValue={e.hourly_cost_usd} className="field" /></label>
          <div><SubmitButton pending="Saving…">Save assumptions</SubmitButton></div>
        </form>
      </Panel>
      <Panel title="The customer's side: the same job by hand" action={<Badge tone="warn">estimate</Badge>} flush={minutes > 0 && wage > 0}>
        {minutes > 0 && wage > 0 ? (
          <Table head={["Monthly volume", "Cost by hand today", "ReturnSignal price"]}>
            <tr><td className="td">5,000 returns (full Trial)</td><td className="td">{manual(5000)}</td><td className="td">$0</td></tr>
            <tr><td className="td">20,000 returns (full Starter)</td><td className="td">{manual(20000)}</td><td className="td">$29</td></tr>
            <tr><td className="td">{num(e.growth_limit)} returns (full Growth)</td><td className="td">{manual(e.growth_limit)}</td><td className="td">${e.price_usd}</td></tr>
          </Table>
        ) : <p className="text-sm text-muted">Enter the minutes and hourly cost you learned from customer interviews below. Nothing is assumed until you do.</p>}
      </Panel>
    </>
  );
}
