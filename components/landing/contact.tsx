"use client";

import { useEffect, useState } from "react";
import { CALENDLY_URL, CONTACT_EMAIL } from "@/lib/plans";

const EMBED_OPTIONS = "hide_gdpr_banner=1&hide_landing_page_details=1&background_color=0f1012&text_color=edeef0&primary_color=8b8df9&embed_type=Inline";

/** Contact options at the end of the landing page: email, or book a call on Calendly without leaving the page. */
export function Contact() {
  const [copied, setCopied] = useState(false);
  const [open, setOpen] = useState(false);
  // Calendly's inline embed needs to know which site it sits on.
  const [src, setSrc] = useState<string | null>(null);
  useEffect(() => { setSrc(`${CALENDLY_URL}?${EMBED_OPTIONS}&embed_domain=${encodeURIComponent(window.location.host)}`); }, []);
  const copy = async () => {
    try { await navigator.clipboard.writeText(CONTACT_EMAIL); setCopied(true); setTimeout(() => setCopied(false), 1800); } catch { /* the mailto link still works */ }
  };

  return (
    <section id="contact" className="mx-auto max-w-6xl scroll-mt-20 px-5 pt-24">
      <div className="grid gap-5 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
        <div data-reveal="left" className="flex flex-col">
          <h2 className="font-display text-3xl leading-tight font-semibold tracking-[-0.03em] sm:text-[2.6rem]">Talk to us</h2>
          <p className="mt-4 max-w-md leading-relaxed text-muted">
            Want Pro, a store or CRM connection, or a walk-through with your own data? Book a 30-minute call, or email us and we will reply within a working day.
          </p>

          <div className="spot panel mt-8 p-5">
            <p className="text-sm text-muted">Email</p>
            <a href={`mailto:${CONTACT_EMAIL}?subject=${encodeURIComponent("ReturnSignal")}`} className="mt-1 block font-display text-xl font-semibold tracking-[-0.02em] break-all transition-colors hover:text-accent">{CONTACT_EMAIL}</a>
            <div className="mt-4 flex flex-wrap gap-2">
              <a href={`mailto:${CONTACT_EMAIL}?subject=${encodeURIComponent("ReturnSignal")}`} className="btn-quiet rounded-full px-4 py-1.5">Write an email</a>
              <button type="button" onClick={copy} className="btn-quiet rounded-full px-4 py-1.5" aria-live="polite">{copied ? "Copied" : "Copy address"}</button>
            </div>
          </div>

          <div className="spot panel mt-4 p-5">
            <p className="text-sm text-muted">Book a meeting</p>
            <p className="mt-1 font-display text-xl font-semibold tracking-[-0.02em]">30 minutes on Google Meet</p>
            <p className="mt-1 text-sm text-muted">Pick a time that suits you. You get a calendar invite with the link.</p>
            <div className="mt-4 flex flex-wrap gap-2">
              <button type="button" onClick={() => setOpen(true)} data-magnetic className="btn rounded-full px-4 py-1.5 lg:hidden">Choose a time</button>
              <a href={CALENDLY_URL} target="_blank" rel="noopener noreferrer" className="btn-quiet rounded-full px-4 py-1.5">Open in Calendly</a>
            </div>
          </div>
        </div>

        <div data-reveal="scale" style={{ ["--d" as string]: "140ms" }} className={`${open ? "block" : "hidden"} spot overflow-hidden rounded-[24px] border border-line-strong bg-surface lg:block`}>
          <div className="flex items-center justify-between gap-3 border-b border-line px-5 py-3 text-sm">
            <span className="font-medium">Choose a time</span>
            <span className="text-xs text-muted">Times are shown in your time zone</span>
          </div>
          {src ? <iframe title="Book a 30-minute call with ReturnSignal" src={src} loading="lazy" className="h-[700px] w-full bg-surface" /> : <div className="h-[700px]" />}
        </div>
      </div>
    </section>
  );
}
