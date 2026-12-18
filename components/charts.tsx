"use client";

// Thin marks, recessive grid, hover detail. Bars take their cause colour when given one.
import { Bar, BarChart, CartesianGrid, Cell, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";

const ACCENT = "#8f82ff";
const GRID = "#1b1d22";
const tick = { fontSize: 12, fill: "#8b919c" };
const tooltip = {
  contentStyle: { background: "#16181d", border: "1px solid #2a2d34", borderRadius: 12, fontSize: 12, color: "#f1f2f4", boxShadow: "0 12px 30px -12px rgba(0,0,0,.8)" },
  labelStyle: { color: "#edeef0" },
  itemStyle: { color: "#edeef0" },
  cursor: { fill: "rgba(143,130,255,0.06)" },
};

const format = (kind: "count" | "money") => (v: number) => (kind === "money" ? `$${v.toLocaleString("en-US")}` : v.toLocaleString("en-US"));

type Datum = { label: string; value: number; color?: string };

export function HorizontalBars({ data, kind = "count", name }: { data: Datum[]; kind?: "count" | "money"; name: string }) {
  return (
    <div role="img" aria-label={`${name}: ${data.map((d) => `${d.label} ${d.value}`).join(", ")}`}>
      <ResponsiveContainer width="100%" height={data.length * 32 + 30}>
        <BarChart data={data} layout="vertical" margin={{ left: 0, right: 16, top: 0, bottom: 0 }}>
          <CartesianGrid horizontal={false} stroke={GRID} />
          <XAxis type="number" tick={tick} axisLine={false} tickLine={false} tickFormatter={format(kind)} allowDecimals={false} />
          <YAxis type="category" dataKey="label" width={150} tick={tick} axisLine={{ stroke: GRID }} tickLine={false} />
          <Tooltip {...tooltip} formatter={(v) => [format(kind)(Number(v)), name]} />
          <Bar dataKey="value" fill={ACCENT} barSize={12} radius={[0, 6, 6, 0]} animationDuration={900}>
            {data.map((d) => <Cell key={d.label} fill={d.color ?? ACCENT} />)}
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

export function Columns({ data, name, highlightMax = true }: { data: Datum[]; name: string; highlightMax?: boolean }) {
  const max = Math.max(...data.map((d) => d.value));
  return (
    <div role="img" aria-label={`${name}: ${data.map((d) => `${d.label} ${d.value}`).join(", ")}`}>
      <ResponsiveContainer width="100%" height={220}>
        <BarChart data={data} margin={{ left: -16, right: 8, top: 8, bottom: 0 }}>
          <CartesianGrid vertical={false} stroke={GRID} />
          <XAxis dataKey="label" tick={tick} axisLine={{ stroke: GRID }} tickLine={false} />
          <YAxis tick={tick} axisLine={false} tickLine={false} allowDecimals={false} />
          <Tooltip {...tooltip} formatter={(v) => [Number(v), name]} />
          <defs>
            <linearGradient id="col-hi" x1="0" x2="0" y1="0" y2="1"><stop offset="0%" stopColor="#b3a9ff" /><stop offset="100%" stopColor="#6c5cff" /></linearGradient>
            <linearGradient id="col-lo" x1="0" x2="0" y1="0" y2="1"><stop offset="0%" stopColor="#3d3680" /><stop offset="100%" stopColor="#221f4d" /></linearGradient>
          </defs>
          <Bar dataKey="value" maxBarSize={36} radius={[8, 8, 2, 2]} animationDuration={900}>
            {data.map((d) => <Cell key={d.label} fill={!highlightMax || d.value === max ? "url(#col-hi)" : "url(#col-lo)"} />)}
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
