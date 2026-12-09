"use client";

import { useEffect, useRef, useState } from "react";
import { FxLabel } from "@/components/landing/fx";
import { CALENDLY_URL, CONTACT_EMAIL } from "@/lib/plans";

const EMBED_OPTIONS = "hide_gdpr_banner=1&embed_type=Inline";

/** Email, or book a 30-minute call in a Calendly window without leaving the page. */
export function Contact() {
  const [open, setOpen] = useState(false);
  const [copied, setCopied] = useState(false);
  const [src, setSrc] = useState("");
  const dialog = useRef<HTMLDialogElement>(null);

  useEffect(() => { setSrc(`${CALENDLY_URL}?${EMBED_OPTIONS}&embed_domain=${encodeURIComponent(window.location.host)}`); }, []);
  useEffect(() => {
    const d = dialog.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);

  const copy = async () => {
    try { await navigator.clipboard.writeText(CONTACT_EMAIL); setCopied(true); setTimeout(() => setCopied(false), 1800); } catch { /* the email link still works */ }
  };

  return (
    <>
      <div className="flex flex-wrap items-center gap-3">
        <button type="button" onClick={() => setOpen(true)} className="scene-btn btn-fx"><FxLabel>Book a 30-minute call</FxLabel></button>
        <a href={`mailto:${CONTACT_EMAIL}?subject=${encodeURIComponent("ReturnSignal")}`} className="scene-btn-quiet btn-fx"><FxLabel>Email us</FxLabel></a>
      </div>
      <p className="scene-muted mt-6 text-sm">
        {CONTACT_EMAIL}
        <button type="button" onClick={copy} className="ml-3 underline underline-offset-4 hover:no-underline" aria-live="polite">{copied ? "Copied" : "Copy"}</button>
      </p>

      <dialog ref={dialog} onClose={() => setOpen(false)} onClick={(e) => { if (e.target === dialog.current) setOpen(false); }}
        className="m-auto w-[min(960px,94vw)] overflow-hidden rounded-2xl border border-line-strong bg-surface p-0 text-ink backdrop:bg-black/70 backdrop:backdrop-blur-sm">
        <div className="flex items-center justify-between gap-3 border-b border-line px-5 py-3">
          <span className="text-sm font-medium">Book a 30-minute call on Google Meet</span>
          <div className="flex items-center gap-4 text-sm">
            <a href={CALENDLY_URL} target="_blank" rel="noopener noreferrer" className="text-muted hover:text-ink">Open in Calendly</a>
            <button type="button" onClick={() => setOpen(false)} className="text-muted hover:text-ink" aria-label="Close">Close</button>
          </div>
        </div>
        {open && src && <iframe title="Book a 30-minute call with ReturnSignal" src={src} className="h-[min(720px,80vh)] w-full bg-white" />}
      </dialog>
    </>
  );
}
