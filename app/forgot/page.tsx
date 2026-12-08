import type { Metadata } from "next";
import Link from "next/link";
import { sendResetCode } from "@/app/auth-actions";
import { AuthShell } from "@/components/auth-shell";
import { SubmitButton } from "@/components/submit-button";

export const metadata: Metadata = { title: "Reset your password" };

export default async function Forgot({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  return (
    <AuthShell title="Reset your password" lede="Enter your email and we will send you a code to set a new password." params={await searchParams}
      footer={<Link href="/login" className="link">Back to sign in</Link>}>
      <form action={sendResetCode} className="panel grid gap-4 p-6">
        <label><span className="label">Email</span><input className="field" type="email" name="email" autoComplete="email" required /></label>
        <SubmitButton pending="Sending…">Send reset code</SubmitButton>
      </form>
    </AuthShell>
  );
}
