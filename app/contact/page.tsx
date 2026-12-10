import type { Metadata } from "next";
import { sendMessage } from "@/app/contact/actions";
import { SiteFooter, SiteHeader } from "@/components/site";
import { SubmitButton } from "@/components/submit-button";
import { Notice } from "@/components/ui";
import { CALENDLY_URL, CONTACT_EMAIL } from "@/lib/plans";

export const metadata: Metadata = { title: "Contact us", description: "Ask for a Pro quote, a walk-through with your own data, or help with a store connection." };

const COUNTRIES = ["United Kingdom", "United States", "Pakistan", "Canada", "Ireland", "Australia", "United Arab Emirates", "Somewhere else"];
const ORDERS = ["Under 500", "500 to 2,000", "2,000 to 10,000", "More than 10,000", "Not selling yet"];
const PLATFORMS = ["Shopify", "WooCommerce", "Amazon", "eBay", "Etsy", "Daraz", "My own website", "Several of these", "Something else"];
const TOPICS = ["A Pro quote", "A walk-through with my own data", "Connecting my store, CRM or courier", "Help with my account", "Partnership", "Something else"];

type Params = Record<string, string | undefined>;

function Field({ label, hint, children }: { label: string; hint?: string; children: React.ReactNode }) {
  return (
    <label className="block">
      <span className="label">{label}</span>
      {children}
      {hint && <span className="mt-1 block text-xs text-muted">{hint}</span>}
    </label>
  );
}

function Select({ name, options, value, placeholder }: { name: string; options: string[]; value?: string; placeholder: string }) {
  return (
    <select name={name} defaultValue={value ?? ""} className="field">
      <option value="" disabled>{placeholder}</option>
      {options.map((o) => <option key={o}>{o}</option>)}
    </select>
  );
}

export default async function Contact({ searchParams }: { searchParams: Promise<Params> }) {
  const p = await searchParams;
  const sent = p.sent === "1";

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
            {sent ? (
              <div className="panel p-8">
                <h2 className="text-2xl font-semibold tracking-tight">Message sent. Thank you.</h2>
                <p className="mt-3 text-muted">We will reply to your email within one working day.{p.call === "1" && " You asked for a call, so you can also pick a time now."}</p>
                <div className="mt-6 flex flex-wrap gap-3">
                  <a href={CALENDLY_URL} target="_blank" rel="noopener noreferrer" className={p.call === "1" ? "btn" : "btn-quiet"}>Pick a time for a call</a>
                  <a href="/" className="btn-quiet">Back to the home page</a>
                </div>
              </div>
            ) : (
              <form action={sendMessage} className="panel grid gap-5 p-6 sm:p-8">
                {p.error && <Notice tone="danger">{p.error}</Notice>}
                <div className="grid gap-5 sm:grid-cols-2">
                  <Field label="Your name"><input name="name" required maxLength={120} autoComplete="name" placeholder="Sarah Ahmed" defaultValue={p.name} className="field" /></Field>
                  <Field label="Work email"><input name="email" type="email" required maxLength={200} autoComplete="email" placeholder="sarah@yourshop.com" defaultValue={p.email} className="field" /></Field>
                  <Field label="Shop or company"><input name="company" maxLength={120} autoComplete="organization" placeholder="Northwind Apparel" defaultValue={p.company} className="field" /></Field>
                  <Field label="Store website"><input name="website" maxLength={200} inputMode="url" placeholder="yourshop.com" defaultValue={p.website} className="field" /></Field>
                  <Field label="Where you are based"><Select name="country" options={COUNTRIES} value={p.country} placeholder="Choose a country" /></Field>
                  <Field label="Orders a month"><Select name="orders" options={ORDERS} value={p.orders} placeholder="Choose a range" /></Field>
                  <Field label="Where you sell"><Select name="platform" options={PLATFORMS} value={p.platform} placeholder="Choose a platform" /></Field>
                  <Field label="What you need"><Select name="topic" options={TOPICS} value={p.topic ?? (p.quote ? "A Pro quote" : undefined)} placeholder="Choose a topic" /></Field>
                </div>
                <Field label="Your message" hint="The more we know, the more useful our first reply will be.">
                  <textarea name="message" required minLength={10} maxLength={4000} rows={6} className="field resize-y"
                    placeholder="What would you like to fix first? For example: too many returns marked damaged from one courier, or we cannot see profit per product across our Shopify and Amazon stores." />
                </Field>
                <fieldset>
                  <legend className="label">How should we reply?</legend>
                  <div className="flex flex-wrap gap-5 text-sm">
                    <label className="inline-flex items-center gap-2"><input type="radio" name="reply_by" value="email" defaultChecked={p.reply_by !== "call"} className="accent-[var(--color-accent)]" />By email</label>
                    <label className="inline-flex items-center gap-2"><input type="radio" name="reply_by" value="call" defaultChecked={p.reply_by === "call"} className="accent-[var(--color-accent)]" />Set up a call</label>
                  </div>
                </fieldset>
                <input type="text" name="company_site" tabIndex={-1} autoComplete="off" aria-hidden className="hidden" />
                <div className="flex flex-wrap items-center gap-4 border-t border-line pt-5">
                  <SubmitButton pending="Sending…">Send message</SubmitButton>
                  <span className="text-xs text-muted">We reply within one working day.</span>
                </div>
              </form>
            )}
          </div>
        </div>
      </main>
      <SiteFooter />
    </>
  );
}
