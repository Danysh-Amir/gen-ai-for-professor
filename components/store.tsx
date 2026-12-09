import { Badge, type Tone } from "@/components/ui";

export const OUTCOMES: Record<string, { label: string; tone: Tone }> = {
  pending: { label: "On the way", tone: "info" },
  delivered: { label: "Delivered", tone: "ok" },
  refused: { label: "Refused", tone: "danger" },
  returned: { label: "Returned", tone: "warn" },
};

export function Outcome({ value }: { value: string }) {
  const o = OUTCOMES[value] ?? { label: value, tone: "neutral" as Tone };
  return <Badge tone={o.tone}>{o.label}</Badge>;
}

export const CITIES = ["Lahore", "Karachi", "Islamabad", "Rawalpindi", "Faisalabad", "Multan", "Peshawar", "Quetta", "Sialkot", "Gujranwala", "Hyderabad"];

/** A labelled input in the house style. */
export function Field({ label, hint, children }: { label: string; hint?: string; children: React.ReactNode }) {
  return (
    <label className="block min-w-0">
      <span className="label">{label}</span>
      {children}
      {hint && <span className="mt-1 block text-xs text-muted">{hint}</span>}
    </label>
  );
}

/** Thin proportional meter; colour is backed by the number beside it. */
export function Meter({ value, max, tone = "accent" }: { value: number; max: number; tone?: "accent" | "danger" | "warn" | "ok" }) {
  const share = max > 0 ? Math.max(0, Math.min(100, (value / max) * 100)) : 0;
  const bg = { accent: "bg-accent", danger: "bg-danger", warn: "bg-warn", ok: "bg-ok" }[tone];
  return <div className="h-1 w-full min-w-16 rounded-full bg-line-strong"><div className={`h-full rounded-full ${bg}`} style={{ width: `${share}%` }} /></div>;
}
