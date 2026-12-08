import { SiteHeader } from "@/components/site";
import { Flash } from "@/components/ui";

export function AuthShell({ title, lede, params, children, footer }: {
  title: string; lede: string; params: Record<string, string | string[] | undefined>; children: React.ReactNode; footer?: React.ReactNode;
}) {
  return (
    <>
      <SiteHeader />
      <main className="mx-auto max-w-sm px-5 py-20">
        <h1 className="text-2xl font-semibold tracking-[-0.02em]">{title}</h1>
        <p className="mt-1.5 mb-6 text-sm text-muted">{lede}</p>
        <Flash params={params} />
        {children}
        {footer && <div className="mt-5 text-center text-sm text-muted">{footer}</div>}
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
