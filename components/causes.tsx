import Link from "next/link";
import { CATEGORIES, causeColor, money, num } from "@/lib/format";

type Cause = { category: string; count: number; refunds: number };

/** Share of returns by cause: one stacked bar, then an exact table underneath. */
export function CauseBreakdown({ causes, total, bar = true }: { causes: Cause[]; total: number; bar?: boolean }) {
  const rows = [...causes].sort((a, b) => b.count - a.count);
  const pct = (n: number) => (total ? (n / total) * 100 : 0);
  return (
    <div>
      {bar && <div className="flex h-2 gap-0.5 overflow-hidden rounded-full" role="img"
        aria-label={`Share of returns by cause: ${rows.map((c) => `${CATEGORIES[c.category] ?? c.category} ${num(pct(c.count), 1)}%`).join(", ")}`}>
        {rows.map((c) => <div key={c.category} style={{ width: `${pct(c.count)}%`, background: causeColor(c.category) }} />)}
      </div>}
      <table className={`${bar ? "mt-4" : ""} w-full border-collapse text-sm`}>
        <thead>
          <tr><th className="th pl-0">Cause</th><th className="th text-right">Returns</th><th className="th text-right">Share</th><th className="th pr-0 text-right">Refunds</th></tr>
        </thead>
        <tbody>
          {rows.map((c) => (
            <tr key={c.category}>
              <td className="td pl-0">
                <Link href={`/app/incidents?category=${c.category}`} className="inline-flex items-center gap-2.5 transition-colors hover:text-accent">
                  <span aria-hidden className="h-2 w-2 shrink-0 rounded-[3px]" style={{ background: causeColor(c.category) }} />
                  {CATEGORIES[c.category] ?? c.category}
                </Link>
              </td>
              <td className="td num text-right">{num(c.count)}</td>
              <td className="td num text-right text-muted">{pct(c.count).toFixed(1)}%</td>
              <td className="td num pr-0 text-right">{money(c.refunds)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
