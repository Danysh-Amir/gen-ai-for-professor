import Link from "next/link";
import { undoChange } from "@/app/app/store-actions";
import { KNOWN_ADDRESS_MESSAGES, readFlash } from "@/lib/flash";

export function PageHeader({ title, description, eyebrow, children }: { title: string; description?: string; eyebrow?: string; children?: React.ReactNode }) {
  return (
    <header className="mb-8 flex flex-wrap items-end justify-between gap-4">
      <div className="max-w-2xl min-w-0">
        {eyebrow && <p className="eyebrow mb-2">{eyebrow}</p>}
        <h1 className="text-2xl font-semibold tracking-[-0.02em] break-words">{title}</h1>
        {description && <p className="mt-1.5 text-sm text-muted">{description}</p>}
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
export type Tone = keyof typeof TONES;

export function Badge({ tone = "neutral", children }: { tone?: Tone; children: React.ReactNode }) {
  return <span className={`inline-flex items-center rounded-full border px-2 py-0.5 text-xs font-medium whitespace-nowrap ${TONES[tone]}`}>{children}</span>;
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
  return <div role={tone === "danger" ? "alert" : "status"} className={`mb-4 rounded-xl border px-4 py-3 text-sm ${TONES[tone]}`}>{children}</div>;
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

export function Panel({ title, action, children, flush }: { title?: string; action?: React.ReactNode; children: React.ReactNode; flush?: boolean }) {
  return (
    <section className="panel mb-5 min-w-0 overflow-hidden">
      {title && (
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line px-5 py-3.5">
          <h2 className="text-sm font-semibold">{title}</h2>
          {action}
        </div>
      )}
      <div className={flush ? "" : "p-5"}>{children}</div>
    </section>
  );
}

/** One strip of figures split by hairlines, instead of separate boxes. */
export function Stats({ items }: { items: { label: string; value: string; note?: string; href?: string }[] }) {
  return (
    <dl className="mb-6 grid grid-cols-2 gap-px overflow-hidden rounded-xl border border-line bg-line lg:grid-cols-4">
      {items.map((item) => (
        <div key={item.label} className="bg-surface px-5 py-4">
          <dt className="text-sm text-muted">{item.label}</dt>
          <dd className="tnum mt-2 text-[26px] leading-tight font-semibold tracking-[-0.02em]">
            {item.href ? <Link href={item.href} className="transition-colors hover:text-accent">{item.value}</Link> : item.value}
          </dd>
          {item.note && <dd className="mt-1 text-xs text-muted">{item.note}</dd>}
        </div>
      ))}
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
    <div className="flex flex-wrap gap-1">
      {items.map((t) => <Link key={t.href} href={t.href} aria-current={t.active ? "page" : undefined} className={t.active ? "tab-active" : "tab"}>{t.label}</Link>)}
    </div>
  );
}

export function Empty({ title, body, href, cta }: { title: string; body: string; href?: string; cta?: string }) {
  return (
    <div className="panel mb-5 flex flex-col items-center px-6 py-14 text-center">
      <span aria-hidden className="mb-4 grid h-11 w-11 place-items-center rounded-xl border border-line-strong bg-raised text-muted">
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M3 7h13a4 4 0 010 8H8" /><path d="M7 11 3 7l4-4" /></svg>
      </span>
      <h2 className="text-base font-semibold">{title}</h2>
      <p className="mt-1.5 max-w-md text-sm text-muted">{body}</p>
      {href && <Link href={href} className="btn mt-5">{cta}</Link>}
    </div>
  );
}
