"use client";

import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";

const ICONS: Record<string, React.ReactNode> = {
  ask: <><path d="M4 5h16v11H9l-5 4z" /><path d="M9.5 9a2.5 2.5 0 015 0c0 1.5-2.5 1.8-2.5 3.2" /><path d="M12 14.6v.1" /></>,
  api: <><path d="m8 8-4 4 4 4" /><path d="m16 8 4 4-4 4" /><path d="m13.5 5-3 14" /></>,
  simulator: <><path d="M4 6h10M18 6h2M4 12h4M12 12h8M4 18h12M20 18h0" /><circle cx="16" cy="6" r="2" /><circle cx="10" cy="12" r="2" /><circle cx="18" cy="18" r="2" /></>,
  dashboard: <><rect x="3" y="3" width="7" height="9" rx="1.5" /><rect x="14" y="3" width="7" height="5" rx="1.5" /><rect x="14" y="12" width="7" height="9" rx="1.5" /><rect x="3" y="16" width="7" height="5" rx="1.5" /></>,
  approvals: <><rect x="3" y="5" width="18" height="14" rx="2" /><path d="m3 7 9 6 9-6" /></>,
  review: <><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></>,
  returns: <><path d="M3 7h13a4 4 0 010 8H8" /><path d="M7 11 3 7l4-4" /></>,
  findings: <><path d="M12 3 21 19H3z" /><path d="M12 10v4" /></>,
  scorecards: <><path d="M4 20V10M10 20V4M16 20v-7M22 20H2" /></>,
  digests: <><rect x="3" y="5" width="18" height="16" rx="2" /><path d="M3 10h18M8 3v4M16 3v4" /></>,
  uploads: <><path d="M12 16V4M7 9l5-5 5 5M4 20h16" /></>,
  connections: <><path d="M9 7H6a5 5 0 000 10h3M15 7h3a5 5 0 010 10h-3M8 12h8" /></>,
  activity: <><path d="M3 12a9 9 0 109-9 9 9 0 00-6.4 2.6L3 8" /><path d="M3 3v5h5M12 7v5l3 2" /></>,
  settings: <><circle cx="12" cy="12" r="3" /><path d="M12 2v3M12 19v3M2 12h3M19 12h3M5 5l2 2M17 17l2 2M5 19l2-2M17 7l2-2" /></>,
  profit: <><path d="M3 17l6-6 4 4 8-8" /><path d="M15 7h6v6" /></>,
  sales: <><path d="M6 6h15l-2 9H8z" /><path d="M6 6 5 3H2" /><circle cx="9" cy="20" r="1.4" /><circle cx="18" cy="20" r="1.4" /></>,
  products: <><path d="M12 3 3 7.5v9L12 21l9-4.5v-9z" /><path d="M3 7.5 12 12l9-4.5M12 12v9" /></>,
  stock: <><rect x="3" y="13" width="8" height="8" rx="1" /><rect x="13" y="13" width="8" height="8" rx="1" /><rect x="8" y="3" width="8" height="8" rx="1" /></>,
  cod: <><rect x="2" y="6" width="20" height="12" rx="2" /><circle cx="12" cy="12" r="2.5" /><path d="M6 12h.01M18 12h.01" /></>,
  couriers: <><path d="M3 6h11v9H3zM14 9h4l3 3v3h-7" /><circle cx="7" cy="17.5" r="1.8" /><circle cx="17" cy="17.5" r="1.8" /></>,
  partners: <><circle cx="9" cy="8" r="3" /><path d="M3 20a6 6 0 0112 0" /><path d="M16 5a3 3 0 010 6M18 14a6 6 0 013 6" /></>,
  costs: <><path d="M12 3v18M17 7H9.5a2.5 2.5 0 000 5h5a2.5 2.5 0 010 5H6" /></>,
  admin: <><path d="M12 3 4 6v6c0 5 3.5 8 8 9 4.5-1 8-4 8-9V6z" /></>,
};

export type NavItem = { href: string; label: string; icon: string; count?: number; urgent?: boolean; exact?: boolean; also?: string[] };

export function Nav({ groups }: { groups: { title?: string; items: NavItem[] }[] }) {
  const path = usePathname();
  const search = useSearchParams();
  const [open, setOpen] = useState(false);
  // The phone menu closes once a page is chosen.
  useEffect(() => setOpen(false), [path, search]);

  const isActive = ({ href, exact, also }: NavItem) => {
    if (exact) return path === href;
    const [base, query] = href.split("?");
    if (query) {
      // Query links (the review queue) share a path with their parent page.
      const [key, value] = query.split("=");
      return path === base && search.get(key) === value;
    }
    if (path === base && search.get("view") === "review") return false;
    // Pages shown as tabs under one entry light that entry up.
    return path.startsWith(base) || (also ?? []).some((a) => path.startsWith(a));
  };
  const current = groups.flatMap((g) => g.items).find(isActive);
  const waiting = groups.flatMap((g) => g.items).reduce((n, i) => n + (i.urgent ? i.count ?? 0 : 0), 0);

  return (
    <>
      <button type="button" onClick={() => setOpen((o) => !o)} aria-expanded={open} aria-controls="app-sections"
        className="flex w-full items-center justify-between rounded-lg border border-line bg-surface px-3 py-2 text-sm font-medium md:hidden">
        <span className="flex items-center gap-2">
          <svg aria-hidden width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">{open ? <path d="M6 6l12 12M18 6 6 18" /> : <path d="M4 7h16M4 12h16M4 17h16" />}</svg>
          {open ? "Close menu" : current?.label ?? "Menu"}
        </span>
        {!open && waiting > 0 && <span className="tnum rounded-[5px] bg-warn px-1.5 text-[11px] font-semibold text-canvas">{waiting} waiting</span>}
      </button>
      <nav id="app-sections" aria-label="Sections" className={`${open ? "mt-3 grid" : "hidden"} gap-4 sm:grid-cols-2 md:mt-0 md:flex md:flex-col md:gap-5`}>
        {groups.map((group, g) => (
          <div key={group.title ?? g} className="flex flex-col gap-px">
            {group.title && <span className="px-2.5 pb-1.5 text-[11px] font-medium text-muted/70">{group.title}</span>}
            {group.items.map((item) => {
              const active = isActive(item);
              return (
                <Link key={item.href} href={item.href} aria-current={active ? "page" : undefined}
                  className={`group flex items-center gap-2.5 rounded-[10px] px-2.5 py-2 text-[13px] font-medium whitespace-nowrap transition-[background-color,color] md:py-[7px] ${active ? "bg-[linear-gradient(90deg,rgba(143,130,255,.16),rgba(143,130,255,.04))] text-ink shadow-[inset_0_0_0_1px_rgba(143,130,255,.22)]" : "text-muted hover:bg-white/[.04] hover:text-ink"}`}>
                  <svg aria-hidden width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" className={`shrink-0 transition-colors ${active ? "text-accent-strong drop-shadow-[0_0_6px_rgba(143,130,255,.7)]" : "group-hover:text-ink"}`}>{ICONS[item.icon]}</svg>
                  <span className="flex-1">{item.label}</span>
                  {!!item.count && (
                    <span className={`num rounded-full px-1.5 py-px text-[11px] font-semibold ${item.urgent ? "bg-warn text-canvas shadow-[0_0_10px_-2px_var(--color-warn)]" : "bg-line-strong text-ink"}`}>{item.count}</span>
                  )}
                </Link>
              );
            })}
          </div>
        ))}
      </nav>
    </>
  );
}

/** Tabs across the top of pages that share one menu entry. */
export function SubTabs({ tabs }: { tabs: { href: string; label: string }[] }) {
  const path = usePathname();
  return (
    <div role="tablist" aria-label="Views" className="-mt-3 mb-7 inline-flex max-w-full gap-1 overflow-x-auto rounded-[14px] border border-line bg-surface p-1">
      {tabs.map((t) => {
        const on = path === t.href;
        return (
          <Link key={t.href} href={t.href} role="tab" aria-selected={on}
            className={`whitespace-nowrap rounded-[10px] px-3.5 py-1.5 text-sm font-medium transition-colors ${on ? "bg-raised text-ink ring-1 ring-line-strong" : "text-muted hover:text-ink"}`}>
            {t.label}
          </Link>
        );
      })}
    </div>
  );
}
