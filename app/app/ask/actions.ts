"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { flash } from "@/lib/flash";
import { callEngine, EngineError } from "@/lib/n8n";
import { requireUser } from "@/lib/session";

/** Records the question and hands it to n8n (G05 RS 7 Ask). The page then waits for the answer. */
export async function ask(form: FormData) {
  const { supabase, profile } = await requireUser();
  // An example button sends its own text after the typed field, so the last non-empty value wins.
  const question = form.getAll("question").map((v) => String(v).trim()).filter(Boolean).pop() ?? "";
  const { data: id, error } = await supabase.rpc("ask_create", { p_question: question });
  if (error) return flash("/app/ask", error.message.replace(/^.*?: /, ""), "error");
  try {
    await callEngine("ask", { user_id: profile.id, ask_id: id });
  } catch (e) {
    const msg = e instanceof EngineError ? e.message : "The AI service did not respond. Please try again.";
    await supabase.rpc("ask_fail", { p_id: id, p_message: msg });
    return flash(`/app/ask?id=${id}`, msg, "error");
  }
  revalidatePath("/app/ask");
  redirect(`/app/ask?id=${id}`);
}
