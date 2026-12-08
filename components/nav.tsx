"use client";

import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";

const ICONS: Record<string, React.ReactNode> = {
  dashboard: <><rect x="3" y="3" width="7" height="9" rx="1.5" /><rect x="14" y="3" width="7" height="5" rx="1.5" /><rect x="14" y="12" width="7" height="9" rx="1.5" /><rect x="3" y="16" width="7" height="5" rx="1.5" /></>,
  approvals: <><rect x="3" y="5" width="18" height="14" rx="2" /><path d="m3 7 9 6 9-6" /></>,
  review: <><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></>,
  returns: <><path d="M3 7h13a4 4 0 010 8H8" /><path d="M7 11 3 7l4-4" /></>,
  findings: <><path d="M12 3 21 19H3z" /><path d="M12 10v4" /></>,
  scorecards: <><path d="M4 20V10M10 20V4M16 20v-7M22 20H2" /></>,
  digests: <><rect x="3" y="5" width="18" height="16" rx="2" /><path d="M3 10h18M8 3v4M16 3v4" /></>,
  uploads: <><path d="M12 16V4M7 9l5-5 5 5M4 20h16" /></>,
  connections: <><path d="M9 7H6a5 5 0 000 10h3M15 7h3a5 5 0 010 10h-3M8 12h8" /></>,
  settings: <><circle cx="12" cy="12" r="3" /><path d="M12 2v3M12 19v3M2 12h3M19 12h3M5 5l2 2M17 17l2 2M5 19l2-2M17 7l2-2" /></>,
  admin: <><path d="M12 3 4 6v6c0 5 3.5 8 8 9 4.5-1 8-4 8-9V6z" /></>,
};

export type NavItem = { href: string; label: string; icon: string; count?: number; urgent?: boolean; exact?: boolean };

export function Nav({ groups }: { groups: { title?: string; items: NavItem[] }[] }) {
  const path = usePathname();
  const search = useSearchParams();
  const isActive = ({ href, exact }: NavItem) => {
    if (exact) return path === href;
    const [base, query] = href.split("?");
    if (query) {
      // Query links (the review queue) share a path with their parent page.
      const [key, value] = query.split("=");
      return path === base && search.get(key) === value;
    }
    if (path === base && search.get("view") === "review") return false;
    return path.startsWith(base);
  };
  return (
    <nav aria-label="Sections" className="flex gap-1 overflow-x-auto md:flex-col md:gap-5 md:overflow-visible">
      {groups.map((group, g) => (
        <div key={group.title ?? g} className="flex gap-1 md:flex-col md:gap-px">
          {group.title && <span className="hidden px-2 pb-1.5 text-[11px] font-semibold text-muted/80 md:block">{group.title}</span>}
          {group.items.map((item) => {
            const active = isActive(item);
            return (
              <Link key={item.href} href={item.href} aria-current={active ? "page" : undefined}
                className={`flex items-center gap-2.5 rounded-md px-2 py-1.5 text-[13px] font-medium whitespace-nowrap transition-colors ${active ? "bg-raised text-ink" : "text-muted hover:bg-raised/60 hover:text-ink"}`}>
                <svg aria-hidden width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" className="shrink-0">{ICONS[item.icon]}</svg>
                <span className="flex-1">{item.label}</span>
                {!!item.count && (
                  <span className={`tnum rounded-[5px] px-1.5 text-[11px] font-semibold ${item.urgent ? "bg-warn text-canvas" : "bg-line-strong text-ink"}`}>{item.count}</span>
                )}
              </Link>
            );
          })}
        </div>
      ))}
    </nav>
  );
}
