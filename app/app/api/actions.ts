"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { flash } from "@/lib/flash";
import { requireUser } from "@/lib/session";

export async function createKey(form: FormData) {
  const { supabase } = await requireUser();
  const { data, error } = await supabase.rpc("api_key_create", { p_name: String(form.get("name") ?? "") });
  if (error) return flash("/app/api", error.message, "error");
  // Shown once on the next page, from a short-lived server-only cookie; only the hash is stored.
  (await cookies()).set("rs_new_key", String(data), { httpOnly: true, secure: true, sameSite: "strict", path: "/app/api", maxAge: 60 });
  redirect("/app/api?created=1");
}

export async function revokeKey(form: FormData) {
  const { supabase } = await requireUser();
  await supabase.rpc("api_key_revoke", { p_id: String(form.get("id")) });
  return flash("/app/api", "Key revoked. Anything using it stops working straight away.");
}
