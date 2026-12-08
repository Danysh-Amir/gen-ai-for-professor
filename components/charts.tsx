"use client";

// Thin marks, recessive grid, hover detail. Bars take their cause colour when given one.
import { Bar, BarChart, CartesianGrid, Cell, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";

const ACCENT = "#8b8df9";
const GRID = "#1f2125";
const tick = { fontSize: 12, fill: "#9197a1" };
const tooltip = {
  contentStyle: { background: "#15161a", border: "1px solid #2c2e34", borderRadius: 8, fontSize: 12, color: "#edeef0" },
  labelStyle: { color: "#edeef0" },
  itemStyle: { color: "#edeef0" },
  cursor: { fill: "rgba(255,255,255,0.03)" },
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
          <Bar dataKey="value" fill={ACCENT} barSize={12} radius={[0, 4, 4, 0]} isAnimationActive={false}>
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
          <Bar dataKey="value" maxBarSize={36} radius={[5, 5, 0, 0]} isAnimationActive={false}>
            {data.map((d) => <Cell key={d.label} fill={!highlightMax || d.value === max ? ACCENT : "#3a3c6e"} />)}
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
