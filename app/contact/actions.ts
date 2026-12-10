"use server";

import { redirect } from "next/navigation";
import { db } from "@/lib/supabase";

const text = (form: FormData, key: string, max: number) => String(form.get(key) ?? "").trim().slice(0, max);

export async function sendMessage(form: FormData) {
  // Bots fill every field, people never see this one.
  if (text(form, "company_site", 200)) redirect("/contact?sent=1");

  const message = {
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
  const back = (error: string) => {
    const keep = new URLSearchParams({ error, ...Object.fromEntries(Object.entries(message).filter(([k]) => k !== "message")) });
    redirect(`/contact?${keep}#form`);
  };
  if (!message.name) back("Tell us your name.");
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(message.email)) back("Enter an email address we can reply to.");
  if (message.message.length < 10) back("Write a few words about what you need, so we can prepare.");

  const supabase = await db();
  const { error } = await supabase.rpc("submit_contact", { p: message });
  if (error) back(error.message.includes("Too many") ? error.message : "Your message could not be sent. Please try again, or email us directly.");
  redirect(`/contact?sent=1${message.reply_by === "call" ? "&call=1" : ""}`);
}
