"use server";

import { randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { cleanCsv } from "@/lib/csv";
import { cleanDecisions, stepsFor, type CheckPlan } from "@/lib/checks";
import { CATEGORIES, CURRENCIES, FIELDS, MARKETS, REPORT_LANGUAGES } from "@/lib/format";
import { flash } from "@/lib/flash";
import { callEngine, EngineError } from "@/lib/n8n";
import { allows, featurePlanName, planById } from "@/lib/plans";
import { requireUser, type Usage } from "@/lib/session";

// Every action re-checks the session; row level security backs it up.

type Session = Awaited<ReturnType<typeof requireUser>>;

/** Goes to a page, with a message shown there when one is given. */
async function go(to: string, message?: string, kind: "error" | "notice" = "error"): Promise<never> {
  if (message) return flash(to, message, kind);
  redirect(to);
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
  if (!upload) return go("/app/uploads", "That upload was not found.");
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

type Part = { batch: string };

async function createUpload(session: Session, file: { name: string; bytes: ArrayBuffer | Buffer; type: string }, kind: string, sample: boolean, from: string, part?: Part) {
  const { supabase, profile } = session;
  const id = randomUUID();
  const name = file.name.replace(/[^\w.\-]+/g, "_").slice(-80);
  const filePath = `${profile.id}/${id}/${name}`;
  const stored = await supabase.storage.from("uploads").upload(filePath, file.bytes, { contentType: file.type });
  if (stored.error) {
    await supabase.rpc("log_failure", { p_source: "Website: store file", p_message: stored.error.message });
    return go(from, "The file could not be stored. Please try again.");
  }
  const row = await supabase.from("uploads").insert({
    id, user_id: profile.id, kind, filename: name, file_path: filePath, is_sample: sample,
    ...(part ? { batch_id: part.batch, role: "part" } : {}),
  });
  if (row.error) return go(from, "The upload could not be saved. Please try again.");
  if (part) {
    // Several files are read side by side; the combine page waits for all of them.
    try {
      const signed = await supabase.storage.from("uploads").createSignedUrl(filePath, 900);
      if (!signed.data) throw new EngineError("The stored file could not be opened. Please upload it again.");
      await callEngine("intake", { user_id: profile.id, upload_id: id, filename: name, signed_url: signed.data.signedUrl });
    } catch (error) {
      await supabase.rpc("log_failure", { p_source: "Website: start file reading", p_message: explain(error), p_upload: id });
    }
  } else await startIntake(session, id);
  return id;
}

const MAX_FILES = 5;
// One file can hold up to 30,000 rows: the largest size that ran cleanly in the load tests of 16 Dec 2026
// (read in 21 s, analysed in about 5.5 minutes). The engine has the same rule (engine.intake_save_rows);
// checking here first gives the answer straight away.
const MAX_ROWS = 30000;
const dataRows = (p: { bytes: ArrayBuffer | Buffer; type: string }) => {
  if (p.type !== "text/csv") return 0;
  const b = Buffer.from(p.bytes as ArrayBuffer);
  let n = 0;
  for (let i = 0; i < b.length; i++) if (b[i] === 10) n++;
  return Math.max(0, n - 1);
};
const count = (n: number) => n.toLocaleString("en-GB");

/** Reads a chosen file, tidying CSVs so the reader always gets one regular comma-separated table. */
async function prepare(file: File) {
  const extension = file.name.toLowerCase().split(".").pop();
  if (extension === "xlsx") return { name: file.name, bytes: await file.arrayBuffer(), type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" };
  const raw = Buffer.from(await file.arrayBuffer());
  let text = raw.toString("utf8");
  // Excel on Windows often saves CSVs in Windows-1252: £ and accented letters would break as UTF-8.
  if (text.includes("\uFFFD")) text = new TextDecoder("windows-1252").decode(raw);
  const name = file.name.replace(/\.(txt|tsv)$/i, ".csv");
  return { name: name.toLowerCase().endsWith(".csv") ? name : `${name}.csv`, bytes: Buffer.from(cleanCsv(text), "utf8"), type: "text/csv" };
}

export async function uploadFile(form: FormData) {
  const session = await requireUser();
  const from = String(form.get("from")) === "onboarding" ? "/app/onboarding?step=2" : "/app/uploads";
  const kind = form.get("kind") === "orders" ? "orders" : "returns";
  const chosen = form.getAll("file").filter((f): f is File => f instanceof File && f.name !== "");
  const empty = chosen.filter((f) => f.size === 0);
  const files = chosen.filter((f) => f.size > 0);
  if (!chosen.length) return go(from, "Choose a CSV or Excel file first.");
  if (!files.length) return go(from, `${empty.map((f) => f.name).join(", ")} ${empty.length === 1 ? "is" : "are"} empty. Export the file again and check that it has rows.`);
  if (files.length > MAX_FILES) return go(from, `Choose up to ${MAX_FILES} files at a time.`);
  for (const file of files) {
    const extension = file.name.toLowerCase().split(".").pop();
    if (!["csv", "xlsx", "txt", "tsv"].includes(extension ?? "")) return go(from, `${file.name} cannot be read. Use .csv or .xlsx files (Excel: File, Save as, CSV or Excel workbook).`);
    if (file.size > 4 * 1024 * 1024) return go(from, `${file.name} is larger than 4 MB. Split it into smaller exports and upload them together.`);
  }
  if (kind === "returns") {
    const blocked = await overLimit(session);
    if (blocked) return go(from, blocked);
  }
  const prepared = await Promise.all(files.map(prepare));
  const sizes = prepared.map(dataRows);
  const rows = sizes.reduce((sum, n) => sum + n, 0);
  const tooBig = sizes.findIndex((n) => n > MAX_ROWS);
  if (tooBig >= 0) {
    return go(from, `${files[tooBig].name} has ${count(sizes[tooBig])} rows. Each file can have up to ${count(MAX_ROWS)} rows: split the export, for example by month, and upload the parts one after another.`);
  }
  // One returns file only: in a set of files some may be supplier or courier lists that are joined, not counted.
  if (kind === "returns" && rows && prepared.length === 1) {
    const { data } = await session.supabase.rpc("usage_summary");
    const usage = data as Usage | null;
    const left = usage && usage.limit != null ? usage.limit - usage.used : null;
    if (left != null && rows > left) {
      return go(from, `This upload has ${count(rows)} return records, but your ${usage!.label} plan has ${count(left)} left this month. Upload a smaller export, upgrade in Settings, or wait until ${usage!.resets}.`);
    }
  }
  if (prepared.length === 1) {
    const id = await createUpload(session, prepared[0], kind, false, from);
    return go(`/app/uploads/${id}`);
  }
  const batch = randomUUID();
  for (const file of prepared) await createUpload(session, file, kind, false, from, { batch });
  return go(`/app/uploads/combine/${batch}`);
}

const choiceFrom = (form: FormData) => {
  const files: Record<string, string> = {};
  const keys: Record<string, string> = {};
  for (const [name, value] of form.entries()) {
    const v = String(value);
    if (name.startsWith("mode_") && ["stack", "join", "skip"].includes(v)) files[name.slice(5)] = v;
    if (name.startsWith("key_") && ["order_id", "sku", "customer_ref"].includes(v)) keys[name.slice(4)] = v;
  }
  return { files, keys };
};

export async function combineFiles(form: FormData) {
  const { supabase } = await requireUser();
  const batch = String(form.get("batch"));
  const page = `/app/uploads/combine/${batch}`;
  if (form.get("approve") !== "yes") return go(page, "Tick the box to confirm the combined preview looks right.");
  const { data, error } = await supabase.rpc("combine_apply", { p_batch: batch, p_choice: choiceFrom(form) });
  if (error || !data) return go(page, error?.message ?? "The files could not be combined. Please try again.");
  return go(`/app/uploads/${data}`);
}

export async function savePartMapping(form: FormData) {
  const { supabase } = await requireUser();
  const id = String(form.get("upload_id"));
  const mapping: Record<string, string> = {};
  for (const field of FIELDS) {
    const column = String(form.get(`map_${field.key}`) ?? "");
    if (column) mapping[field.key] = column;
  }
  const { error } = await supabase.rpc("save_part_mapping", { p_upload: id, p_mapping: mapping });
  if (error) return go(`/app/uploads/${id}`, error.message);
  return go(String(form.get("back") || `/app/uploads/${id}`), "Column matches saved.", "notice");
}

export async function useSample(form: FormData) {
  const session = await requireUser();
  const kind = form.get("kind") === "orders" ? "orders" : "returns";
  if (kind === "returns") {
    const blocked = await overLimit(session);
    if (blocked) return go("/app/uploads", blocked);
  }
  const name = `${kind}-sample.csv`;
  const bytes = await readFile(path.join(process.cwd(), "public", "sample", name));
  const id = await createUpload(session, { name, bytes, type: "text/csv" }, kind, true, "/app/uploads");
  return go(`/app/uploads/${id}`);
}

export async function rereadFile(form: FormData) {
  const session = await requireUser();
  const id = String(form.get("upload_id"));
  const { data: row } = await session.supabase.from("uploads").select("role, file_path").eq("id", id).eq("user_id", session.profile.id).maybeSingle();
  if (row?.role === "combined") return go(`/app/uploads/${id}`, "A combined file is rebuilt from its parts. Upload the files again to start over.");
  if (row?.file_path?.startsWith("connection://")) return go(`/app/uploads/${id}`, "This came from a connected account, so there is no file to read again. Run a new sync from Connections instead.");
  await session.supabase.rpc("reset_upload_checks", { p_upload: id });
  await startIntake(session, id);
  return go(`/app/uploads/${id}`);
}

export async function runAnalysis(form: FormData) {
  const session = await requireUser();
  const { supabase, profile } = session;
  const id = String(form.get("upload_id"));
  const page = `/app/uploads/${id}`;
  const { data: upload } = await supabase.from("uploads").select("id, kind, headers, updated_at, checks_done_at").eq("id", id).eq("user_id", profile.id).single();
  if (!upload) return go("/app/uploads", "That upload was not found.");

  const headers: string[] = upload.headers ?? [];
  const mapping: Record<string, string> = {};
  for (const field of FIELDS) {
    const column = String(form.get(`map_${field.key}`) ?? "");
    if (headers.includes(column)) mapping[field.key] = column;
  }
  if (upload.kind === "returns") {
    if (!mapping.reason && !mapping.notes) return go(page, "This file has no column saying why items came back. Pick the reason or notes column below if we missed it, or upload it together with a file that has one.");
    if (!mapping.order_id && !mapping.sku) return go(page, "This file has no order number or SKU. Pick it below if we missed it, or upload it together with a file that has one.");
    const blocked = await overLimit(session);
    if (blocked) return go(page, blocked);
  } else if (!mapping.order_id) return go(page, "An orders file needs an order number. Pick it below if we missed it, or upload it together with a file that has one.");

  // Before anything is imported, problems in the file are put to the customer as questions (lib/checks.ts).
  if (!upload.checks_done_at) {
    const { data: plan, error } = await supabase.rpc("upload_check_plan", { p_upload: id, p_mapping: mapping });
    if (error) {
      await supabase.rpc("log_failure", { p_source: "Website: check the data", p_message: error.message, p_upload: id });
      return go(page, "We could not check this file just now. Try again in a minute.");
    }
    if (stepsFor(plan as CheckPlan, mapping).length) {
      const { error: saveError } = await supabase.rpc("save_upload_mapping", { p_upload: id, p_mapping: mapping });
      if (saveError) return go(page, "We could not save the column matches. Try again.");
      redirect(`/app/uploads/${id}/check`);
    }
  }
  return startAnalysis(session, id, mapping, upload.updated_at);
}

async function startAnalysis({ supabase, profile }: Session, id: string, mapping: Record<string, string>, updatedAt: string) {
  const page = `/app/uploads/${id}`;
  try {
    await callEngine("analyze", { user_id: profile.id, upload_id: id, mapping });
  } catch (error) {
    await supabase.rpc("log_failure", { p_source: "Website: start analysis", p_message: explain(error), p_upload: id });
    return go(page);
  }
  await supabase.from("profiles").update({ onboarded_at: new Date().toISOString() }).eq("id", profile.id).is("onboarded_at", null);
  await settle(async () => {
    const { data } = await supabase.from("uploads").select("updated_at").eq("id", id).single();
    return data?.updated_at !== updatedAt;
  });
  return go(page);
}

/** Applies the answers from the "Check your data" dialogs, then starts the analysis. */
export async function applyChecks(form: FormData) {
  const session = await requireUser();
  const { supabase, profile } = session;
  const id = String(form.get("upload_id"));
  const check = `/app/uploads/${id}/check`;
  const { data: upload } = await supabase.from("uploads").select("id, kind, headers, column_mapping, status").eq("id", id).eq("user_id", profile.id).single();
  if (!upload) return go("/app/uploads", "That upload was not found.");
  if (upload.status !== "needs_confirmation" && upload.status !== "failed") return go(`/app/uploads/${id}`);
  let raw: unknown = {};
  try { raw = JSON.parse(String(form.get("decisions") ?? "{}").slice(0, 3_000_000)); } catch { return go(check, "Your answers could not be read. Go through the questions again."); }
  const decisions = cleanDecisions(raw, upload.headers ?? []);
  if (upload.kind === "returns") {
    const blocked = await overLimit(session);
    if (blocked) return go(check, blocked);
  }
  const { data: mapping, error } = await supabase.rpc("apply_upload_checks", { p_upload: id, p_mapping: upload.column_mapping ?? {}, d: decisions });
  if (error) {
    await supabase.rpc("log_failure", { p_source: "Website: apply data checks", p_message: error.message, p_upload: id });
    return go(check, "Your answers could not be applied. Try again, or read the file again from the upload page.");
  }
  const { data: fresh } = await supabase.from("uploads").select("updated_at").eq("id", id).single();
  return startAnalysis(session, id, mapping as Record<string, string>, fresh?.updated_at ?? "");
}

export async function reviewIncident(form: FormData) {
  const { supabase, profile } = await requireUser();
  const category = String(form.get("category"));
  if (!(category in CATEGORIES)) return go("/app/incidents", "Choose a category.");
  const unchanged = category === form.get("previous");
  const note = String(form.get("note") ?? "").trim().slice(0, 500) || null;
  const { error } = await supabase.from("incidents")
    .update({ category, needs_review: false, review_status: unchanged ? "confirmed" : "corrected", review_note: note })
    .eq("id", String(form.get("id"))).eq("user_id", profile.id);
  if (error) return go("/app/incidents", "Your decision could not be saved. Please try again.");
  await supabase.rpc("refresh_insights");
  revalidatePath("/app/incidents");
  return go("/app/incidents?view=review", unchanged ? "Category confirmed." : "Category corrected.", "notice");
}

export async function acceptAllSuggestions() {
  const { supabase, profile } = await requireUser();
  const { data, error } = await supabase.rpc("accept_review_suggestions");
  if (error) return go("/app/incidents?view=review", "The suggestions could not be accepted. Please try again.");
  revalidatePath("/app", "layout");
  const n = Number(data ?? 0);
  if (!n) return go("/app/incidents?view=review", "Nothing to accept: the records left need a person to decide.", "notice");
  const { data: last } = await supabase.from("activity_log").select("id").eq("user_id", profile.id).eq("action", "review_accepted")
    .is("undone_at", null).order("at", { ascending: false }).limit(1).maybeSingle();
  return flash("/app/incidents?view=review", `Accepted the AI's cause for ${n} ${n === 1 ? "return" : "returns"}. Records with no clear cause stay for you.`, "notice", last?.id ?? null);
}

export async function investigate(form: FormData) {
  const { supabase, profile } = await requireUser();
  const id = String(form.get("finding_id"));
  const page = `/app/findings/${id}`;
  const { data: finding } = await supabase.from("findings").select("id, updated_at").eq("id", id).eq("user_id", profile.id).single();
  if (!finding) return go("/app/findings", "That finding was not found.");
  try {
    await callEngine("investigate", { user_id: profile.id, finding_id: id });
  } catch (error) {
    await supabase.rpc("log_failure", { p_source: "Website: start investigation", p_message: explain(error) });
    return go(page, explain(error));
  }
  await settle(async () => {
    const { data } = await supabase.from("findings").select("updated_at").eq("id", id).single();
    return data?.updated_at !== finding.updated_at;
  });
  return go(page);
}

export async function updateFinding(form: FormData) {
  const { supabase, profile } = await requireUser();
  const id = String(form.get("finding_id"));
  const status = String(form.get("status"));
  if (!["open", "resolved", "dismissed"].includes(status)) return go(`/app/findings/${id}`, "Unknown status.");
  const { data: current } = await supabase.from("findings").select("acted_at, created_at, owner, due_date").eq("id", id).eq("user_id", profile.id).single();
  const note = String(form.get("action_note") ?? "").trim().slice(0, 600) || null;
  const assign = allows(profile, "owners");
  const due = assign ? String(form.get("due_date") ?? "") : "";
  if (due && !/^\d{4}-\d{2}-\d{2}$/.test(due)) return go(`/app/findings/${id}`, "The follow-up date is not a valid date.");
  const earliest = (current?.created_at ?? new Date().toISOString()).slice(0, 10);
  if (due && due < earliest) return go(`/app/findings/${id}`, `The follow-up date cannot be before ${earliest}, when this finding was raised.`);
  const now = new Date().toISOString();
  const { error } = await supabase.from("findings")
    .update({
      status, action_note: note, updated_at: now,
      owner: assign ? String(form.get("owner") ?? "").trim().slice(0, 80) || null : current?.owner ?? null,
      due_date: assign ? due || null : current?.due_date ?? null,
      // The first time an action is written down starts the before-and-after comparison.
      acted_at: current?.acted_at ?? (note ? now : null),
    })
    .eq("id", id).eq("user_id", profile.id);
  if (error) return go(`/app/findings/${id}`, "The change could not be saved. Please try again.");
  return go(`/app/findings/${id}`, "Saved.", "notice");
}

export async function decideDraft(form: FormData) {
  const { supabase } = await requireUser();
  const decision = String(form.get("decision"));
  const { error } = await supabase.rpc("decide_draft", {
    p_draft: String(form.get("draft_id")), p_decision: decision,
    p_message: String(form.get("message") ?? "").replace(/\r\n/g, "\n"), p_note: String(form.get("note") ?? ""),
  });
  if (error) return go("/app/approvals", error.message);
  return go("/app/approvals", decision === "approved" ? "Approved. Copy the message when you are ready to send it; nothing was sent for you." : "Rejected. Nothing was sent.", "notice");
}

export async function changePlan(form: FormData) {
  const { supabase, profile } = await requireUser();
  const plan = planById(String(form.get("plan")));
  if (!plan) return go("/app/settings", "Unknown plan.");
  if (plan.byRequest) return go(`/app/checkout?plan=${plan.id}`, "Pro starts once we have agreed your quote. Send a request below.");
  const back = plan.price ? `/app/checkout?plan=${plan.id}` : "/app/settings";
  if (plan.price && form.get("agree") !== "yes") return go(back, "Tick the box to agree to pay the invoice.");
  const { error } = await supabase.rpc("change_plan", { new_plan: plan.id });
  if (error) return go(back, "The plan could not be changed. Please try again.");
  revalidatePath("/app", "layout");
  return go("/app/settings", plan.price
    ? `You are now on ${plan.name}. We will email the invoice to ${profile.email} within one working day.`
    : `You are on ${plan.name}.`, "notice");
}

export async function requestPro(form: FormData) {
  const { supabase } = await requireUser();
  const note = String(form.get("note") ?? "").trim().slice(0, 1000);
  const { error } = await supabase.rpc("request_pro", { p_note: note });
  if (error) return go("/app/checkout?plan=enterprise", error.message.includes("already") ? error.message : "Your request could not be sent. Please try again.");
  revalidatePath("/app/checkout");
  return go("/app/checkout?plan=enterprise", "Request sent. We will reply within one working day to agree your quote.", "notice");
}

export async function withdrawProRequest() {
  const { supabase } = await requireUser();
  await supabase.rpc("withdraw_pro_request");
  return go("/app/checkout?plan=enterprise", "Request withdrawn.", "notice");
}

export async function saveSettings(form: FormData) {
  const { supabase, profile } = await requireUser();
  const language = String(form.get("report_language") ?? "English");
  const market = String(form.get("market") ?? "US");
  const currency = String(form.get("currency") ?? "USD");
  const { error } = await supabase.from("profiles").update({
    company: String(form.get("company") ?? "").trim().slice(0, 80) || null,
    monitoring_enabled: allows(profile, "weekly") && form.get("monitoring") === "on",
    report_language: REPORT_LANGUAGES.includes(language) ? language : "English",
    market: market in MARKETS ? market : "US",
    currency: currency in CURRENCIES ? currency : "USD",
  }).eq("id", profile.id);
  if (error) return go("/app/settings", "Settings could not be saved. Please try again.");
  return go("/app/settings", "Settings saved.", "notice");
}

export async function saveCompany(form: FormData) {
  const { supabase, profile } = await requireUser();
  const market = String(form.get("market") ?? "US");
  const chosen = market in MARKETS ? (market as keyof typeof MARKETS) : "US";
  await supabase.from("profiles").update({
    company: String(form.get("company") ?? "").trim().slice(0, 80) || null,
    monitoring_enabled: allows(profile, "weekly") && form.get("monitoring") === "on",
    market: chosen,
    currency: MARKETS[chosen].currency,
  }).eq("id", profile.id);
  redirect("/app/onboarding?step=2");
}

export async function digestNow() {
  const { supabase, profile } = await requireUser();
  if (!allows(profile, "weekly")) return go("/app/digests", `Weekly summaries are part of ${featurePlanName("weekly")} and above.`);
  // A summary for the same week replaces the old one, so watch for a newer summary, not a higher count.
  const newest = async () => (await supabase.from("digests").select("created_at").eq("user_id", profile.id)
    .order("created_at", { ascending: false }).limit(1).maybeSingle()).data?.created_at ?? "";
  const { count: records } = await supabase.from("incidents").select("id", { count: "exact", head: true }).eq("user_id", profile.id);
  if (!records) return go("/app/digests", "Upload some returns first; there is nothing to summarise yet.");
  const before = await newest();
  try {
    await callEngine("digest", { user_id: profile.id });
  } catch (error) {
    await supabase.rpc("log_failure", { p_source: "Website: request summary", p_message: explain(error) });
    return go("/app/digests", explain(error));
  }
  await settle(async () => (await newest()) > before);
  const ready = (await newest()) > before;
  return go("/app/digests", ready ? "Summary written for this week." : "Still writing the summary. It appears here when it is ready.", "notice");
}

/** A number within range, or a message saying what is wrong. Values are never quietly changed. */
function inRange(v: FormDataEntryValue | null, label: string, lo: number, hi: number, integer = true): number | string {
  const raw = String(v ?? "").trim();
  const n = Number(raw);
  if (raw === "" || !Number.isFinite(n)) return `${label} must be a number.`;
  if (integer && !Number.isInteger(n)) return `${label} must be a whole number.`;
  if (n < lo || n > hi) return `${label} must be between ${lo} and ${hi.toLocaleString("en")}.`;
  return n;
}

export async function saveRules(form: FormData) {
  const { supabase, profile } = await requireUser();
  if (!allows(profile, "rules")) return go("/app/settings", `Adjustable rules are part of ${featurePlanName("rules")} and above.`);
  const values = [
    inRange(form.get("min_records"), "Fewest records for a finding", 2, 50),
    inRange(form.get("sku_share_pct"), "Share of a product's returns with one cause", 10, 90),
    inRange(form.get("vendor_rate_pct"), "Vendor return rate", 1, 90),
    inRange(form.get("vendor_min_price"), "Item price for the vendor rule", 0, 10_000_000, false),
  ];
  const problem = values.find((v) => typeof v === "string");
  if (problem) return go("/app/settings#rules", problem as string);
  const [minRecords, skuShare, vendorRate, vendorPrice] = values as number[];
  const { error } = await supabase.rpc("save_rule_settings", {
    p_min_records: minRecords,
    p_sku_share_pct: skuShare,
    p_vendor_rate_pct: vendorRate,
    p_vendor_min_price: vendorPrice,
  });
  if (error) return go("/app/settings#rules", "The rules could not be saved. Please try again.");
  revalidatePath("/app", "layout");
  return go("/app/settings#rules", "Rules saved. Findings and scorecards were recalculated.", "notice");
}

/**
 * Delete one uploaded file and everything imported from it (rows, returns, orders, jobs), then recalculate findings.
 * The stored file is removed through storage under the customer's own permissions.
 */
export async function deleteUpload(form: FormData) {
  const { supabase, profile } = await requireUser();
  const id = String(form.get("upload_id") ?? "");
  if (form.get("confirm") !== "on") return go(`/app/uploads/${id}`, "Tick the box to confirm you want to delete this file and its records.");
  const { data: upload } = await supabase.from("uploads").select("id, file_path, status").eq("id", id).eq("user_id", profile.id).maybeSingle();
  if (!upload) return go("/app/uploads", "That file was not found.");
  if (upload.status === "mapping" || upload.status === "analyzing") return go(`/app/uploads/${id}`, "This file is still being read. Delete it once it has finished.");
  if (!upload.file_path.startsWith("connection://")) {
    const removed = await supabase.storage.from("uploads").remove([upload.file_path]);
    if (removed.error) return go(`/app/uploads/${id}`, "The stored file could not be deleted. Please try again.");
  }
  const { error } = await supabase.rpc("delete_upload", { p_id: id });
  if (error) return go(`/app/uploads/${id}`, "The file's records could not be deleted. Please try again.");
  revalidatePath("/app", "layout");
  return go("/app/uploads", "The file and the records imported from it were deleted.", "notice");
}

/** Close the account: delete every stored file, then every record and the sign-in itself. Cannot be undone. */
export async function deleteAccount(form: FormData) {
  const { supabase, profile } = await requireUser();
  if (profile.role === "owner") return go("/app/settings", "The owner account cannot be deleted from here.");
  if (String(form.get("confirm") ?? "").trim() !== "DELETE") return go("/app/settings", "Type DELETE in capitals to confirm.");
  // Files sit in <account>/<upload>/<name>; list the folders and remove everything in them.
  const { data: folders } = await supabase.storage.from("uploads").list(profile.id, { limit: 1000 });
  for (const folder of folders ?? []) {
    const { data: files } = await supabase.storage.from("uploads").list(`${profile.id}/${folder.name}`, { limit: 1000 });
    const paths = (files ?? []).map((f) => `${profile.id}/${folder.name}/${f.name}`);
    if (paths.length) await supabase.storage.from("uploads").remove(paths);
  }
  const { error } = await supabase.rpc("delete_account");
  if (error) return go("/app/settings", "The account could not be deleted. Please try again, or email us.");
  await supabase.auth.signOut();
  redirect("/");
}
