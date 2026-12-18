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
  return <div role={tone === "danger" ? "alert" : "status"} className={`mb-5 rounded-2xl border px-4 py-3 text-sm ${TONES[tone]}`}>{children}</div>;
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

/** Key figures as separate tiles: a coloured dot, the figure counting up in mono, and one line of context. */
export function Stats({ items }: { items: { label: string; value: string; note?: string; href?: string; tone?: StatTone }[] }) {
  return (
    <dl className="bento mb-5 grid grid-cols-2 gap-3 lg:grid-cols-4">
      {items.map((item, i) => {
        const tone = item.tone ?? "neutral";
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
