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

/** Returns by cause as coloured tiles sized by their share; each tile opens the returns for that cause. */
export function CauseMap({ causes, total, links = true, ratio = 46 }: { causes: Cause[]; total: number; links?: boolean; ratio?: number }) {
  const rows = [...causes].filter((c) => c.count > 0).sort((a, b) => b.count - a.count);
  const W = 100, H = ratio;
  const rects = squarify(rows.map((c) => c.count), { x: 0, y: 0, w: W, h: H });
  return (
    <div className="relative w-full [container-type:inline-size]" style={{ aspectRatio: `${W} / ${H}` }} role="list" aria-label="Returns by cause">
      {rows.map((c, i) => {
        const r = rects[i];
        const share = total ? (c.count / total) * 100 : 0;
        const area = r.w * r.h;
        const showLabel = r.w >= 13 && r.h >= 12;
        const showNum = r.w >= 6 && r.h >= 8;
        const size = area > 300 ? "clamp(28px, 9cqw, 76px)" : area > 140 ? "clamp(22px, 6cqw, 52px)" : area > 60 ? "clamp(18px, 4.4cqw, 38px)" : "clamp(14px, 3.2cqw, 26px)";
        const color = causeColor(c.category);
        const dark = c.category === "unknown";
        return (
          <Tile key={c.category} links={links} role="listitem" href={`/app/incidents?category=${c.category}`}
            title={`${CATEGORIES[c.category] ?? c.category}: ${num(c.count)} returns, ${share.toFixed(1)}%, ${money(c.refunds)} refunded`}
            className="cause-tile group absolute p-[3px]"
            style={{ left: `${r.x}%`, top: `${(r.y / H) * 100}%`, width: `${r.w}%`, height: `${(r.h / H) * 100}%`, ["--i" as string]: i }}>
            <span className={`flex h-full w-full flex-col justify-between overflow-hidden rounded-[14px] ${r.w >= 10 && r.h >= 10 ? "p-3" : "p-1.5"} transition-[filter,transform] duration-300 group-hover:brightness-110 group-hover:-translate-y-0.5 ${dark ? "text-ink" : "text-[#0b0b10]"}`}
              style={{ background: `linear-gradient(160deg, color-mix(in srgb, ${color} 100%, white 8%), ${color})` }}>
              <span className={`truncate text-[11px] leading-tight font-semibold ${showLabel ? "" : "invisible"}`}>{CATEGORIES[c.category] ?? c.category}</span>
              {showNum && (
                <span className="flex items-end justify-between gap-2">
                  <span className="num-display leading-[.85] font-semibold" style={{ fontSize: size }}>{num(c.count)}</span>
                  {r.w >= 24 && r.h >= 14 && <span className="num rounded-md bg-black/75 px-1.5 py-0.5 text-[10px] text-white">{share.toFixed(1)}%</span>}
                </span>
              )}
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
