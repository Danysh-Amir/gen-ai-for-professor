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
      <div className="mb-6 grid grid-cols-2 gap-3">
        <div className="well px-4 py-3.5">
          <div className="num-display text-[34px] leading-none font-semibold text-ok">{per100(profit)}</div>
          <div className="mt-1.5 text-xs text-muted">kept from every 100 you sell</div>
        </div>
        <div className="well px-4 py-3.5">
          <div className="num-display text-[34px] leading-none font-semibold text-danger">{per100(steps[4].value + steps[5].value)}</div>
          <div className="mt-1.5 text-xs text-muted">lost to returns and refused parcels</div>
        </div>
      </div>
      <ul className="grid gap-2.5" role="img" aria-label={all.map((s) => `${s.label} ${money(s.value)}`).join(", ")}>
        {all.map((s, i) => {
          let start: number, width: number;
          if (s.tone === "base") { start = 0; width = s.value; level = s.value; }
          else if (s.tone === "result") { start = 0; width = Math.max(0, s.value); }
          else { width = -s.value; level += s.value; start = level; }
          const fill = s.tone === "base" ? "linear-gradient(90deg,#6c5cff,#8f82ff)"
            : s.tone === "result" ? (s.value >= 0 ? "linear-gradient(90deg,#1fbf7a,#36e39b)" : "linear-gradient(90deg,#d93a5a,#ff5f7e)")
            : s.tone === "loss" ? "linear-gradient(90deg,#ff5f7e,#ff8a3d)" : "linear-gradient(90deg,#2a2d34,#3a3e47)";
          const result = s.tone === "result";
          return (
            <li key={s.label} className={`grid grid-cols-[minmax(7rem,12rem)_1fr_6.5rem] items-center gap-3 text-sm ${result ? "mt-1 border-t border-line pt-3.5" : ""}`}>
              <span className={s.tone === "loss" ? "text-danger" : result ? "font-semibold text-ink" : "text-muted"}>{s.label}</span>
              <div className={`relative overflow-hidden rounded-full bg-well ${result ? "h-3.5" : "h-2.5"}`}>
                <div className="grow-x absolute top-0 h-full rounded-full" style={{
                  ["--i" as string]: i, background: fill,
                  boxShadow: result && s.value >= 0 ? "0 0 18px -2px rgba(54,227,155,.55)" : s.tone === "loss" ? "0 0 14px -4px rgba(255,95,126,.6)" : "none",
                  left: `${(Math.max(0, start) / max) * 100}%`, width: `${Math.max(0.6, (width / max) * 100)}%` }} />
              </div>
              <span className={`num text-right ${result ? "text-base font-medium text-ok" : s.tone === "loss" ? "text-danger" : "text-ink/90"}`}>{money(s.value)}</span>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
