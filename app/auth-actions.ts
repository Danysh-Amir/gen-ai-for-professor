"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { EMAIL_CODES_ENABLED } from "@/lib/auth-config";
import { flash } from "@/lib/flash";
import { passwordProblem } from "@/lib/password";
import { db } from "@/lib/supabase";

const back = (page: string, message: string, kind = "error") => redirect(`/${page}?${kind}=${encodeURIComponent(message)}`);

/** Sign-in and sign-up problems are shown from a cookie, so the address cannot carry made-up text. */
const fail = (page: string, message: string) => flash(page, message, "error");

// Signing in only checks that something was typed: older accounts may predate the current password rules.
const credentials = z.object({
  email: z.string().trim().email("Enter a valid email address."),
  password: z.string().min(1, "Enter your password."),
});

const UNCONFIRMED = "Confirm your email first: we have sent a new code to it.";
const TOO_MANY = "Too many attempts. Wait a minute and try again.";
const TOO_MANY_EMAILS = "We are sending a lot of emails right now. Wait a few minutes and try again.";
const isRateLimit = (e: { message?: string; status?: number; code?: string }) =>
  e.status === 429 || /rate limit|too many/i.test(e.message ?? "") || /rate_limit/.test(e.code ?? "");

const safeNext = (value: FormDataEntryValue | null) =>
  typeof value === "string" && /^\/(app|admin)(\/|$)/.test(value) ? value : "/app";

export async function signIn(form: FormData) {
  const parsed = credentials.safeParse(Object.fromEntries(form));
  if (!parsed.success) return fail("/login", parsed.error.issues[0].message);
  const supabase = await db();
  const { error } = await supabase.auth.signInWithPassword(parsed.data).catch(() => ({ error: { message: "unreachable" } }));
  if (error) {
    // Supabase only says the email is unconfirmed after the password matched, so this reveals nothing to a stranger.
    const code = (error as { code?: string }).code;
    if (code === "email_not_confirmed" || /not confirmed/i.test(error.message)) {
      if (EMAIL_CODES_ENABLED) await supabase.auth.resend({ type: "signup", email: parsed.data.email }).catch(() => null);
      redirect(`${withEmail("verify", parsed.data.email, "&mode=signup")}&notice=${encodeURIComponent(UNCONFIRMED)}`);
    }
    if (isRateLimit(error)) return fail("/login", TOO_MANY);
    return fail("/login", error.message === "Invalid login credentials"
      ? "That email and password do not match."
      : "Sign-in failed. Please try again in a moment.");
  }
  redirect(safeNext(form.get("next")));
}

export async function signUp(form: FormData) {
  const parsed = credentials.safeParse(Object.fromEntries(form));
  if (!parsed.success) return fail("/signup", parsed.error.issues[0].message);
  const weak = passwordProblem(parsed.data.password);
  if (weak) return fail("/signup", weak);
  const company = String(form.get("company") ?? "").trim().slice(0, 80);
  const supabase = await db();
  const result = await supabase.auth.signUp({ ...parsed.data, options: { data: { company } } }).catch(() => null);
  if (!result) return fail("/signup", "Sign-up failed. Please try again in a moment.");
  if (result.error) {
    if (isRateLimit(result.error)) return fail("/signup", TOO_MANY_EMAILS);
    if (/already registered|already exists/i.test(result.error.message)) return fail("/signup", "That email already has an account. Sign in instead, or reset the password.");
    return fail("/signup", "Sign-up failed. Check the details and try again.");
  }
  if (!result.data.session) redirect(`/verify?mode=signup&email=${encodeURIComponent(parsed.data.email)}`);
  redirect("/app/onboarding");
}

export async function signOut() {
  const supabase = await db();
  await supabase.auth.signOut();
  redirect("/");
}

// Email codes ---------------------------------------------------------------
// Supabase sends the codes and keeps every account (email plus a hashed password) in auth.users.
// Messages never say whether an email has an account, so the forms cannot be used to probe for users.

const emailOnly = z.object({ email: z.string().trim().email("Enter a valid email address.") });
const codeShape = z.string().trim().regex(/^\d{6,8}$/, "Enter the code from the email: 6 to 8 digits.");
const withEmail = (page: string, email: string, extra = "") => `/${page}?email=${encodeURIComponent(email)}${extra}`;

export async function sendLoginCode(form: FormData) {
  if (!EMAIL_CODES_ENABLED) redirect("/login");
  const parsed = emailOnly.safeParse(Object.fromEntries(form));
  if (!parsed.success) return back("login/code", parsed.error.issues[0].message);
  const supabase = await db();
  await supabase.auth.signInWithOtp({ email: parsed.data.email, options: { shouldCreateUser: false } }).catch(() => null);
  redirect(withEmail("verify", parsed.data.email, "&mode=login"));
}

export async function verifyCode(form: FormData) {
  const email = String(form.get("email") ?? "").trim();
  const mode = form.get("mode") === "signup" ? "signup" : "login";
  const retry = withEmail("verify", email, `&mode=${mode}`);
  const code = codeShape.safeParse(form.get("code"));
  if (!code.success) redirect(`${retry}&error=${encodeURIComponent(code.error.issues[0].message)}`);
  const supabase = await db();
  const { error } = await supabase.auth.verifyOtp({ email, token: code.data, type: mode === "signup" ? "signup" : "email" })
    .catch(() => ({ error: { message: "unreachable" } }));
  if (error) redirect(`${retry}&error=${encodeURIComponent("That code is wrong or has expired. Check the latest email, or send a new code.")}`);
  redirect(mode === "signup" ? "/app/onboarding" : "/app");
}

export async function resendCode(form: FormData) {
  if (!EMAIL_CODES_ENABLED) redirect("/login");
  const email = String(form.get("email") ?? "").trim();
  const mode = form.get("mode") === "signup" ? "signup" : "login";
  const supabase = await db();
  if (mode === "signup") await supabase.auth.resend({ type: "signup", email }).catch(() => null);
  else await supabase.auth.signInWithOtp({ email, options: { shouldCreateUser: false } }).catch(() => null);
  redirect(`${withEmail("verify", email, `&mode=${mode}`)}&notice=${encodeURIComponent("If that email has an account, a new code is on its way.")}`);
}

export async function sendResetCode(form: FormData) {
  if (!EMAIL_CODES_ENABLED) redirect("/login");
  const parsed = emailOnly.safeParse(Object.fromEntries(form));
  if (!parsed.success) return back("forgot", parsed.error.issues[0].message);
  const supabase = await db();
  await supabase.auth.resetPasswordForEmail(parsed.data.email).catch(() => null);
  redirect(withEmail("reset", parsed.data.email));
}

const resetShape = z.object({
  email: z.string().trim().email("Enter a valid email address."),
  code: codeShape,
  password: z.string().min(8, "The new password needs at least 8 characters."),
  confirm: z.string(),
}).refine((v) => v.password === v.confirm, { message: "The two passwords do not match.", path: ["confirm"] });

export async function resetPassword(form: FormData) {
  const email = String(form.get("email") ?? "").trim();
  const retry = (message: string) => redirect(`${withEmail("reset", email)}&error=${encodeURIComponent(message)}`);
  const parsed = resetShape.safeParse(Object.fromEntries(form));
  if (!parsed.success) return retry(parsed.error.issues[0].message);
  const weak = passwordProblem(parsed.data.password);
  if (weak) return retry(weak);
  const supabase = await db();
  const verified = await supabase.auth.verifyOtp({ email: parsed.data.email, token: parsed.data.code, type: "recovery" })
    .catch(() => ({ error: { message: "unreachable" } }));
  if (verified.error) return retry("That code is wrong or has expired. Send a new one and use the latest email.");
  const { error } = await supabase.auth.updateUser({ password: parsed.data.password }).catch(() => ({ error: { message: "unreachable" } }));
  if (error) return retry("The code worked but the new password could not be saved. Try a different password.");
  redirect(`/app?notice=${encodeURIComponent("Your password was changed.")}`);
}
