import type { Metadata } from "next";
import Link from "next/link";
import { LegalPage, Section } from "@/components/legal-page";
import { CONTACT_EMAIL } from "@/lib/plans";

export const metadata: Metadata = { title: "Privacy policy", description: "What ReturnSignal collects, why, who processes it and how to have it deleted." };

export default function Privacy() {
  return (
    <LegalPage eyebrow="Privacy" title="Privacy policy" updated="11 December 2026"
      lede="ReturnSignal helps online shops see what each order earns and why items come back. This page explains what we collect to do that, who helps us process it, and what you can ask us to do with it.">
      <Section title="What we collect">
        <ul>
          <li><strong>Your account:</strong> email address, a securely hashed password, your shop name, where you sell, your currency and your settings.</li>
          <li><strong>Files you upload:</strong> returns and orders exports, kept as you sent them, plus the rows we read from them: order numbers, product codes, prices, refunds, return reasons and notes, and the vendor, courier and customer references your file contains.</li>
          <li><strong>What you enter in the app:</strong> sales, products, stock, costs, review decisions, approvals and notes.</li>
          <li><strong>Contact form messages:</strong> your name, email, shop details and message, used only to reply.</li>
          <li><strong>Usage records:</strong> when an AI step ran, how many records it handled and what it cost us. Not the text it read or wrote.</li>
        </ul>
      </Section>
      <Section title="Why we use it">
        <p>To run the service you signed up for: work out profit, stock and return costs, sort returns into causes, find patterns, and draft messages for you to approve. We do not sell your data, use it for advertising, or add you to mailing lists.</p>
      </Section>
      <Section title="Customer details in your files">
        <p>Your exports may hold details about your own customers, such as a phone number or name in a customer column. You stay responsible for that data; we process it only on your instructions, to show refusal and repeat-claim patterns for your shop. Leave customer columns out of your file if you do not need those patterns.</p>
      </Section>
      <Section title="Who processes data for us">
        <ul>
          <li><strong>Supabase:</strong> database, file storage and sign-in.</li>
          <li><strong>Vercel:</strong> hosts the website.</li>
          <li><strong>n8n:</strong> runs the steps that read files and call the AI model.</li>
          <li><strong>DeepSeek:</strong> the AI model. It receives only what each step needs; <Link href="/ai-and-data" className="link">AI and your data</Link> lists exactly what.</li>
          <li><strong>Calendly:</strong> only if you book a call through it.</li>
        </ul>
      </Section>
      <Section title="Cookies">
        <p>We use only the cookies the service needs: one that keeps you signed in, and one that carries a message to the next page after you save something, which expires after two minutes. No tracking or advertising cookies.</p>
      </Section>
      <Section title="How long we keep it">
        <p>We keep your data while your account is open. When you ask us to delete your account, we delete your files, records and settings, and keep nothing that identifies your shop apart from what the law requires us to keep, such as payment records.</p>
      </Section>
      <Section title="Your choices">
        <p>You can ask for a copy of your data, ask us to correct it, or ask us to delete your account and everything in it. Email <a href={`mailto:${CONTACT_EMAIL}`} className="link">{CONTACT_EMAIL}</a> from the address on your account and we will reply within five working days. Most changes, such as editing or deleting a sale, you can also make yourself in the app, where every change is listed under Activity.</p>
      </Section>
      <Section title="Changes to this policy">
        <p>When we change this policy we update the date at the top, and tell you in the app before a change that affects how your data is used takes effect.</p>
      </Section>
    </LegalPage>
  );
}
