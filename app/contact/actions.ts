"use server";

import { db } from "@/lib/supabase";

const text = (form: FormData, key: string, max: number) => String(form.get(key) ?? "").trim().slice(0, max);

export type ContactValues = {
  name: string; email: string; company: string; website: string; country: string; orders: string;
  platform: string; topic: string; reply_by: "email" | "call"; message: string;
};
export type ContactState = { status: "idle" | "error" | "sent"; error?: string; values?: ContactValues; tries: number };

// The form stays on the page: problems come back with everything the visitor typed, and nothing
// they wrote is put in the address bar.
export async function sendMessage(previous: ContactState, form: FormData): Promise<ContactState> {
  const tries = previous.tries + 1;
  const values: ContactValues = {
    name: text(form, "name", 120),
    email: text(form, "email", 200).toLowerCase(),
    company: text(form, "company", 120),
    website: text(form, "website", 200),
    country: text(form, "country", 60),
    orders: text(form, "orders", 40),
    platform: text(form, "platform", 60),
    topic: text(form, "topic", 60),
    reply_by: form.get("reply_by") === "call" ? "call" : "email",
    message: text(form, "message", 4000),
  };
  // Bots fill every field; people never see this one.
  if (text(form, "company_site", 200)) return { status: "sent", values, tries };

  const fail = (error: string): ContactState => ({ status: "error", error, values, tries });
  if (!values.name) return fail("Tell us your name.");
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(values.email)) return fail("Enter an email address we can reply to.");
  if (values.message.length < 10) return fail("Write a few words about what you need, so we can prepare.");

  const supabase = await db();
  const { error } = await supabase.rpc("submit_contact", { p: values });
  if (error) return fail(error.message.includes("Too many") ? error.message : "Your message could not be sent. Please try again, or email us directly.");
  return { status: "sent", values, tries };
}
