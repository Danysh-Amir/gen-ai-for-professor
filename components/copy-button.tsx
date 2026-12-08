"use client";

import { useState } from "react";

/** Copies a draft so the user can paste it into email or WhatsApp; ReturnSignal never sends it. */
export function CopyButton({ text }: { text: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <button type="button" className="btn-quiet"
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(text);
          setCopied(true);
          setTimeout(() => setCopied(false), 2000);
        } catch {
          setCopied(false);
        }
      }}>
      {copied ? "Copied" : "Copy message"}
    </button>
  );
}
