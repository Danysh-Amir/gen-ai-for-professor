import "server-only";
import { redirect } from "next/navigation";
import { cache } from "react";
import { setCurrency, setMarket } from "./format";
import { db } from "./supabase";

export type Profile = {
  id: string;
  email: string;
  company: string | null;
  plan: "trial" | "starter" | "growth" | "enterprise";
  role: "customer" | "owner";
  monitoring_enabled: boolean;
  onboarded_at: string | null;
  report_language?: string;
  market?: string;
  currency?: string;
};

export const requireUser = cache(async () => {
  const supabase = await db();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login");
  const { data: profile, error } = await supabase.from("profiles").select("*").eq("id", user.id).single();
  if (error || !profile) throw new Error("Your account profile could not be loaded.");
  setCurrency(profile.currency);
  setMarket(profile.market);
  return { supabase, profile: profile as Profile };
});

export async function requireOwner() {
  const session = await requireUser();
  if (session.profile.role !== "owner") redirect("/app");
  return session;
}

export type Usage = { plan: string; label: string; limit: number; used: number; price: number; resets: string };
