import type { Metadata } from "next";
import Link from "next/link";
import { resetPassword } from "@/app/auth-actions";
import { AuthShell, CodeInput } from "@/components/auth-shell";
import { SubmitButton } from "@/components/submit-button";

export const metadata: Metadata = { title: "Set a new password" };

export default async function Reset({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const params = await searchParams;
  const email = params.email ?? "";
  return (
    <AuthShell title="Set a new password" lede={`If ${email || "that email"} has an account, a reset code is on its way.`} params={params}
      footer={<Link href="/forgot" className="link">Send a new code</Link>}>
      <form action={resetPassword} className="panel grid gap-4 p-6">
        <input type="hidden" name="email" value={email} />
        <CodeInput />
        <label><span className="label">New password</span><input className="field" type="password" name="password" autoComplete="new-password" minLength={8} required /></label>
        <label><span className="label">Repeat new password</span><input className="field" type="password" name="confirm" autoComplete="new-password" minLength={8} required /></label>
        <SubmitButton pending="Saving…">Save new password</SubmitButton>
      </form>
    </AuthShell>
  );
}
