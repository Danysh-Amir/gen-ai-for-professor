import type { Metadata } from "next";
import { SiteFooter, SiteHeader } from "@/components/site";
import { ContactForm } from "@/components/contact-form";
import { CALENDLY_URL, CONTACT_EMAIL } from "@/lib/plans";

export const metadata: Metadata = { title: "Contact us", description: "Ask for a Pro quote, a walk-through with your own data, or help with a store connection." };

type Params = Record<string, string | undefined>;

export default async function Contact({ searchParams }: { searchParams: Promise<Params> }) {
  const p = await searchParams;

  return (
    <>
      <SiteHeader />
      <main className="mx-auto max-w-6xl px-5 py-16 sm:py-20">
        <div className="grid gap-12 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
          <div>
            <p className="eyebrow">Contact us</p>
            <h1 className="glow-hover mt-3 text-4xl font-semibold tracking-[-0.03em] sm:text-5xl">Tell us about your shop.</h1>
            <p className="mt-5 max-w-md leading-relaxed text-muted">
              Whether you want a Pro quote, a walk-through with your own files, or help connecting your store, a person reads every message and replies within one working day.
            </p>

            <div className="mt-10 grid gap-3 sm:max-w-sm">
              <a href={CALENDLY_URL} target="_blank" rel="noopener noreferrer" className="btn">Book a 30-minute call</a>
              <a href={`mailto:${CONTACT_EMAIL}`} className="btn-quiet">Email {CONTACT_EMAIL}</a>
            </div>

            <dl className="mt-12 grid gap-6 border-t border-line pt-8 text-sm">
              <div><dt className="font-medium">What happens next</dt><dd className="mt-1 text-muted">We read your message, look at your store if you shared it, and reply with answers or a time to talk.</dd></div>
              <div><dt className="font-medium">Pro quotes</dt><dd className="mt-1 text-muted">Tell us roughly how many orders you handle and where your data lives. We size the plan to that, not to a price list.</dd></div>
              <div><dt className="font-medium">Your details</dt><dd className="mt-1 text-muted">Used only to reply to you. We do not add you to a mailing list.</dd></div>
            </dl>
          </div>

          <div id="form" className="scroll-mt-24">
            <ContactForm calendly={CALENDLY_URL} quote={Boolean(p.quote)} />
          </div>
        </div>
      </main>
      <SiteFooter />
    </>
  );
}
