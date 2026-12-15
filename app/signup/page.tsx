import type { Metadata } from "next";
import Link from "next/link";
import { signUp } from "@/app/auth-actions";
import { AuthShell } from "@/components/auth-shell";
import { PasswordField } from "@/components/password-field";
import { SubmitButton } from "@/components/submit-button";
import { redirectIfSignedIn } from "@/lib/session";

export const metadata: Metadata = { title: "Create account" };

export default async function Signup({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const params = await searchParams;
  await redirectIfSignedIn();
  return (
    <AuthShell title="Create your account" lede="Start on the free plan. No card needed, and your first sample file does not count towards your limit." params={params}
      footer={<>Already registered? <Link href="/login" className="link">Sign in</Link></>}>
      <form action={signUp} className="panel grid gap-4 p-6">
        <label><span className="label">Company name</span><input className="field" name="company" autoComplete="organization" maxLength={80} /></label>
        <label><span className="label">Work email</span><input className="field" type="email" name="email" autoComplete="email" required /></label>
        <PasswordField autoComplete="new-password" rules />
        <SubmitButton pending="Creating account…">Create account</SubmitButton>
        <p className="text-xs leading-relaxed text-muted">By creating an account you agree to the <Link href="/terms" className="link">terms</Link> and <Link href="/privacy" className="link">privacy policy</Link>.</p>
      </form>
    </AuthShell>
  );
}
