import Link from "next/link";
import { CountUp } from "@/components/count-up";
import { undoChange } from "@/app/app/store-actions";
import { KNOWN_ADDRESS_MESSAGES, readFlash } from "@/lib/flash";

export function PageHeader({ title, description, eyebrow, children }: { title: string; description?: string; eyebrow?: string; children?: React.ReactNode }) {
  return (
    <header className="mb-9 flex flex-wrap items-end justify-between gap-4">
      <div className="max-w-2xl min-w-0">
        {eyebrow && <p className="eyebrow mb-2.5">{eyebrow}</p>}
        <h1 className="display text-[34px] leading-[1.08] font-semibold break-words">{title}</h1>
        {description && <p className="mt-3 max-w-xl text-[15px] leading-relaxed text-muted">{description}</p>}
      </div>
      {children && <div className="flex flex-wrap items-center gap-2">{children}</div>}
    </header>
  );
}

const TONES = {
  neutral: "border-line-strong bg-raised text-muted",
  info: "border-accent/30 bg-accent-soft text-accent-strong",
  danger: "border-danger/30 bg-danger-soft text-danger",
  warn: "border-warn/30 bg-warn-soft text-warn",
  ok: "border-ok/30 bg-ok-soft text-ok",
};
const DOTS = { neutral: "bg-muted", info: "bg-accent", danger: "bg-danger", warn: "bg-warn", ok: "bg-ok" };
export type Tone = keyof typeof TONES;

export function Badge({ tone = "neutral", children }: { tone?: Tone; children: React.ReactNode }) {
  return (
    <span className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-medium whitespace-nowrap ${TONES[tone]}`}>
      <span aria-hidden className={`h-1.5 w-1.5 rounded-full ${DOTS[tone]}`} />{children}
    </span>
  );
}

/** Three-bar severity mark with its word, so colour is never the only signal. */
export function Severity({ level }: { level: string }) {
  const bars = level === "high" ? 3 : level === "medium" ? 2 : 1;
  const color = level === "high" ? "var(--color-danger)" : level === "medium" ? "var(--color-warn)" : "var(--color-muted)";
  return (
    <span className="inline-flex items-center gap-1.5 text-xs font-medium whitespace-nowrap" style={{ color }}>
      <svg aria-hidden width="14" height="14" viewBox="0 0 16 16">
        {[0, 1, 2].map((i) => (
          <rect key={i} x={1 + i * 5.5} y={9 - i * 4} width="3" height={6 + i * 4} rx="1" fill={i < bars ? color : "var(--color-line-strong)"} />
        ))}
      </svg>
      {level.charAt(0).toUpperCase() + level.slice(1)}
    </span>
  );
}

export function severityTone(level: string): Tone {
  return level === "high" ? "danger" : level === "medium" ? "warn" : "neutral";
}

export function Notice({ tone = "info", children }: { tone?: Tone; children: React.ReactNode }) {
  const icon = tone === "ok" ? <path d="m5 12.5 4.5 4.5L19 7.5" /> : tone === "danger" || tone === "warn" ? <><path d="M12 8v5" /><path d="M12 16.5v.01" /><circle cx="12" cy="12" r="9" /></> : <><circle cx="12" cy="12" r="9" /><path d="M12 11v5" /><path d="M12 7.5v.01" /></>;
  return (
    <div role={tone === "danger" ? "alert" : "status"} className={`mb-5 flex items-start gap-3 rounded-2xl border px-4 py-3.5 text-sm leading-relaxed shadow-[0_12px_30px_-20px_rgba(0,0,0,.9)] ${TONES[tone]}`}>
      <svg aria-hidden width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="mt-px shrink-0">{icon}</svg>
      <div className="min-w-0 flex-1">{children}</div>
    </div>
  );
}

/** The message from the action that just ran. Text never comes from the address, except a few fixed sign-in messages. */
export async function Flash({ params }: { params: Record<string, string | string[] | undefined> }) {
  const one = (v: string | string[] | undefined) => (typeof v === "string" ? v : undefined);
  const message = await readFlash(one(params.flash));
  const known = (v: string | undefined) => (v && KNOWN_ADDRESS_MESSAGES.has(v) ? v : undefined);
  const error = message?.kind === "error" ? message.text : known(one(params.error));
  const notice = message?.kind === "notice" ? message.text : known(one(params.notice));
  const undo = message?.kind === "notice" ? message.undo : null;
  return (
    <>
      {error && <div data-flash="error"><Notice tone="danger">{error}</Notice></div>}
      {notice && (
        <div data-flash="ok">
        <Notice tone="ok">
          <span className="flex flex-wrap items-center justify-between gap-2">
            <span>{notice}</span>
            {undo && /^[0-9a-f-]{36}$/.test(undo) && (
              <form action={undoChange}>
                <input type="hidden" name="id" value={undo} />
                <button className="text-sm font-semibold underline underline-offset-2">Undo</button>
              </form>
            )}
          </span>
        </Notice>
        </div>
      )}
    </>
  );
}

export function Panel({ title, action, children, flush, note, className = "" }: { title?: string; action?: React.ReactNode; children: React.ReactNode; flush?: boolean; note?: string; className?: string }) {
  return (
    <section className={`panel glow min-w-0 overflow-hidden ${/\bmb-/.test(className) ? "" : "mb-5"} ${className}`}>
      {title && (
        <div className="flex flex-wrap items-start justify-between gap-2 px-6 pt-5 pb-1">
          <div className="min-w-0">
            <h2 className="text-[15px] font-semibold tracking-[-0.01em]">{title}</h2>
            {note && <p className="mt-0.5 text-xs text-muted">{note}</p>}
          </div>
          {action && <div className="text-sm">{action}</div>}
        </div>
      )}
      <div className={flush ? "pt-2" : "px-6 pt-4 pb-6"}>{children}</div>
    </section>
  );
}

type StatTone = "accent" | "ok" | "danger" | "warn" | "neutral";
const STAT_DOT: Record<StatTone, string> = { accent: "bg-accent shadow-[0_0_10px_var(--color-accent)]", ok: "bg-ok shadow-[0_0_10px_var(--color-ok)]", danger: "bg-danger shadow-[0_0_10px_var(--color-danger)]", warn: "bg-warn shadow-[0_0_10px_var(--color-warn)]", neutral: "bg-muted" };
const STAT_INK: Record<StatTone, string> = { accent: "text-ink", ok: "text-ok", danger: "text-danger", warn: "text-warn", neutral: "text-ink" };

/** A sensible colour for a figure from its label, when the page doesn't choose one. */
function autoTone(label: string): StatTone {
  const l = label.toLowerCase();
  if (/lost|refus|refund|loss|risk|likely|dead|overdue|fail|error|wrong/.test(l)) return "danger";
  if (/review|waiting|pending|restock|order now|order soon|on the way|need|draft|open|investigat|unassigned/.test(l)) return "warn";
  if (/profit|net|delivered|kept|paid|done|approved|resolved|sent|matched|in stock|value/.test(l)) return "ok";
  return "accent";
}

/** Key figures as separate tiles: a coloured dot, the figure counting up in mono, and one line of context. */
export function Stats({ items }: { items: { label: string; value: string; note?: string; href?: string; tone?: StatTone }[] }) {
  return (
    <dl className="bento mb-5 grid grid-cols-2 gap-3 lg:grid-cols-4">
      {items.map((item, i) => {
        const tone = item.tone ?? autoTone(item.label);
        const body = (
          <>
            <dt className="flex items-center gap-2 text-[13px] text-muted"><span aria-hidden className={`h-1.5 w-1.5 rounded-full ${STAT_DOT[tone]}`} />{item.label}</dt>
            <dd className={`num-display mt-3 text-[32px] leading-none font-semibold sm:text-[36px] ${STAT_INK[tone]}`}><CountUp value={item.value} /></dd>
            {item.note && <dd className="mt-3 text-xs leading-relaxed text-muted">{item.note}</dd>}
          </>
        );
        return item.href ? (
          <Link key={item.label} href={item.href} style={{ ["--i" as string]: i }} className="panel lift glow block min-w-0 px-5 py-5">{body}</Link>
        ) : (
          <div key={item.label} style={{ ["--i" as string]: i }} className="panel glow min-w-0 px-5 py-5">{body}</div>
        );
      })}
    </dl>
  );
}

export function Table({ head, children, align }: { head: string[]; children: React.ReactNode; align?: ("left" | "right")[] }) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full border-collapse">
        <thead><tr>{head.map((h, i) => <th key={h || i} className={`th ${align?.[i] === "right" ? "text-right" : ""}`}>{h}</th>)}</tr></thead>
        <tbody>{children}</tbody>
      </table>
    </div>
  );
}

export function Tabs({ items }: { items: { href: string; label: string; active: boolean }[] }) {
  return (
    <div className="inline-flex flex-wrap gap-1 rounded-[14px] border border-line bg-surface p-1">
      {items.map((t) => <Link key={t.href} href={t.href} aria-current={t.active ? "page" : undefined} className={t.active ? "tab-active" : "tab"}>{t.label}</Link>)}
    </div>
  );
}

export function Empty({ title, body, href, cta }: { title: string; body: string; href?: string; cta?: string }) {
  return (
    <div className="panel mb-5 flex flex-col items-center px-6 py-14 text-center">
      <span aria-hidden className="mb-5 grid h-14 w-14 place-items-center rounded-2xl border border-accent/30 bg-accent-soft text-accent-strong shadow-[0_0_40px_-8px_var(--color-accent)]">
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M3 7h13a4 4 0 010 8H8" /><path d="M7 11 3 7l4-4" /></svg>
      </span>
      <h2 className="display text-xl font-semibold">{title}</h2>
      <p className="mt-1.5 max-w-md text-sm text-muted">{body}</p>
      {href && <Link href={href} className="btn mt-5">{cta}</Link>}
    </div>
  );
}

/** A thin bar for a share inside a table row or list. */
export function Meter({ value, max, tone = "accent", i = 0 }: { value: number; max: number; tone?: "accent" | "ok" | "danger" | "warn" | "mix"; i?: number }) {
  const fill = { accent: "linear-gradient(90deg,#6c5cff,#8f82ff)", ok: "linear-gradient(90deg,#1fbf7a,#36e39b)", danger: "linear-gradient(90deg,#ff5f7e,#ff8a3d)", warn: "linear-gradient(90deg,#ff9f2e,#ffc94d)", mix: "linear-gradient(90deg,#6c5cff,#ff5f7e)" }[tone];
  return (
    <span className="block h-1.5 w-full overflow-hidden rounded-full bg-well">
      <span className="grow-x block h-full rounded-full" style={{ width: `${max > 0 ? Math.max(2, Math.min(100, (value / max) * 100)) : 0}%`, background: fill, ["--i" as string]: i }} />
    </span>
  );
}

const TILES = ["#241f5c:#c2bbff", "#3d2412:#ffad73", "#0f3742:#67e3f5", "#43141f:#ff8aa0", "#3a2b0b:#ffd27a", "#33174a:#e1b4ff", "#0d3424:#6cf0b4"];
/** Two-letter tile for a product, vendor or courier, coloured from its name so it stays the same everywhere. */
export function Initials({ text, size = 32 }: { text: string; size?: number }) {
  const h = [...text].reduce((a, c) => (a * 31 + c.charCodeAt(0)) >>> 0, 7);
  const [bg, fg] = TILES[h % TILES.length].split(":");
  return <span aria-hidden className="grid shrink-0 place-items-center rounded-[10px] text-[10px] font-bold" style={{ width: size, height: size, background: bg, color: fg }}>{text.replace(/[^A-Za-z0-9]/g, "").slice(0, 2).toUpperCase()}</span>;
}

/** A small coloured pill for a percentage or score. */
export function Pill({ tone = "neutral", children }: { tone?: Tone; children: React.ReactNode }) {
  return <span className={`num inline-flex items-center rounded-lg px-2 py-0.5 text-xs font-semibold ${TONES[tone]} border`}>{children}</span>;
}

/** One bar split into coloured parts (where orders ended up, stock status...), with a legend that links. */
export function SplitBar({ parts, title, note }: { parts: { label: string; value: number; color: string; href?: string }[]; title: string; note?: string }) {
  const total = parts.reduce((s, p) => s + p.value, 0) || 1;
  return (
    <section className="panel glow mb-5 px-6 py-5">
      <div className="mb-4 flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="text-[15px] font-semibold">{title}</h2>
        {note && <p className="text-xs text-muted">{note}</p>}
      </div>
      <div className="flex h-4 gap-1 overflow-hidden rounded-full" role="img" aria-label={parts.map((p) => `${p.label} ${p.value}`).join(", ")}>
        {parts.filter((p) => p.value > 0).map((p, i) => (
          <span key={p.label} className="grow-x h-full first:rounded-l-full last:rounded-r-full" style={{ width: `${(p.value / total) * 100}%`, background: p.color, boxShadow: `0 0 16px -4px ${p.color}`, ["--i" as string]: i }} />
        ))}
      </div>
      <ul className="mt-4 flex flex-wrap gap-x-6 gap-y-2 text-sm">
        {parts.map((p) => {
          const body = (
            <>
              <span aria-hidden className="h-2.5 w-2.5 rounded-[4px]" style={{ background: p.color }} />
              <span className="text-muted">{p.label}</span>
              <span className="num font-semibold text-ink">{p.value.toLocaleString("en-US")}</span>
              <span className="num text-xs text-muted">{((p.value / total) * 100).toFixed(1)}%</span>
            </>
          );
          return <li key={p.label}>{p.href ? <Link href={p.href} className="flex items-center gap-2 hover:text-ink">{body}</Link> : <span className="flex items-center gap-2">{body}</span>}</li>;
        })}
      </ul>
    </section>
  );
}
