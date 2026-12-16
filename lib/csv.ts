// Tidies a CSV before it is stored, so the file reader always gets a regular, comma-separated table:
// any separator (comma, semicolon, tab, pipe), a byte-order mark, title lines above the column names,
// and rows with too few or too many cells are all handled here. Pure functions, no dependencies.

const SEPARATORS = [",", ";", "\t", "|"] as const;

function parse(text: string, sep: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (quoted) {
      if (ch === '"') {
        if (text[i + 1] === '"') { cell += '"'; i++; } else quoted = false;
      } else cell += ch;
    } else if (ch === '"' && cell.trim() === "") { quoted = true; cell = ""; }
    else if (ch === sep) { row.push(cell); cell = ""; }
    else if (ch === "\n" || ch === "\r") {
      if (ch === "\r" && text[i + 1] === "\n") i++;
      row.push(cell); rows.push(row); row = []; cell = "";
    } else cell += ch;
  }
  if (cell !== "" || row.length) { row.push(cell); rows.push(row); }
  return rows;
}

/** The separator that splits the first lines into the most, and most consistent, cells. */
function detectSeparator(text: string): string {
  const sample = text.split(/\r?\n/).filter((l) => l.trim()).slice(0, 12).join("\n");
  let best: string = ",";
  let bestScore = -1;
  for (const sep of SEPARATORS) {
    const counts = parse(sample, sep).map((r) => r.length).filter((n) => n > 1);
    if (!counts.length) continue;
    const common = counts.sort((a, b) => counts.filter((c) => c === b).length - counts.filter((c) => c === a).length)[0];
    const score = counts.filter((c) => c === common).length * common;
    if (score > bestScore) { best = sep; bestScore = score; }
  }
  return best;
}

const isNumberish = (v: string) => /^[\s(+\-]*[£$€₨Rs.PKRUSDGBP\s]*[\d.,]+\)?\s*$/i.test(v) || /^\d{1,4}[-/.]\d{1,2}[-/.]\d{1,4}/.test(v);

/** Index of the row that holds the column names: the first of the opening rows with the most text labels. */
function headerRow(rows: string[][]): number {
  let best = 0;
  let bestScore = -1;
  for (let i = 0; i < Math.min(rows.length, 10); i++) {
    const labels = new Set(rows[i].map((c) => c.trim()).filter((c) => c && c.length <= 60 && !isNumberish(c)));
    if (labels.size > bestScore) { best = i; bestScore = labels.size; }
  }
  return bestScore >= 2 ? best : 0;
}

const quote = (v: string) => (/[",\r\n]/.test(v) || /^\s|\s$/.test(v) ? `"${v.replace(/"/g, '""')}"` : v);

export function cleanCsv(input: string): string {
  const text = input.replace(/^﻿/, "");
  const rows = parse(text, detectSeparator(text)).filter((r) => r.some((c) => c.trim() !== ""));
  if (!rows.length) return "";
  const start = headerRow(rows);
  const header = rows[start].map((c) => c.trim());
  const body = rows.slice(start + 1);
  // A loop, not Math.max(...rows): spreading 100,000+ rows overflows the call stack.
  let width = header.length;
  for (const r of body) {
    let w = r.length;
    while (w > 0 && r[w - 1].trim() === "") w--;
    if (w > width) width = w;
  }
  for (let i = header.length; i < width; i++) header.push(`Column ${i + 1}`);
  const seen = new Map<string, number>();
  const names = header.map((h, i) => {
    const base = h || `Column ${i + 1}`;
    const n = (seen.get(base.toLowerCase()) ?? 0) + 1;
    seen.set(base.toLowerCase(), n);
    return n > 1 ? `${base} ${n}` : base;
  });
  const lines = [names, ...body.map((r) => Array.from({ length: width }, (_, i) => (r[i] ?? "").trim()))];
  return lines.map((r) => r.map(quote).join(",")).join("\n") + "\n";
}
