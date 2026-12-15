import { SiteHeader } from "@/components/site";
import { Flash } from "@/components/ui";
import { Sorter } from "@/components/landing/sorter";

const rise = (ms: number) => ({ animationDelay: `${ms}ms` });

const POINTS = [
  "Reads exports from your own store and every marketplace, in any language",
  "Anything the AI is unsure about goes to a person first",
  "Nothing is ever sent to a supplier or courier without your approval",
];

export function AuthShell({ title, lede, params, children, footer }: {
  title: string; lede: string; params: Record<string, string | string[] | undefined>; children: React.ReactNode; footer?: React.ReactNode;
}) {
  return (
    <>
      <SiteHeader />
      <main className="auth-stage">
        <div aria-hidden className="auth-glow" />
        <div className="mx-auto grid max-w-6xl items-center gap-16 px-5 py-14 sm:py-20 lg:grid-cols-[minmax(0,26rem)_minmax(0,1fr)] lg:py-24">
          <div className="w-full max-w-sm justify-self-center lg:max-w-none lg:justify-self-stretch">
            <h1 className="hero-rise font-display text-[2rem] leading-tight font-semibold tracking-[-0.03em] sm:text-[2.4rem]" style={rise(0)}>{title}</h1>
            <p className="hero-rise mt-2 mb-7 text-[15px] leading-relaxed text-muted" style={rise(120)}>{lede}</p>
            <div className="hero-rise" style={rise(220)}>
              <Flash params={params} />
              <div className="auth-panel">{children}</div>
            </div>
            {footer && <div className="hero-rise mt-6 text-center text-sm text-muted" style={rise(340)}>{footer}</div>}
          </div>
          <aside className="hidden min-w-0 lg:block" aria-label="How ReturnSignal reads returns">
            <p className="hero-rise mb-4 max-w-md text-sm leading-relaxed text-muted" style={rise(420)}>
              Live example: return reasons arrive in any wording and language, and each one is sorted into its cause.
            </p>
            <div className="hero-rise tide-card auth-demo" style={rise(520)}><Sorter /></div>
            <ul className="mt-8 grid gap-3">
              {POINTS.map((p, i) => (
                <li key={p} className="hero-rise flex items-start gap-3 text-sm text-muted" style={rise(680 + i * 110)}>
                  <span aria-hidden className="mt-1.5 size-1.5 shrink-0 rounded-full bg-accent shadow-[0_0_12px_var(--color-accent)]" />
                  {p}
                </li>
              ))}
            </ul>
          </aside>
        </div>
      </main>
    </>
  );
}

export function CodeInput() {
  return (
    <label><span className="label">Code from the email</span>
      <input className="field tnum text-center font-mono text-lg tracking-[0.4em]" name="code" inputMode="numeric" autoComplete="one-time-code"
        pattern="[0-9]{6,8}" maxLength={8} placeholder="••••••" required />
    </label>
  );
}
