import { Badge, type Tone } from "./ui";

const STATUS: Record<string, [string, Tone]> = {
  uploaded: ["Not read yet", "neutral"],
  mapping: ["Reading file", "info"],
  needs_confirmation: ["Check columns", "warn"],
  analyzing: ["Analysing", "info"],
  done: ["Done", "ok"],
  failed: ["Failed", "danger"],
  merged: ["Combined", "neutral"],
};

export function UploadStatus({ status }: { status: string }) {
  const [label, tone] = STATUS[status] ?? [status, "neutral"];
  return <Badge tone={tone}>{label}</Badge>;
}
