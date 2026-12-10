"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";

type NavItem = { href: string; label: string; wide?: boolean };

const HEADER: NavItem[] = [
  { href: "/pricing", label: "Pricing" },
  { href: "/contact", label: "Contact", wide: true },
  { href: "/login", label: "Sign in" },
];

export const FOOTER: NavItem[] = [
  { href: "/pricing", label: "Pricing" },
  { href: "/login", label: "Sign in" },
  { href: "/signup", label: "Create account" },
  { href: "/contact", label: "Contact" },
];

type Pill = { x: number; w: number; on: boolean; snap: boolean };

/** Header links: a soft pill glides to whichever link the pointer (or keyboard focus) is on, and the label rolls. */
export function NavLinks({ tone = "site", links = HEADER, label }: { tone?: "site" | "scene"; links?: NavItem[]; label?: string }) {
  const path = usePathname();
  const [pill, setPill] = useState<Pill>({ x: 0, w: 0, on: false, snap: true });

  const show = (el: HTMLElement) => setPill((p) => ({ x: el.offsetLeft, w: el.offsetWidth, on: true, snap: !p.on }));
  const hide = () => setPill((p) => ({ ...p, on: false }));

  return (
    <div className={`nav-links nav-${tone}`} onPointerLeave={hide} aria-label={label} role={label ? "navigation" : undefined}>
      <span aria-hidden className={`nav-pill ${pill.snap ? "snap" : ""}`}
        style={{ transform: `translateX(${pill.x}px)`, width: pill.w, opacity: pill.on ? 1 : 0 }} />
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
