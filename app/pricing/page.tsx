import type { Metadata } from "next";
import { PricingTable } from "@/components/pricing-table";
import { SiteFooter, SiteHeader } from "@/components/site";

export const metadata: Metadata = { title: "Pricing" };

const FAQ = [
  ["What counts as a record?", "One return row imported into your account. Re-uploading a row you already imported does not count again."],
  ["When does the limit reset?", "On the 1st of each month."],
  ["How big can one file be?", "Up to 30,000 rows and 4 MB, on every plan. A file that size is sorted in about 6 minutes. Bigger exports go in as several files, for example one per month, up to your plan's monthly records."],
  ["What happens at the limit?", "New returns files are blocked until the month resets or you upgrade."],
  ["Can I change plans later?", "Yes. Upgrade, move down or go back to Trial any time from Plan and settings. Changes apply straight away."],
  ["Does the sample file use my records?", "No. Your first sample upload is free on every plan."],
  ["Can it connect to my store or CRM?", "Every plan takes CSV and Excel exports from any store, marketplace or courier today. Live connections to Shopify, WooCommerce, marketplaces and CRMs are in development; Growth and Pro customers get them first, and can tell us which one to build next."],
  ["How do I pay?", "Starter and Growth start as soon as you choose them. We email an invoice for the month, which you can pay by card or bank transfer within 14 days. Cancel before paying and you are not charged."],
  ["How much is Pro?", "Pro has no fixed price. Book a meeting, we look at your catalogue size, stores and data sources, and send a plan priced for you. Once you accept the quote, we switch your account to Pro and invoice the agreed price each month."],
];

export default function Pricing() {
  return (
    <>
      <SiteHeader />
      <main className="mx-auto max-w-6xl px-5 py-16 sm:py-20">
        <p className="eyebrow">Pricing</p>
        <h1 className="glow-hover mt-3 max-w-2xl text-4xl font-semibold tracking-[-0.03em] sm:text-5xl">Pay for the records you import. <span className="text-muted">Start free.</span></h1>
        <div className="mt-12"><PricingTable /></div>
        <section className="mx-auto mt-20 max-w-4xl">
          <h2 className="text-xl font-semibold tracking-tight">Questions</h2>
          <dl className="mt-6 divide-y divide-line border-y border-line">
            {FAQ.map(([q, a]) => (
              <div key={q} className="grid gap-1 py-5 sm:grid-cols-[16rem_1fr] sm:gap-6">
                <dt className="text-sm font-medium">{q}</dt>
                <dd className="text-sm text-muted">{a}</dd>
              </div>
            ))}
          </dl>
        </section>
      </main>
      <SiteFooter />
    </>
  );
}
