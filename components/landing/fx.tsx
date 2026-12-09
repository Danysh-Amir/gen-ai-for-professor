import Link from "next/link";

type Props = { href: string; children: string; variant?: "solid" | "quiet"; size?: "sm" | "md"; className?: string };

/** A landing-page button with the flood and rolling-label hover. Children must be plain text. */
export function FxLink({ href, children, variant = "solid", size = "md", className = "" }: Props) {
  const cls = `${variant === "solid" ? "scene-btn" : "scene-btn-quiet"} btn-fx ${size === "sm" ? "px-4! py-1.5!" : ""} ${className}`;
  const inner = <span className="roll" data-text={children}><span>{children}</span></span>;
  return href.startsWith("#") ? <a href={href} className={cls}>{inner}</a> : <Link href={href} className={cls}>{inner}</Link>;
}

/** The same look on a button. */
export function FxLabel({ children }: { children: string }) {
  return <span className="roll" data-text={children}><span>{children}</span></span>;
}
