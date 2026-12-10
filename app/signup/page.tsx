import type { Metadata } from "next";
import Link from "next/link";
import { signUp } from "@/app/auth-actions";
import { SiteHeader } from "@/components/site";
import { SubmitButton } from "@/components/submit-button";
import { Flash } from "@/components/ui";

export const metadata: Metadata = { title: "Create account" };

export default async function Signup({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  return (
    <>
      <SiteHeader />
      <main className="mx-auto max-w-sm px-5 py-20">
        <h1 className="text-2xl font-semibold tracking-[-0.02em]">Create your account</h1>
        <p className="mt-1.5 mb-6 text-sm text-muted">Starts on the free plan. No card needed.</p>
        <Flash params={await searchParams} />
        <form action={signUp} className="panel grid gap-4 p-6">
          <label><span className="label">Shop or company name</span><input className="field" name="company" autoComplete="organization" maxLength={80} /></label>
          <label><span className="label">Email</span><input className="field" type="email" name="email" autoComplete="email" required /></label>
          <label><span className="label">Password</span><input className="field" type="password" name="password" autoComplete="new-password" minLength={8} required /><span className="mt-1 block text-xs text-muted">At least 8 characters.</span></label>
          <SubmitButton pending="Creating account…">Create account</SubmitButton>
          <p className="text-xs leading-relaxed text-muted">By creating an account you agree to the <Link href="/terms" className="link">terms</Link> and <Link href="/privacy" className="link">privacy policy</Link>.</p>
        </form>
        <p className="mt-5 text-center text-sm text-muted">Already registered? <Link href="/login" className="link">Sign in</Link></p>
      </main>
    </>
  );
}
