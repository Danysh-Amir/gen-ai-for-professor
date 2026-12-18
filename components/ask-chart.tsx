"use client";

import { Bar, BarChart, CartesianGrid, Cell, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";

const ACCENT = "#8f82ff";
const GRID = "#1f2125";
const tick = { fontSize: 12, fill: "#9197a1" };
const tooltip = {
  contentStyle: { background: "#15161a", border: "1px solid #2c2e34", borderRadius: 8, fontSize: 12, color: "#edeef0" },
  labelStyle: { color: "#edeef0" },
  itemStyle: { color: "#edeef0" },
  cursor: { fill: "rgba(255,255,255,0.03)" },
};

type Row = { label: string; value: number | null };

/** The chart for one answer: months as a line, everything else as ranked bars. */
export function AskChart({ rows, kind, name, unit }: { rows: Row[]; kind: string; name: string; unit: string }) {
  const data = rows.map((r) => ({ label: String(r.label ?? "–"), value: Number(r.value ?? 0) }));
  const fmt = (v: number) => `${unit === "%" ? "" : unit}${v.toLocaleString("en-US", { maximumFractionDigits: 2 })}${unit === "%" ? "%" : ""}`;
  const label = `${name}: ${data.map((d) => `${d.label} ${fmt(d.value)}`).join(", ")}`;
  if (kind === "line") {
    return (
      <div role="img" aria-label={label}>
        <ResponsiveContainer width="100%" height={240}>
          <LineChart data={data} margin={{ left: 4, right: 16, top: 8, bottom: 0 }}>
            <CartesianGrid vertical={false} stroke={GRID} />
            <XAxis dataKey="label" tick={tick} axisLine={{ stroke: GRID }} tickLine={false} />
            <YAxis tick={tick} axisLine={false} tickLine={false} tickFormatter={fmt} width={72} />
            <Tooltip {...tooltip} formatter={(v) => [fmt(Number(v)), name]} />
            <Line type="monotone" dataKey="value" stroke={ACCENT} strokeWidth={2} dot={{ r: 3, fill: ACCENT }} isAnimationActive />
          </LineChart>
        </ResponsiveContainer>
      </div>
    );
  }
  const max = Math.max(...data.map((d) => d.value));
  return (
    <div role="img" aria-label={label}>
      <ResponsiveContainer width="100%" height={Math.max(120, data.length * 34 + 30)}>
        <BarChart data={data} layout="vertical" margin={{ left: 0, right: 24, top: 0, bottom: 0 }}>
          <CartesianGrid horizontal={false} stroke={GRID} />
          <XAxis type="number" tick={tick} axisLine={false} tickLine={false} tickFormatter={fmt} />
          <YAxis type="category" dataKey="label" width={160} tick={tick} axisLine={{ stroke: GRID }} tickLine={false} />
          <Tooltip {...tooltip} formatter={(v) => [fmt(Number(v)), name]} />
          <Bar dataKey="value" barSize={14} radius={[0, 4, 4, 0]} isAnimationActive>
            {data.map((d) => <Cell key={d.label} fill={d.value === max ? ACCENT : "#4a4c86"} />)}
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
