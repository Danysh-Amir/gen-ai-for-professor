"use client";

import { useActionState } from "react";
import { type ContactState, sendMessage } from "@/app/contact/actions";
import { SubmitButton } from "@/components/submit-button";

const COUNTRIES = ["United Kingdom", "United States", "Pakistan", "Canada", "Ireland", "Australia", "United Arab Emirates", "Somewhere else"];
const ORDERS = ["Under 500", "500 to 2,000", "2,000 to 10,000", "More than 10,000", "Not selling yet"];
const PLATFORMS = ["Shopify", "WooCommerce", "Amazon", "eBay", "Etsy", "Daraz", "My own website", "Several of these", "Something else"];
const TOPICS = ["A Pro quote", "A walk-through with my own data", "Connecting my store, CRM or courier", "Help with my account", "Partnership", "Something else"];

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

export function ContactForm({ calendly, quote }: { calendly: string; quote?: boolean }) {
  const [state, action] = useActionState<ContactState, FormData>(sendMessage, { status: "idle", tries: 0 });
  const v = state.values;

  if (state.status === "sent") {
    return (
      <div className="panel p-8" role="status">
        <h2 className="text-2xl font-semibold tracking-tight">Message sent. Thank you.</h2>
        <p className="mt-3 text-muted">We will reply to your email within one working day.{v?.reply_by === "call" && " You asked for a call, so you can also pick a time now."}</p>
        <div className="mt-6 flex flex-wrap gap-3">
          <a href={calendly} target="_blank" rel="noopener noreferrer" className={v?.reply_by === "call" ? "btn" : "btn-quiet"}>Pick a time for a call</a>
          <a href="/" className="btn-quiet">Back to the home page</a>
        </div>
      </div>
    );
  }

  return (
    // The key redraws the fields with what was sent, so nothing typed is lost when there is a problem.
    <form action={action} key={state.tries} className="panel grid gap-5 p-6 sm:p-8">
      {state.error && <div role="alert" className="rounded-xl border border-danger/30 bg-danger-soft px-4 py-3 text-sm text-danger">{state.error}</div>}
      <div className="grid gap-5 sm:grid-cols-2">
        <Field label="Your name"><input name="name" required maxLength={120} autoComplete="name" placeholder="Sarah Ahmed" defaultValue={v?.name} className="field" /></Field>
        <Field label="Work email"><input name="email" type="email" required maxLength={200} autoComplete="email" placeholder="sarah@yourshop.com" defaultValue={v?.email} className="field" /></Field>
        <Field label="Shop or company"><input name="company" maxLength={120} autoComplete="organization" placeholder="Northwind Apparel" defaultValue={v?.company} className="field" /></Field>
        <Field label="Store website"><input name="website" maxLength={200} inputMode="url" placeholder="yourshop.com" defaultValue={v?.website} className="field" /></Field>
        <Field label="Where you are based"><Select name="country" options={COUNTRIES} value={v?.country} placeholder="Choose a country" /></Field>
        <Field label="Orders a month"><Select name="orders" options={ORDERS} value={v?.orders} placeholder="Choose a range" /></Field>
        <Field label="Where you sell"><Select name="platform" options={PLATFORMS} value={v?.platform} placeholder="Choose a platform" /></Field>
        <Field label="What you need"><Select name="topic" options={TOPICS} value={v?.topic || (quote ? "A Pro quote" : undefined)} placeholder="Choose a topic" /></Field>
      </div>
      <Field label="Your message" hint="The more we know, the more useful our first reply will be.">
        <textarea name="message" required minLength={10} maxLength={4000} rows={6} className="field resize-y" defaultValue={v?.message}
          placeholder="What would you like to fix first? For example: too many returns marked damaged from one courier, or we cannot see profit per product across our Shopify and Amazon stores." />
      </Field>
      <fieldset>
        <legend className="label">How should we reply?</legend>
        <div className="flex flex-wrap gap-5 text-sm">
          <label className="inline-flex items-center gap-2"><input type="radio" name="reply_by" value="email" defaultChecked={v?.reply_by !== "call"} className="accent-[var(--color-accent)]" />By email</label>
          <label className="inline-flex items-center gap-2"><input type="radio" name="reply_by" value="call" defaultChecked={v?.reply_by === "call"} className="accent-[var(--color-accent)]" />Set up a call</label>
        </div>
      </fieldset>
      <input type="text" name="company_site" tabIndex={-1} autoComplete="off" aria-hidden className="hidden" />
      <div className="flex flex-wrap items-center gap-4 border-t border-line pt-5">
        <SubmitButton pending="Sending…">Send message</SubmitButton>
        <span className="text-xs text-muted">We reply within one working day.</span>
      </div>
    </form>
  );
}
