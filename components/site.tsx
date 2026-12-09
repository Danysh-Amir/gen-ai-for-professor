import Link from "next/link";

/** The mark: a parcel with a return arrow looping around it. Spins once when the wordmark is hovered. */
export function LogoMark({ className = "h-7 w-7" }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" aria-hidden className={className}>
      <defs>
        <linearGradient id="rs-mark" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#9a9cff" />
          <stop offset="1" stopColor="#5e6ad2" />
        </linearGradient>
      </defs>
      <rect width="32" height="32" rx="9" fill="url(#rs-mark)" />
      <g className="logo-spin">
        <path d="M23.3 12.2A8 8 0 1 0 24 18.4" fill="none" stroke="#fff" strokeWidth="2.4" strokeLinecap="round" />
        <path d="M24.4 7.9v4.8h-4.8" fill="none" stroke="#fff" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
      </g>
      <path d="M12.6 14.6 16 12.8l3.4 1.8v3.8L16 20.2l-3.4-1.8z" fill="#fff" />
      <path d="M12.6 14.6 16 16.4l3.4-1.8M16 16.4v3.8" fill="none" stroke="#5e6ad2" strokeWidth=".9" strokeLinejoin="round" />
    </svg>
  );
}

export function Wordmark({ href = "/" }: { href?: string }) {
  return (
    <Link href={href} className="group inline-flex items-center gap-2.5" aria-label="ReturnSignal home">
      <LogoMark className="h-7 w-7 transition-transform duration-500 group-hover:-rotate-6 group-hover:scale-105" />
      <span className="font-display text-[17px] font-semibold tracking-[-0.03em]">ReturnSignal</span>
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
