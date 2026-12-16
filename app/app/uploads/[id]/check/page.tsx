import { notFound, redirect } from "next/navigation";
import { applyChecks } from "@/app/app/actions";
import { CheckWizard } from "@/components/check-wizard";
import { Flash, PageHeader } from "@/components/ui";
import { stepsFor, type CheckPlan } from "@/lib/checks";
import { requireUser } from "@/lib/session";

export const maxDuration = 60;

/** "Check your data": the questions asked before a file is imported (lib/checks.ts). */
export default async function CheckPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<Record<string, string | undefined>> }) {
  const { supabase, profile } = await requireUser();
  const { id } = await params;
  const { data: upload } = await supabase.from("uploads").select("id, filename, kind, status, column_mapping, checks_done_at").eq("id", id).eq("user_id", profile.id).maybeSingle();
  if (!upload) notFound();
  if (upload.checks_done_at || (upload.status !== "needs_confirmation" && upload.status !== "failed")) redirect(`/app/uploads/${id}`);

  const mapping: Record<string, string> = upload.column_mapping ?? {};
  const { data: plan, error } = await supabase.rpc("upload_check_plan", { p_upload: id, p_mapping: mapping });
  if (error) throw new Error("The file could not be checked.");

  return (
    <>
      <PageHeader title={`Check ${upload.filename}`} description="Answer each question to import the file. Nothing is imported until you finish." />
      <Flash params={await searchParams} />
      <CheckWizard uploadId={id} filename={upload.filename} plan={plan as CheckPlan} steps={stepsFor(plan as CheckPlan, mapping)}
        mapping={mapping} currency={profile.currency ?? "PKR"} action={applyChecks} />
    </>
  );
}
