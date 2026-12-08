import type { Metadata } from "next";
import Link from "next/link";
import { signIn } from "@/app/auth-actions";
import { SiteHeader } from "@/components/site";
import { SubmitButton } from "@/components/submit-button";
import { Flash } from "@/components/ui";

export const metadata: Metadata = { title: "Sign in" };

export default async function Login({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const params = await searchParams;
  return (
    <>
      <SiteHeader />
      <main className="mx-auto max-w-sm px-5 py-20">
        <h1 className="text-2xl font-semibold tracking-[-0.02em]">Welcome back</h1>
        <p className="mt-1.5 mb-6 text-sm text-muted">Sign in to see your returns, findings and drafts.</p>
        <Flash params={params} />
        <form action={signIn} className="panel grid gap-4 p-6">
          <input type="hidden" name="next" value={params.next ?? ""} />
          <label><span className="label">Email</span><input className="field" type="email" name="email" autoComplete="email" required /></label>
          <label><span className="label">Password</span><input className="field" type="password" name="password" autoComplete="current-password" required /></label>
          <SubmitButton pending="Signing in…">Sign in</SubmitButton>
        </form>
        <p className="mt-5 text-center text-sm text-muted">No account yet? <Link href="/signup" className="link">Create one</Link></p>
      </main>
    </>
  );
}
