import type { Metadata } from "next";
import Link from "next/link";
import { LegalPage, Section } from "@/components/legal-page";
import { CONTACT_EMAIL } from "@/lib/plans";

export const metadata: Metadata = { title: "Terms of service", description: "The terms for using ReturnSignal: plans, your data, AI output and responsibilities." };

export default function Terms() {
  return (
    <LegalPage eyebrow="Terms" title="Terms of service" updated="11 December 2026"
      lede="These terms cover your use of ReturnSignal. By creating an account you agree to them. They are written to be read; if anything is unclear, ask us before you rely on it.">
      <Section title="The service">
        <p>ReturnSignal reads the sales and returns data you give it and shows profit, stock, cash on delivery and return patterns, with AI help to sort returns and draft messages. It does not change anything in your store, contact your customers, vendors or couriers, or issue refunds. Nothing is sent on your behalf.</p>
      </Section>
      <Section title="Your account">
        <p>Keep your sign-in details private and tell us straight away if you think someone else has used your account. You are responsible for what happens under it.</p>
      </Section>
      <Section title="Plans and payment">
        <p>Plans are described on the <Link href="/pricing" className="link">pricing page</Link> and are limited by the number of return records you import each month. You can upgrade, downgrade or cancel at any time from Plan and settings; a change applies from the next billing month. Pro is priced by quote after a call with us.</p>
      </Section>
      <Section title="Your data">
        <p>You own the data you upload and enter. You give us permission to store and process it only to provide the service to you, as described in our <Link href="/privacy" className="link">privacy policy</Link>. You must have the right to share it with us, including any customer details it contains.</p>
      </Section>
      <Section title="AI output">
        <p>Sorted causes, explanations, investigation reports and draft messages are produced by an AI model and can be wrong. They are marked as AI output in the app. Check them before you act; review decisions and approvals are yours. Findings show patterns in the data you provided, not proof that anyone is at fault.</p>
      </Section>
      <Section title="Acceptable use">
        <ul>
          <li>Do not upload data you have no right to use, or files built to attack or overload the service.</li>
          <li>Do not try to reach another shop&apos;s data, or get around plan limits.</li>
          <li>Do not use drafts or findings to harass customers, vendors or couriers.</li>
        </ul>
      </Section>
      <Section title="Availability and liability">
        <p>We work to keep the service running and your data safe, but cannot promise it will always be available or error-free. Business decisions you make using ReturnSignal are your own. To the extent the law allows, our liability is limited to the amount you paid us in the three months before the claim.</p>
      </Section>
      <Section title="Ending your account">
        <p>You can close your account at any time by emailing <a href={`mailto:${CONTACT_EMAIL}`} className="link">{CONTACT_EMAIL}</a>. We may suspend an account that breaks these terms, and will tell you why.</p>
      </Section>
      <Section title="Changes to these terms">
        <p>We will tell you in the app before a change to these terms takes effect. If you keep using the service after that, the new terms apply.</p>
      </Section>
    </LegalPage>
  );
}
