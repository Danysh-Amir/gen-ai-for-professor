"use server";

import { randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { CATEGORIES, FIELDS } from "@/lib/format";
import { callEngine, EngineError } from "@/lib/n8n";
import { planById } from "@/lib/plans";
import { requireUser, type Usage } from "@/lib/session";

// Every action re-checks the session; row level security backs it up.

type Session = Awaited<ReturnType<typeof requireUser>>;

function go(to: string, message?: string, kind: "error" | "notice" = "error"): never {
  const joined = message ? `${to}${to.includes("?") ? "&" : "?"}${kind}=${encodeURIComponent(message)}` : to;
  redirect(joined);
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Gives a background workflow a moment to record that it has started. */
async function settle(check: () => Promise<boolean>) {
  for (let i = 0; i < 8; i++) {
    if (await check()) return;
    await sleep(700);
  }
}

const explain = (error: unknown) => (error instanceof EngineError ? error.message : "Something went wrong. Please try again.");

async function overLimit({ supabase }: Session) {
  const { data } = await supabase.rpc("usage_summary");
  const usage = data as Usage | null;
  if (usage && usage.used >= usage.limit) {
    return `You have used ${usage.used} of ${usage.limit} records this month on the ${usage.label} plan. Upgrade in Settings or wait until ${usage.resets}.`;
  }
  return null;
}

async function startIntake(session: Session, uploadId: string) {
  const { supabase, profile } = session;
  const { data: upload } = await supabase.from("uploads").select("id, file_path, filename, updated_at").eq("id", uploadId).eq("user_id", profile.id).single();
  if (!upload) go("/app/uploads", "That upload was not found.");
  const signed = await supabase.storage.from("uploads").createSignedUrl(upload.file_path, 900);
  try {
    if (!signed.data) throw new EngineError("The stored file could not be opened. Please upload it again.");
    await callEngine("intake", { user_id: profile.id, upload_id: upload.id, filename: upload.filename, signed_url: signed.data.signedUrl });
  } catch (error) {
    await supabase.rpc("log_failure", { p_source: "Website: start file reading", p_message: explain(error), p_upload: upload.id });
    return;
  }
  await settle(async () => {
    const { data } = await supabase.from("uploads").select("updated_at").eq("id", upload.id).single();
    return data?.updated_at !== upload.updated_at;
  });
}

async function createUpload(session: Session, file: { name: string; bytes: ArrayBuffer | Buffer; type: string }, kind: string, sample: boolean, from: string) {
  const { supabase, profile } = session;
  const id = randomUUID();
  const name = file.name.replace(/[^\w.\-]+/g, "_").slice(-80);
  const filePath = `${profile.id}/${id}/${name}`;
  const stored = await supabase.storage.from("uploads").upload(filePath, file.bytes, { contentType: file.type });
  if (stored.error) {
    await supabase.rpc("log_failure", { p_source: "Website: store file", p_message: stored.error.message });
    go(from, "The file could not be stored. Please try again.");
  }
  const row = await supabase.from("uploads").insert({ id, user_id: profile.id, kind, filename: name, file_path: filePath, is_sample: sample });
  if (row.error) go(from, "The upload could not be saved. Please try again.");
  await startIntake(session, id);
  return id;
}

export async function uploadFile(form: FormData) {
  const session = await requireUser();
  const from = String(form.get("from")) === "onboarding" ? "/app/onboarding?step=2" : "/app/uploads";
  const kind = form.get("kind") === "orders" ? "orders" : "returns";
  const file = form.get("file");
  if (!(file instanceof File) || file.size === 0) go(from, "Choose a CSV or Excel file first.");
  const extension = file.name.toLowerCase().split(".").pop();
  if (extension !== "csv" && extension !== "xlsx") go(from, "Only .csv and .xlsx files can be read. Export your sheet in one of those formats.");
  if (file.size > 4 * 1024 * 1024) go(from, "The file is larger than 4 MB. Split it into smaller exports.");
  if (kind === "returns") {
    const blocked = await overLimit(session);
    if (blocked) go(from, blocked);
  }
  const type = extension === "csv" ? "text/csv" : "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";
  const id = await createUpload(session, { name: file.name, bytes: await file.arrayBuffer(), type }, kind, false, from);
  go(`/app/uploads/${id}`);
}

export async function useSample(form: FormData) {
  const session = await requireUser();
  const kind = form.get("kind") === "orders" ? "orders" : "returns";
  if (kind === "returns") {
    const blocked = await overLimit(session);
    if (blocked) go("/app/uploads", blocked);
  }
  const name = `${kind}-sample.csv`;
  const bytes = await readFile(path.join(process.cwd(), "public", "sample", name));
  const id = await createUpload(session, { name, bytes, type: "text/csv" }, kind, true, "/app/uploads");
  go(`/app/uploads/${id}`);
}

export async function rereadFile(form: FormData) {
  const session = await requireUser();
  const id = String(form.get("upload_id"));
  await startIntake(session, id);
  go(`/app/uploads/${id}`);
}

export async function runAnalysis(form: FormData) {
  const session = await requireUser();
  const { supabase, profile } = session;
  const id = String(form.get("upload_id"));
  const page = `/app/uploads/${id}`;
  const { data: upload } = await supabase.from("uploads").select("id, kind, headers, updated_at").eq("id", id).eq("user_id", profile.id).single();
  if (!upload) go("/app/uploads", "That upload was not found.");

  const headers: string[] = upload.headers ?? [];
  const mapping: Record<string, string> = {};
  for (const field of FIELDS) {
    const column = String(form.get(`map_${field.key}`) ?? "");
    if (headers.includes(column)) mapping[field.key] = column;
  }
  if (upload.kind === "returns") {
    if (!mapping.reason && !mapping.notes) go(page, "Map a return reason or support notes column.");
    if (!mapping.order_id && !mapping.sku) go(page, "Map an order ID or SKU column.");
    const blocked = await overLimit(session);
    if (blocked) go(page, blocked);
  } else if (!mapping.order_id) go(page, "An orders file needs an order ID column.");

  try {
    await callEngine("analyze", { user_id: profile.id, upload_id: id, mapping });
  } catch (error) {
    await supabase.rpc("log_failure", { p_source: "Website: start analysis", p_message: explain(error), p_upload: id });
    go(page);
  }
  await supabase.from("profiles").update({ onboarded_at: new Date().toISOString() }).eq("id", profile.id).is("onboarded_at", null);
  await settle(async () => {
    const { data } = await supabase.from("uploads").select("updated_at").eq("id", id).single();
    return data?.updated_at !== upload.updated_at;
  });
  go(page);
}

export async function reviewIncident(form: FormData) {
  const { supabase, profile } = await requireUser();
  const category = String(form.get("category"));
  if (!(category in CATEGORIES)) go("/app/incidents", "Choose a category.");
  const unchanged = category === form.get("previous");
  const { error } = await supabase.from("incidents")
    .update({ category, needs_review: false, review_status: unchanged ? "confirmed" : "corrected" })
    .eq("id", String(form.get("id"))).eq("user_id", profile.id);
  if (error) go("/app/incidents", "Your decision could not be saved. Please try again.");
  await supabase.rpc("refresh_insights");
  revalidatePath("/app/incidents");
  go("/app/incidents?view=review", unchanged ? "Category confirmed." : "Category corrected.", "notice");
}

export async function investigate(form: FormData) {
  const { supabase, profile } = await requireUser();
  const id = String(form.get("finding_id"));
  const page = `/app/findings/${id}`;
  const { data: finding } = await supabase.from("findings").select("id, updated_at").eq("id", id).eq("user_id", profile.id).single();
  if (!finding) go("/app/findings", "That finding was not found.");
  try {
    await callEngine("investigate", { user_id: profile.id, finding_id: id });
  } catch (error) {
    await supabase.rpc("log_failure", { p_source: "Website: start investigation", p_message: explain(error) });
    go(page, explain(error));
  }
  await settle(async () => {
    const { data } = await supabase.from("findings").select("updated_at").eq("id", id).single();
    return data?.updated_at !== finding.updated_at;
  });
  go(page);
}

export async function updateFinding(form: FormData) {
  const { supabase, profile } = await requireUser();
  const id = String(form.get("finding_id"));
  const status = String(form.get("status"));
  if (!["open", "resolved", "dismissed"].includes(status)) go(`/app/findings/${id}`, "Unknown status.");
  const { data: current } = await supabase.from("findings").select("acted_at").eq("id", id).eq("user_id", profile.id).single();
  const note = String(form.get("action_note") ?? "").trim().slice(0, 600) || null;
  const due = String(form.get("due_date") ?? "");
  const now = new Date().toISOString();
  const { error } = await supabase.from("findings")
    .update({
      status, action_note: note, updated_at: now,
      owner: String(form.get("owner") ?? "").trim().slice(0, 80) || null,
      due_date: /^\d{4}-\d{2}-\d{2}$/.test(due) ? due : null,
      // The first time an action is written down starts the before-and-after comparison.
      acted_at: current?.acted_at ?? (note ? now : null),
    })
    .eq("id", id).eq("user_id", profile.id);
  if (error) go(`/app/findings/${id}`, "The change could not be saved. Please try again.");
  go(`/app/findings/${id}`, "Saved.", "notice");
}

export async function decideDraft(form: FormData) {
  const { supabase } = await requireUser();
  const decision = String(form.get("decision"));
  const { error } = await supabase.rpc("decide_draft", {
    p_draft: String(form.get("draft_id")), p_decision: decision,
    p_message: String(form.get("message") ?? "").replace(/\r\n/g, "\n"), p_note: String(form.get("note") ?? ""),
  });
  if (error) go("/app/approvals", error.message);
  go("/app/approvals", decision === "approved" ? "Approved. Copy the message when you are ready to send it; nothing was sent for you." : "Rejected. Nothing was sent.", "notice");
}

export async function changePlan(form: FormData) {
  const { supabase } = await requireUser();
  const plan = planById(String(form.get("plan")));
  if (!plan) go("/app/settings", "Unknown plan.");
  const back = plan.price ? `/app/checkout?plan=${plan.id}` : "/app/settings";
  if (plan.price && form.get("confirmed") !== "yes") go(back, "Confirm the payment to switch plans.");
  const { error } = await supabase.rpc("change_plan", { new_plan: plan.id });
  if (error) go(back, "The plan could not be changed. Please try again.");
  revalidatePath("/app", "layout");
  go("/app/settings", plan.price ? `Payment confirmed. You are on ${plan.name}. Test mode: no money was taken.` : `You are on ${plan.name}.`, "notice");
}

export async function saveSettings(form: FormData) {
  const { supabase, profile } = await requireUser();
  const { error } = await supabase.from("profiles").update({
    company: String(form.get("company") ?? "").trim().slice(0, 80) || null,
    monitoring_enabled: form.get("monitoring") === "on",
  }).eq("id", profile.id);
  if (error) go("/app/settings", "Settings could not be saved. Please try again.");
  go("/app/settings", "Settings saved.", "notice");
}

export async function saveCompany(form: FormData) {
  const { supabase, profile } = await requireUser();
  await supabase.from("profiles").update({
    company: String(form.get("company") ?? "").trim().slice(0, 80) || null,
    monitoring_enabled: form.get("monitoring") === "on",
  }).eq("id", profile.id);
  redirect("/app/onboarding?step=2");
}

export async function digestNow() {
  const { supabase, profile } = await requireUser();
  const count = async () => (await supabase.from("digests").select("id", { count: "exact", head: true }).eq("user_id", profile.id)).count ?? 0;
  const { count: records } = await supabase.from("incidents").select("id", { count: "exact", head: true }).eq("user_id", profile.id);
  if (!records) go("/app/digests", "Upload some returns first; there is nothing to summarise yet.");
  const before = await count();
  try {
    await callEngine("digest", { user_id: profile.id });
  } catch (error) {
    await supabase.rpc("log_failure", { p_source: "Website: request summary", p_message: explain(error) });
    go("/app/digests", explain(error));
  }
  await settle(async () => (await count()) > before);
  go("/app/digests", "Summary requested. If it is not listed yet, refresh in a minute.", "notice");
}

const clamp = (v: FormDataEntryValue | null, lo: number, hi: number, fallback: number) => {
  const n = Number(v);
  return Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : fallback;
};

export async function saveRules(form: FormData) {
  const { supabase } = await requireUser();
  const { error } = await supabase.rpc("save_rule_settings", {
    p_min_records: Math.round(clamp(form.get("min_records"), 2, 50, 4)),
    p_sku_share_pct: Math.round(clamp(form.get("sku_share_pct"), 10, 90, 40)),
    p_vendor_rate_pct: Math.round(clamp(form.get("vendor_rate_pct"), 1, 90, 20)),
    p_vendor_min_price: clamp(form.get("vendor_min_price"), 0, 10_000_000, 1000),
  });
  if (error) go("/app/settings#rules", "The rules could not be saved. Please try again.");
  revalidatePath("/app", "layout");
  go("/app/settings#rules", "Rules saved. Findings and scorecards were recalculated.", "notice");
}
