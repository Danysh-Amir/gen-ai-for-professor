import type { Metadata } from "next";
import Link from "next/link";
import { resendCode, verifyCode } from "@/app/auth-actions";
import { AuthShell, CodeInput } from "@/components/auth-shell";
import { SubmitButton } from "@/components/submit-button";

export const metadata: Metadata = { title: "Enter your code" };

export default async function Verify({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const params = await searchParams;
  const email = params.email ?? "";
  const mode = params.mode === "signup" ? "signup" : "login";
  return (
    <AuthShell
      title={mode === "signup" ? "Confirm your email" : "Check your email"}
      lede={`We sent a code to ${email || "your email"}. It works once and expires within an hour.`}
      params={params}
      footer={<Link href={mode === "signup" ? "/signup" : "/login"} className="link">Use a different email</Link>}>
      <form action={verifyCode} className="panel grid gap-4 p-6">
        <input type="hidden" name="email" value={email} />
        <input type="hidden" name="mode" value={mode} />
        <CodeInput />
        <SubmitButton pending="Checking…">{mode === "signup" ? "Confirm and continue" : "Sign in"}</SubmitButton>
      </form>
      <form action={resendCode} className="mt-3 text-center">
        <input type="hidden" name="email" value={email} />
        <input type="hidden" name="mode" value={mode} />
        <button className="text-sm text-muted transition-colors hover:text-ink">No email? Send a new code</button>
      </form>
    </AuthShell>
  );
}
