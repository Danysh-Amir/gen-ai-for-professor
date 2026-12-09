import type { Metadata } from "next";
import Link from "next/link";
import { EMAIL_CODES_ENABLED, EMAIL_PAUSED_MESSAGE } from "@/lib/auth-config";
import { sendResetCode } from "@/app/auth-actions";
import { AuthShell } from "@/components/auth-shell";
import { SubmitButton } from "@/components/submit-button";

export const metadata: Metadata = { title: "Reset your password" };

export default async function Forgot({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  return (
    <AuthShell title="Reset your password" lede="Enter your email and we will send you a code to set a new password." params={await searchParams}
      footer={<Link href="/login" className="link">Back to sign in</Link>}>
      {!EMAIL_CODES_ENABLED ? <p role="status" className="rounded-xl border border-warn/30 bg-warn-soft px-4 py-3 text-sm text-warn">{EMAIL_PAUSED_MESSAGE}</p> : (
      <form action={sendResetCode} className="panel grid gap-4 p-6">
        <label><span className="label">Email</span><input className="field" type="email" name="email" autoComplete="email" required /></label>
        <SubmitButton pending="Sending…">Send reset code</SubmitButton>
      </form>
      )}
    </AuthShell>
  );
}
