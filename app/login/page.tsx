import type { Metadata } from "next";
import Link from "next/link";
import { EMAIL_CODES_ENABLED } from "@/lib/auth-config";
import { signIn } from "@/app/auth-actions";
import { AuthShell } from "@/components/auth-shell";
import { PasswordField } from "@/components/password-field";
import { SubmitButton } from "@/components/submit-button";
import { redirectIfSignedIn } from "@/lib/session";

export const metadata: Metadata = { title: "Sign in" };

export default async function Login({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const params = await searchParams;
  await redirectIfSignedIn(params.next);
  return (
    <AuthShell title="Welcome back" lede="Sign in to see your sales, profit, stock and returns." params={params}
      footer={<>No account yet? <Link href="/signup" className="link">Create one</Link></>}>
      <form action={signIn} className="panel grid gap-4 p-6">
        <input type="hidden" name="next" value={params.next ?? ""} />
        <label><span className="label">Email</span><input className="field" type="email" name="email" autoComplete="email" required /></label>
        <PasswordField action={<Link href="/forgot" className="link text-xs font-normal">Forgot password?</Link>} />
        <SubmitButton pending="Signing in…">Sign in</SubmitButton>
        {EMAIL_CODES_ENABLED && (
          <>
            <div className="flex items-center gap-3 text-xs text-muted"><span className="h-px flex-1 bg-line" />or<span className="h-px flex-1 bg-line" /></div>
            <Link href="/login/code" className="btn-quiet">Email me a sign-in code</Link>
          </>
        )}
      </form>
    </AuthShell>
  );
}
