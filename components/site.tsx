import Link from "next/link";

export function Wordmark({ href = "/" }: { href?: string }) {
  return (
    <Link href={href} className="inline-flex items-center gap-2 text-[15px] font-semibold tracking-tight">
      <span aria-hidden className="grid h-6 w-6 place-items-center rounded-md bg-brand text-[10px] font-bold text-white shadow-[0_0_0_1px_rgba(255,255,255,0.08)_inset]">RS</span>
      ReturnSignal
    </Link>
  );
}

export function SiteHeader() {
  return (
    <header className="sticky top-0 z-10 border-b border-line bg-canvas/80 backdrop-blur">
      <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-5 py-3.5">
        <Wordmark />
        <nav className="flex items-center gap-1 text-sm whitespace-nowrap sm:gap-4">
          <Link href="/pricing" className="px-1.5 py-1.5 text-muted transition-colors hover:text-ink">Pricing</Link>
          <Link href="/#contact" className="hidden px-1.5 py-1.5 text-muted transition-colors hover:text-ink sm:inline">Contact</Link>
          <Link href="/login" className="px-1.5 py-1.5 text-muted transition-colors hover:text-ink">Sign in</Link>
          <Link href="/signup" className="btn rounded-full px-4 py-1.5">Sign up</Link>
        </nav>
      </div>
    </header>
  );
}

export function SiteFooter() {
  return (
    <footer className="mt-24 border-t border-line">
      <div className="mx-auto grid max-w-6xl gap-6 px-5 py-10 text-sm sm:grid-cols-[1fr_auto]">
        <div className="max-w-md">
          <Wordmark />
          <p className="mt-3 text-xs leading-relaxed text-muted">
            A student project. ReturnSignal supports decisions: it never refuses refunds, accuses anyone or sends messages on its own.
            Files you upload stay in your account and are read by an AI model only to sort each return by cause.
          </p>
        </div>
        <nav aria-label="Footer" className="flex gap-6 text-muted">
          <Link href="/pricing" className="transition-colors hover:text-ink">Pricing</Link>
          <Link href="/login" className="transition-colors hover:text-ink">Sign in</Link>
          <Link href="/signup" className="transition-colors hover:text-ink">Create account</Link>
          <Link href="/#contact" className="transition-colors hover:text-ink">Contact</Link>
        </nav>
      </div>
    </footer>
  );
}
