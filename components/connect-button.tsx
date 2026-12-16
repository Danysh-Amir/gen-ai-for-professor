"use client";

import { useEffect, useRef, useState } from "react";

// Live connections are in preview: the flow below is the real one customers will use, but nothing is sent
// anywhere yet. Inputs have no name and are never submitted; the linked state is kept in this browser only.

type Field = { label: string; type?: "text" | "password" | "url"; placeholder?: string; hint?: string };
type Provider = { sync: string; how: "oauth" | "login"; fields: Field[]; where?: string };

const store = (placeholder: string): Field[] => [{ label: "Store address", type: "url", placeholder }];
const PROVIDERS: Record<string, Provider> = {
  Shopify: { how: "oauth", fields: store("your-store.myshopify.com"), sync: "orders, refunds, prices and products" },
  WooCommerce: { how: "oauth", fields: store("shop.example.pk"), sync: "orders, refunds, prices and products" },
  "Amazon Seller Central": { how: "oauth", fields: [], sync: "orders, returns and refunds" },
  eBay: { how: "oauth", fields: [], sync: "orders, returns and refunds" },
  Etsy: { how: "oauth", fields: [], sync: "orders and refunds" },
  "Daraz Seller Center": { how: "oauth", fields: [], sync: "orders, returns and refunds" },
  Magento: { how: "oauth", fields: store("shop.example.com"), sync: "orders, credit memos and products" },
  Salesforce: { how: "oauth", fields: [], sync: "won and lost deals" },
  HubSpot: { how: "oauth", fields: [], sync: "deals and customers" },
  "Zoho CRM": { how: "oauth", fields: [], sync: "deals and customers" },
  Pipedrive: { how: "oauth", fields: [], sync: "deals" },
  Zendesk: { how: "oauth", fields: [{ label: "Zendesk address", type: "url", placeholder: "yourcompany.zendesk.com" }], sync: "tickets about returns" },
  Freshdesk: { how: "oauth", fields: [{ label: "Freshdesk address", type: "url", placeholder: "yourcompany.freshdesk.com" }], sync: "tickets about returns" },
  Gorgias: { how: "oauth", fields: [], sync: "tickets about returns" },
  "WhatsApp Business": { how: "oauth", fields: [], sync: "customer messages about returns" },
  TCS: { how: "login", where: "the TCS business portal", fields: [{ label: "TCS account number" }, { label: "Username" }, { label: "Password", type: "password" }], sync: "delivery status, refusals and returned parcels" },
  Leopards: { how: "login", where: "the Leopards merchant portal", fields: [{ label: "Username or email" }, { label: "Password", type: "password" }], sync: "delivery status, refusals and returned parcels" },
  PostEx: { how: "login", where: "the PostEx merchant dashboard", fields: [{ label: "Merchant email" }, { label: "Password", type: "password" }], sync: "delivery status, refusals and COD payouts" },
  "M&P": { how: "login", where: "the M&P customer portal", fields: [{ label: "Account number" }, { label: "Password", type: "password" }], sync: "delivery status and returned parcels" },
  Trax: { how: "login", where: "the Trax merchant portal", fields: [{ label: "Email" }, { label: "Password", type: "password" }], sync: "delivery status, refusals and COD payouts" },
  "Call Courier": { how: "login", where: "the Call Courier portal", fields: [{ label: "Login ID" }, { label: "Password", type: "password" }], sync: "delivery status and returned parcels" },
  BlueEx: { how: "login", where: "the BlueEx portal", fields: [{ label: "Account number" }, { label: "Password", type: "password" }], sync: "delivery status and returned parcels" },
  "Daewoo FastEx": { how: "login", where: "the Daewoo FastEx portal", fields: [{ label: "Account number" }, { label: "Password", type: "password" }], sync: "delivery status" },
  "Pakistan Post": { how: "login", where: "the Pakistan Post business account", fields: [{ label: "Customer number" }, { label: "Password", type: "password" }], sync: "delivery status for tracked parcels" },
};

const KEY = "rs-preview-connections";
const read = (): Record<string, string> => { try { return JSON.parse(localStorage.getItem(KEY) ?? "{}"); } catch { return {}; } };
const write = (v: Record<string, string>) => { try { localStorage.setItem(KEY, JSON.stringify(v)); } catch { /* private mode: stays for this visit only */ } };

export function ConnectButton({ name }: { name: string }) {
  const p = PROVIDERS[name] ?? { how: "oauth" as const, fields: [], sync: "your data" };
  const [linked, setLinked] = useState<string | null>(null);
  const [stage, setStage] = useState<"closed" | "form" | "checking" | "done">("closed");
  const [error, setError] = useState("");
  const dialog = useRef<HTMLDialogElement>(null);
  const form = useRef<HTMLFormElement>(null);

  useEffect(() => { setLinked(read()[name] ?? null); }, [name]);
  useEffect(() => {
    const d = dialog.current; if (!d) return;
    if (stage !== "closed" && !d.open) d.showModal();
    if (stage === "closed" && d.open) d.close();
  }, [stage]);

  useEffect(() => {
    if (stage !== "form") return;
    const t = setTimeout(() => form.current?.querySelectorAll("input").forEach((i) => { if (i.matches(":autofill")) i.value = ""; }), 400);
    return () => clearTimeout(t);
  }, [stage]);

  const connect = (e: React.FormEvent) => {
    e.preventDefault();
    const inputs = [...(form.current?.querySelectorAll("input") ?? [])] as HTMLInputElement[];
    if (inputs.some((i) => !i.value.trim())) { setError("Fill in every field."); return; }
    inputs.forEach((i) => { i.value = ""; }); // never kept, never sent
    setError(""); setStage("checking");
    setTimeout(() => {
      const when = new Date().toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
      write({ ...read(), [name]: when }); setLinked(when); setStage("done");
    }, 1400);
  };
  const disconnect = () => { const all = read(); delete all[name]; write(all); setLinked(null); };

  return (
    <>
      {linked ? (
        <span className="flex items-center gap-3">
          <span className="rounded-md bg-ok-soft px-2 py-0.5 text-xs font-medium text-ok">Linked</span>
          <button type="button" onClick={disconnect} className="text-sm text-muted hover:text-ink">Disconnect</button>
        </span>
      ) : (
        <button type="button" onClick={() => setStage("form")} className="btn-quiet py-1.5 text-xs">Connect</button>
      )}

      <dialog ref={dialog} onClose={() => setStage("closed")} onClick={(e) => { if (e.target === dialog.current && stage !== "checking") setStage("closed"); }}
        aria-label={`Connect ${name}`}
        className="m-auto w-[min(440px,94vw)] rounded-2xl border border-line-strong bg-surface p-0 text-ink backdrop:bg-black/75 backdrop:backdrop-blur-sm">
        <div className="px-6 pt-6 pb-5">
          <div className="flex items-center gap-3">
            <span aria-hidden className="grid h-10 w-10 place-items-center rounded-lg bg-raised text-xs font-bold text-muted ring-1 ring-line-strong">{name.slice(0, 2).toUpperCase()}</span>
            <div>
              <h2 className="font-display text-lg font-semibold">{stage === "done" ? `${name} is linked` : `Connect ${name}`}</h2>
              <p className="text-xs text-muted">ReturnSignal will read {p.sync}.</p>
            </div>
          </div>

          {stage === "form" && (
            <form ref={form} onSubmit={connect} autoComplete="off" className="mt-5 grid gap-3">
              {p.how === "login"
                ? <p className="text-sm text-muted">Sign in with the account you use for {p.where}. We only read; we can&apos;t book, cancel or pay anything.</p>
                : <p className="text-sm text-muted">You&apos;ll approve read-only access on {name}&apos;s own page. ReturnSignal never sees your {name} password.</p>}
              {p.fields.map((f, i) => (
                <label key={f.label} className="block">
                  <span className="label">{f.label}</span>
                  {/* new-password and the ignore flags stop browsers and password managers filling in the ReturnSignal login here. */}
                  <input className="field" type={f.type ?? "text"} placeholder={f.placeholder} autoFocus={i === 0} spellCheck={false}
                    autoComplete={f.type === "password" ? "new-password" : "off"} data-1p-ignore="" data-lpignore="true" data-bwignore="" />
                </label>
              ))}
              {error && <p role="alert" className="text-sm text-danger">{error}</p>}
              <p className="rounded-lg bg-warn-soft px-3 py-2 text-xs text-warn">Preview: live syncing isn&apos;t switched on yet, so nothing you type here is sent or saved.</p>
              <div className="mt-1 flex justify-end gap-2">
                <button type="button" className="btn-quiet" onClick={() => setStage("closed")}>Cancel</button>
                <button type="submit" className="btn">{p.how === "login" ? `Sign in and connect` : `Continue to ${name}`}</button>
              </div>
            </form>
          )}

          {stage === "checking" && (
            <div className="mt-6 flex items-center gap-3 text-sm text-muted" role="status">
              <span className="h-4 w-4 animate-spin rounded-full border-2 border-line-strong border-t-accent" aria-hidden />
              {p.how === "login" ? `Signing in to ${name}…` : `Waiting for ${name} to approve…`}
            </div>
          )}

          {stage === "done" && (
            <div className="mt-5 grid gap-3 text-sm">
              <p>{name} is linked to your ReturnSignal account in this browser.</p>
              <p className="text-muted">Once the {name} connection launches, {p.sync} will sync every hour and the CSV upload becomes optional. Until then, keep uploading exports as usual.</p>
              <div className="flex justify-end"><button type="button" className="btn" onClick={() => setStage("closed")}>Done</button></div>
            </div>
          )}
        </div>
      </dialog>
    </>
  );
}
