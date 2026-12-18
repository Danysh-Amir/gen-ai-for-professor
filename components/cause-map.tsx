import Link from "next/link";
import { CATEGORIES, causeColor, money, num } from "@/lib/format";

type Cause = { category: string; count: number; refunds: number };
type Rect = { x: number; y: number; w: number; h: number };

// Squarified treemap: rows of tiles laid along the short side so each tile stays close to square.
function squarify(values: number[], box: Rect): Rect[] {
  const out: Rect[] = new Array(values.length);
  const total = values.reduce((s, v) => s + v, 0) || 1;
  const area = box.w * box.h;
  const items = values.map((v, i) => ({ i, a: (v / total) * area }));
  let rest = { ...box };
  let row: { i: number; a: number }[] = [];
  const worst = (r: { a: number }[], side: number) => {
    const s = r.reduce((t, x) => t + x.a, 0);
    const mx = Math.max(...r.map((x) => x.a)), mn = Math.min(...r.map((x) => x.a));
    return Math.max((side * side * mx) / (s * s), (s * s) / (side * side * mn));
  };
  const place = (r: { i: number; a: number }[]) => {
    const s = r.reduce((t, x) => t + x.a, 0);
    if (rest.w >= rest.h) {
      const w = s / rest.h;
      let y = rest.y;
      for (const x of r) { const h = x.a / w; out[x.i] = { x: rest.x, y, w, h }; y += h; }
      rest = { x: rest.x + w, y: rest.y, w: rest.w - w, h: rest.h };
    } else {
      const h = s / rest.w;
      let x0 = rest.x;
      for (const x of r) { const w = x.a / h; out[x.i] = { x: x0, y: rest.y, w, h }; x0 += w; }
      rest = { x: rest.x, y: rest.y + h, w: rest.w, h: rest.h - h };
    }
  };
  for (const it of items) {
    const side = Math.min(rest.w, rest.h);
    if (!row.length || worst([...row, it], side) <= worst(row, side)) row.push(it);
    else { place(row); row = [it]; }
  }
  if (row.length) place(row);
  return out;
}

/** Returns by cause as glass tiles sized by their share; each tile opens the returns for that cause.
 *  Causes beyond the top six are combined into one "Other" tile so no tile is too small to read. */
export function CauseMap({ causes, total, links = true, ratio = 46 }: { causes: Cause[]; total: number; links?: boolean; ratio?: number }) {
  const sorted = [...causes].filter((c) => c.count > 0).sort((a, b) => b.count - a.count);
  const KEEP = 6;
  const extra = sorted.slice(KEEP);
  const rows: (Cause & { parts?: Cause[] })[] = sorted.slice(0, KEEP);
  if (extra.length === 1) rows.push(extra[0]);
  else if (extra.length > 1) rows.push({ category: "__other", count: extra.reduce((s, c) => s + c.count, 0), refunds: extra.reduce((s, c) => s + Number(c.refunds), 0), parts: extra });
  const W = 100, H = ratio;
  const rects = squarify(rows.map((c) => c.count), { x: 0, y: 0, w: W, h: H });
  const max = Math.max(1, ...rows.map((c) => c.count));
  return (
    <div className="relative w-full [container-type:inline-size]" style={{ aspectRatio: `${W} / ${H}` }} role="list" aria-label="Returns by cause">
      {rows.map((c, i) => {
        const r = rects[i];
        const other = c.category === "__other";
        const name = other ? "Other" : CATEGORIES[c.category] ?? c.category;
        const share = total ? (c.count / total) * 100 : 0;
        const area = r.w * r.h;
        const big = r.w >= 20 && r.h >= 16, mid = r.w >= 12 && r.h >= 11;
        const size = area > 300 ? "clamp(30px, 6.4cqw, 64px)" : area > 140 ? "clamp(24px, 4.6cqw, 46px)" : area > 60 ? "clamp(20px, 3.4cqw, 34px)" : "clamp(16px, 2.4cqw, 24px)";
        const color = other ? "#8b919c" : causeColor(c.category);
        const title = other
          ? `Other: ${c.parts!.map((p) => `${CATEGORIES[p.category] ?? p.category} ${num(p.count)}`).join(", ")}`
          : `${name}: ${num(c.count)} returns, ${share.toFixed(1)}%, ${money(c.refunds)} refunded`;
        return (
          <Tile key={c.category} links={links} role="listitem" href={other ? "/app/incidents" : `/app/incidents?category=${c.category}`} title={title}
            className="cause-tile group absolute p-1"
            style={{ left: `${r.x}%`, top: `${(r.y / H) * 100}%`, width: `${r.w}%`, height: `${(r.h / H) * 100}%`, ["--i" as string]: i, ["--c" as string]: color }}>
            <span className={`cause-glass ${mid ? "px-4 py-3.5" : "p-2.5"}`}>
              <span className="relative z-[1] flex items-start gap-2">
                <span aria-hidden className="mt-[5px] h-2 w-2 flex-none rounded-full" style={{ background: color, boxShadow: `0 0 10px ${color}` }} />
                {mid && <span className="line-clamp-2 text-[13px] leading-snug font-medium text-ink/90">{name}</span>}
              </span>
              <span className="relative z-[1]">
                <span className="flex items-end justify-between gap-2">
                  <span className="cause-num" style={{ fontSize: size }}>{num(c.count)}</span>
                  {mid && <span className="num pb-0.5 text-[13px] font-semibold" style={{ color: `color-mix(in srgb, ${color} 65%, white)` }}>{share.toFixed(1)}%</span>}
                </span>
                {big && (
                  <span className="mt-3 block h-1 overflow-hidden rounded-full bg-white/[.07]">
                    <span className="grow-x block h-full rounded-full" style={{ width: `${(c.count / max) * 100}%`, background: color, boxShadow: `0 0 12px ${color}`, ["--i" as string]: i }} />
                  </span>
                )}
              </span>
            </span>
          </Tile>
        );
      })}
    </div>
  );
}

function Tile({ links, href, children, ...rest }: { links: boolean; href: string; children: React.ReactNode } & React.HTMLAttributes<HTMLElement>) {
  return links ? <Link href={href} {...rest}>{children}</Link> : <div {...rest}>{children}</div>;
}
