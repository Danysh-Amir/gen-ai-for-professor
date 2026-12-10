import type { Metadata } from "next";
import Link from "next/link";
import { LegalPage, Section } from "@/components/legal-page";

export const metadata: Metadata = { title: "AI and your data", description: "Exactly what the AI model sees at each step, what it never sees, and what stays with you." };

const STEPS = [
  { step: "Reading a new file", sees: "Column names and the first few rows, to work out which column is which", writes: "A suggested match for each column, which you can change" },
  { step: "Sorting returns", sees: "Each return's reason and notes, with its record number", writes: "A cause, how sure it is, and a short reason. Unsure ones go to your review queue" },
  { step: "Explaining a finding", sees: "The finding's figures and a few example reasons", writes: "Two or three sentences, marked as not verified" },
  { step: "Investigating a finding", sees: "Up to 30 matching returns: order number, product, vendor, courier, date, refund, reason and notes", writes: "A report and a draft message that waits for your approval" },
  { step: "Weekly summary", sees: "Counts and totals for the week, top causes and open findings", writes: "A short summary in your report language" },
];

export default function AiAndData() {
  return (
    <LegalPage eyebrow="Trust" title="AI and your data" updated="11 December 2026"
      lede="ReturnSignal uses an AI model for a few specific steps. This page lists what the model sees at each one, what it never sees, and what stays under your control.">
      <Section title="What the model sees, step by step">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[34rem] text-left text-sm">
            <thead><tr className="border-b border-line text-ink"><th className="py-2 pr-4 font-medium">Step</th><th className="py-2 pr-4 font-medium">What it sees</th><th className="py-2 font-medium">What it writes</th></tr></thead>
            <tbody>
              {STEPS.map((s) => (
                <tr key={s.step} className="border-b border-line/60 align-top">
                  <td className="py-3 pr-4 text-ink">{s.step}</td><td className="py-3 pr-4">{s.sees}</td><td className="py-3">{s.writes}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Section>
      <Section title="What it never sees">
        <ul>
          <li>Your password, payment details or account settings.</li>
          <li>Customer columns when sorting returns. A customer reference reaches the model only in the few sample rows used to recognise columns when a file is first read, and in the title of a repeat-claims finding about that customer when you explain or investigate it.</li>
          <li>Other shops&apos; data. Each request carries one shop&apos;s records only.</li>
        </ul>
      </Section>
      <Section title="Who runs the model">
        <p>The model is DeepSeek, called through its API by our n8n workflows. It handles each request and returns an answer; we keep a record of when it ran, how many records it handled and what it cost, not the text it read or wrote. The text the model writes for you, such as causes, reports and drafts, is saved in your account so you can review it.</p>
      </Section>
      <Section title="You stay in charge">
        <ul>
          <li>Anything the model is unsure about goes to your review queue, and your decision always wins.</li>
          <li>Text in your files that tries to give the model orders is ignored and flagged for you.</li>
          <li>Draft messages are never sent. You approve, edit or reject them and send them yourself.</li>
          <li>Profit, stock and cash figures are worked out by fixed rules, not by the model.</li>
        </ul>
      </Section>
      <Section title="More detail">
        <p>Our <Link href="/privacy" className="link">privacy policy</Link> covers what we collect and how to have it deleted, and the <Link href="/terms" className="link">terms</Link> cover how AI output should be used.</p>
      </Section>
    </LegalPage>
  );
}
