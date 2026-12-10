"use client";

import { useEffect } from "react";

/**
 * Keyboard shortcuts for the review queue. J or ↓ and K or ↑ move between records, 1 to 9 pick a
 * cause, N jumps to the note, Enter saves. Shortcuts pause while typing in a note.
 */
export function ReviewKeys() {
  useEffect(() => {
    const cards = () => [...document.querySelectorAll<HTMLElement>("[data-review-card]")];
    const current = () => cards().find((c) => c.contains(document.activeElement)) ?? null;
    const focus = (c: HTMLElement | undefined) => { if (c) { c.focus(); c.scrollIntoView({ block: "nearest", behavior: "smooth" }); } };
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement;
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      if (t.tagName === "TEXTAREA" || (t.tagName === "INPUT" && (t as HTMLInputElement).type === "text")) {
        if (e.key === "Escape") current()?.focus();
        return;
      }
      const list = cards();
      const card = current();
      const i = card ? list.indexOf(card) : -1;
      if (e.key === "j" || e.key === "ArrowDown") { e.preventDefault(); focus(list[Math.min(list.length - 1, i + 1)]); }
      else if (e.key === "k" || e.key === "ArrowUp") { e.preventDefault(); focus(list[Math.max(0, i - 1)]); }
      else if (card && /^[1-9]$/.test(e.key)) {
        const select = card.querySelector("select");
        const option = select?.options[Number(e.key) - 1];
        if (select && option) { e.preventDefault(); select.value = option.value; }
      } else if (card && e.key === "n") { e.preventDefault(); card.querySelector<HTMLInputElement>("input[name=note]")?.focus(); }
      else if (card && e.key === "Enter" && t.tagName !== "BUTTON") { e.preventDefault(); card.querySelector("form")?.requestSubmit(); }
    };
    document.addEventListener("keydown", onKey);
    if (!current()) cards()[0]?.focus({ preventScroll: true });
    return () => document.removeEventListener("keydown", onKey);
  }, []);
  return null;
}
