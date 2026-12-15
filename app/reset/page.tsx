import type { Metadata } from "next";
import Link from "next/link";
import { resetPassword } from "@/app/auth-actions";
import { AuthShell, CodeInput } from "@/components/auth-shell";
import { PasswordField } from "@/components/password-field";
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
        <PasswordField label="New password" autoComplete="new-password" rules />
        <PasswordField name="confirm" label="Repeat new password" autoComplete="new-password" />
        <SubmitButton pending="Saving…">Save new password</SubmitButton>
      </form>
    </AuthShell>
  );
}
