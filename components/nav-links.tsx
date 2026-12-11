"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";

type NavItem = { href: string; label: string; wide?: boolean };

// On phones the header keeps Sign in and Sign up; pricing and contact are further down the page and in the footer.
const HEADER: NavItem[] = [
  { href: "/pricing", label: "Pricing", wide: true },
  { href: "/contact", label: "Contact", wide: true },
  { href: "/login", label: "Sign in" },
];

export const FOOTER: NavItem[] = [
  { href: "/pricing", label: "Pricing" },
  { href: "/login", label: "Sign in" },
  { href: "/signup", label: "Create account" },
  { href: "/contact", label: "Contact" },
  { href: "/ai-and-data", label: "AI and your data" },
  { href: "/privacy", label: "Privacy" },
  { href: "/terms", label: "Terms" },
];

type Pill = { x: number; y: number; w: number; h: number; on: boolean; snap: boolean };

/** Header links: a soft pill glides to whichever link the pointer (or keyboard focus) is on, and the label rolls. */
export function NavLinks({ tone = "site", links = HEADER, label, wrap }: { tone?: "site" | "scene"; links?: NavItem[]; label?: string; wrap?: boolean }) {
  const path = usePathname();
  const [pill, setPill] = useState<Pill>({ x: 0, y: 0, w: 0, h: 0, on: false, snap: true });

  // Position and size come from the link itself, so the pill also lands right when links wrap onto two rows.
  const show = (el: HTMLElement) => setPill((p) => ({ x: el.offsetLeft, y: el.offsetTop, w: el.offsetWidth, h: el.offsetHeight, on: true, snap: !p.on }));
  const hide = () => setPill((p) => ({ ...p, on: false }));

  return (
    <div className={`nav-links nav-${tone}${wrap ? " nav-wrap" : ""}`} onPointerLeave={hide} aria-label={label} role={label ? "navigation" : undefined}>
      <span aria-hidden className={`nav-pill ${pill.snap ? "snap" : ""}`}
        style={{ transform: `translate(${pill.x}px, ${pill.y}px)`, width: pill.w, height: pill.h || undefined, opacity: pill.on ? 1 : 0 }} />
      {links.map((l) => (
        <Link key={l.href} href={l.href} aria-current={path === l.href ? "page" : undefined}
          onPointerEnter={(e) => show(e.currentTarget)} onFocus={(e) => show(e.currentTarget)} onBlur={hide}
          className={`nav-link ${l.wide ? "hidden sm:inline-flex" : "inline-flex"}`}>
          <span className="roll" data-text={l.label}><span>{l.label}</span></span>
        </Link>
      ))}
    </div>
  );
}
