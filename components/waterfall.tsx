import { money } from "@/lib/format";

// Revenue down to profit as floating bars: each cost starts where the last one ended.
type Step = { label: string; value: number; tone: "base" | "cost" | "loss" | "result" };

export function MoneyWaterfall({ t }: { t: Record<string, number> }) {
  const n = (k: string) => Number(t[k] ?? 0);
  const revenue = n("revenue");
  if (revenue <= 0) return null;
  const steps: Step[] = [
    { label: "Sales", value: revenue, tone: "base" },
    { label: "Product cost", value: -n("cogs"), tone: "cost" },
    { label: "Delivery and packaging", value: -(n("shipping") - n("refused_shipping") + n("packaging")), tone: "cost" },
    { label: "Platform and COD fees", value: -n("fees"), tone: "cost" },
    { label: "Refunds and return handling", value: -(n("refunds") + n("return_cost")), tone: "loss" },
    { label: "Refused parcels", value: -n("refused_shipping"), tone: "loss" },
  ];
  const profit = steps.reduce((s, x) => s + x.value, 0);
  const all: Step[] = [...steps, { label: "Left as profit", value: profit, tone: "result" }];
  const max = revenue;
  let level = 0;
  const per100 = (v: number) => Math.round((Math.abs(v) / revenue) * 100);
  return (
    <div>
      <p className="mb-4 text-sm text-muted">
        Of every 100 you sell, <span className="font-semibold text-ink">{per100(profit)}</span> is left after costs; returns and refusals take <span className="font-semibold text-danger">{per100(steps[4].value + steps[5].value)}</span>.
      </p>
      <ul className="grid gap-2" role="img" aria-label={all.map((s) => `${s.label} ${money(s.value)}`).join(", ")}>
        {all.map((s) => {
          let start: number, width: number;
          if (s.tone === "base") { start = 0; width = s.value; level = s.value; }
          else if (s.tone === "result") { start = 0; width = Math.max(0, s.value); }
          else { width = -s.value; level += s.value; start = level; }
          const color = s.tone === "base" ? "bg-accent/70" : s.tone === "result" ? (s.value >= 0 ? "bg-ok" : "bg-danger") : s.tone === "loss" ? "bg-danger/80" : "bg-line-strong";
          return (
            <li key={s.label} className="grid grid-cols-[minmax(7rem,12rem)_1fr_6.5rem] items-center gap-3 text-sm">
              <span className={s.tone === "loss" ? "text-danger" : s.tone === "result" ? "font-semibold" : "text-muted"}>{s.label}</span>
              <div className="relative h-5 rounded bg-raised/50">
                <div className={`wf-bar absolute top-0 h-5 rounded ${color}`} style={{ left: `${(Math.max(0, start) / max) * 100}%`, width: `${Math.max(0.4, (width / max) * 100)}%` }} />
              </div>
              <span className={`tnum text-right ${s.tone === "result" ? "font-semibold" : ""}`}>{money(s.value)}</span>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
