import { SiteFooter, SiteHeader } from "@/components/site";

/** A plain reading page for policies: one column, numbered only where the content is a sequence. */
export function LegalPage({ eyebrow, title, lede, updated, children }: {
  eyebrow: string; title: string; lede: string; updated: string; children: React.ReactNode;
}) {
  return (
    <>
      <SiteHeader />
      <main className="mx-auto max-w-3xl px-5 py-16 sm:py-20">
        <p className="eyebrow">{eyebrow}</p>
        <h1 className="mt-3 text-4xl font-semibold tracking-[-0.03em] sm:text-5xl">{title}</h1>
        <p className="mt-5 max-w-2xl leading-relaxed text-muted">{lede}</p>
        <p className="mt-3 text-xs text-muted">Last updated {updated}</p>
        <div className="legal mt-12 space-y-10 border-t border-line pt-10">{children}</div>
      </main>
      <SiteFooter />
    </>
  );
}

export function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section>
      <h2 className="text-lg font-semibold tracking-tight">{title}</h2>
      <div className="mt-3 space-y-3 text-[15px] leading-relaxed text-muted [&_strong]:font-medium [&_strong]:text-ink [&_ul]:list-disc [&_ul]:space-y-1.5 [&_ul]:pl-5">{children}</div>
    </section>
  );
}
