"use client";

import { useEffect, useRef, useState } from "react";
import { useFormStatus } from "react-dom";
import type { Provider } from "@/lib/integrations/catalogue";

export type ConnectionState = {
  status: "connected" | "syncing" | "error"; label: string | null; last_sync_at: string | null;
  last_sync_status: string | null; last_error: string | null; synced_records: number;
} | null;

type Actions = { start: (f: FormData) => Promise<void>; courier: (f: FormData) => Promise<void>; sync: (f: FormData) => Promise<void>; disconnect: (f: FormData) => Promise<void> };

const when = (iso: string) => new Date(iso).toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });

/** A connection that really links: store sign-in on the platform's own page, or courier keys checked live before saving. */
export function LiveConnection({ provider, state, available, actions }: { provider: Provider; state: ConnectionState; available: boolean; actions: Actions }) {
  const [open, setOpen] = useState(false);
  const [confirmOff, setConfirmOff] = useState(false);
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => { const d = dialog.current; if (!d) return; if (open && !d.open) d.showModal(); if (!open && d.open) d.close(); }, [open]);

  if (state) {
    return (
      <div className="flex flex-col items-end gap-1.5 text-right">
        <div className="flex items-center gap-2">
          <span className={`rounded-md px-2 py-0.5 text-xs font-medium ${state.status === "error" ? "bg-danger-soft text-danger" : "bg-ok-soft text-ok"}`}>
            {state.status === "error" ? "Needs attention" : state.status === "syncing" ? "Syncing" : "Connected"}
          </span>
          {provider.kind !== "channel" && <form action={actions.sync}><input type="hidden" name="provider" value={provider.id} /><Submit label="Sync now" busy="Syncing…" quiet /></form>}
          {confirmOff
            ? <form action={actions.disconnect}><input type="hidden" name="provider" value={provider.id} /><Submit label="Confirm disconnect" busy="Removing…" danger /></form>
            : <button type="button" className="text-xs text-muted hover:text-ink" onClick={() => setConfirmOff(true)}>Disconnect</button>}
        </div>
        <p className="max-w-xs text-xs text-muted">
          {state.label && <span className="text-ink">{state.label}. </span>}
          {state.last_error ?? state.last_sync_status ?? "Not synced yet."}
          {state.last_sync_at && <span> Last sync {when(state.last_sync_at)}.</span>}
        </p>
      </div>
    );
  }

  if (!available) return <span className="text-xs text-muted">Setting up</span>;

  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className="btn-quiet py-1.5 text-xs">Connect</button>
      <dialog ref={dialog} onClose={() => setOpen(false)} aria-label={`Connect ${provider.name}`}
        className="m-auto w-[min(460px,94vw)] rounded-2xl border border-line-strong bg-surface p-0 text-ink backdrop:bg-black/75 backdrop:backdrop-blur-sm">
        <form action={provider.how === "signin" ? actions.start : actions.courier} autoComplete="off" className="grid gap-4 px-6 pt-6 pb-5">
          <input type="hidden" name="provider" value={provider.id} />
          <div>
            <h2 className="font-display text-lg font-semibold">Connect {provider.name}</h2>
            <p className="mt-1 text-sm text-muted">{provider.kind === "channel" ? <>ReturnSignal will send {provider.syncs}. Only when you press send; nothing goes out by itself.</> : <>ReturnSignal will read {provider.syncs}. Read-only: we can&apos;t change, book or pay anything.</>}</p>
          </div>
          {provider.where && (
            <ol className="grid gap-1.5 rounded-lg bg-raised px-4 py-3 text-sm">
              {provider.where.map((s, i) => <li key={s} className="flex gap-2"><span className="tnum text-muted">{i + 1}.</span><span>{s}</span></li>)}
            </ol>
          )}
          {provider.fields.map((f, i) => (
            <label key={f.name} className="block">
              <span className="label">{f.label}</span>
              <input name={f.name} className="field" type={f.type === "password" ? "password" : "text"} placeholder={f.placeholder} required={!f.optional} autoFocus={i === 0}
                autoComplete={f.type === "password" ? "new-password" : "off"} spellCheck={false} data-1p-ignore="" data-lpignore="true" data-bwignore="" />
              {f.hint && <span className="mt-1 block text-xs text-muted">{f.hint}</span>}
            </label>
          ))}
          <p className="text-xs text-muted">
            {provider.how === "signin"
              ? `You'll approve access on ${provider.name}'s own page. We never see your ${provider.name} password.`
              : `We check the ${provider.kind === "courier" ? "key" : "details"} with ${provider.name} before saving, then keep it encrypted. Disconnect any time to delete it.`}
          </p>
          <div className="flex justify-end gap-2">
            <button type="button" className="btn-quiet" onClick={() => setOpen(false)}>Cancel</button>
            <Submit label={provider.how === "signin" ? `Continue to ${provider.name}` : "Check and connect"} busy={provider.how === "signin" ? "Opening…" : "Checking…"} />
          </div>
        </form>
      </dialog>
    </>
  );
}

function Submit({ label, busy, quiet, danger }: { label: string; busy: string; quiet?: boolean; danger?: boolean }) {
  const { pending } = useFormStatus();
  return (
    <button type="submit" disabled={pending}
      className={quiet ? "btn-quiet py-1 text-xs" : danger ? "rounded-md border border-danger/40 px-2.5 py-1 text-xs font-medium text-danger" : "btn"}>
      {pending ? busy : label}
    </button>
  );
}
