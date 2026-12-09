import type { Metadata } from "next";
import Link from "next/link";
import { EMAIL_CODES_ENABLED, EMAIL_PAUSED_MESSAGE } from "@/lib/auth-config";
import { sendLoginCode } from "@/app/auth-actions";
import { AuthShell } from "@/components/auth-shell";
import { SubmitButton } from "@/components/submit-button";

export const metadata: Metadata = { title: "Sign in with a code" };

export default async function LoginCode({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  return (
    <AuthShell title="Sign in with a code" lede="We email you a one-time code. No password needed." params={await searchParams}
      footer={<Link href="/login" className="link">Use your password instead</Link>}>
      {!EMAIL_CODES_ENABLED ? <p role="status" className="rounded-xl border border-warn/30 bg-warn-soft px-4 py-3 text-sm text-warn">{EMAIL_PAUSED_MESSAGE}</p> : (
      <form action={sendLoginCode} className="panel grid gap-4 p-6">
        <label><span className="label">Email</span><input className="field" type="email" name="email" autoComplete="email" required /></label>
        <SubmitButton pending="Sending…">Send code</SubmitButton>
      </form>
      )}
    </AuthShell>
  );
}
