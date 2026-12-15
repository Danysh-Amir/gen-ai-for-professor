"use client";

import { useId, useState } from "react";
import { PASSWORD_RULES } from "@/lib/password";

/** A password input with a show/hide button and, for new passwords, a live checklist of the rules. */
export function PasswordField({ name = "password", label = "Password", autoComplete = "current-password", rules = false, action }: {
  name?: string; label?: React.ReactNode; autoComplete?: string; rules?: boolean; action?: React.ReactNode;
}) {
  const [shown, setShown] = useState(false);
  const [value, setValue] = useState("");
  const id = useId();
  const hint = `${id}-rules`;
  return (
    <div>
      <div className="mb-1.5 flex items-baseline justify-between text-sm font-medium">
        <label htmlFor={id}>{label}</label>
        {action}
      </div>
      <div className="relative">
        <input id={id} className="field pr-11" type={shown ? "text" : "password"} name={name} autoComplete={autoComplete} required
          maxLength={72} value={value} onChange={(e) => setValue(e.target.value)} aria-describedby={rules ? hint : undefined} />
        <button type="button" onClick={() => setShown((s) => !s)} aria-label={shown ? "Hide password" : "Show password"} aria-pressed={shown}
          className="absolute inset-y-0 right-0 grid w-10 place-items-center rounded-r-lg text-muted transition-colors hover:text-ink">
          {shown ? (
            <svg aria-hidden width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
              <path d="M3 3l18 18" /><path d="M10.6 10.6a2 2 0 002.8 2.8" /><path d="M9.9 5.1A9.8 9.8 0 0112 5c5 0 9 4.5 10 7a12.6 12.6 0 01-2.6 3.7M6.2 6.2C3.9 7.6 2.5 9.8 2 12c1 2.5 5 7 10 7a9.6 9.6 0 004.2-.9" />
            </svg>
          ) : (
            <svg aria-hidden width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
              <path d="M2 12c1-2.5 5-7 10-7s9 4.5 10 7c-1 2.5-5 7-10 7S3 14.5 2 12z" /><circle cx="12" cy="12" r="3" />
            </svg>
          )}
        </button>
      </div>
      {rules && (
        <ul id={hint} className="mt-2.5 grid gap-1 text-xs" aria-live="polite">
          {PASSWORD_RULES.map((r) => {
            const ok = r.test(value);
            return (
              <li key={r.id} className={`flex items-center gap-2 transition-colors duration-300 ${ok ? "text-ink" : "text-muted"}`}>
                <span aria-hidden className={`grid size-4 place-items-center rounded-full border transition-all duration-300 ${ok ? "scale-100 border-accent bg-accent text-[#0c0d1f]" : "scale-90 border-line-strong"}`}>
                  {ok && <svg width="10" height="10" viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth="2.2"><path d="M2.5 6.5l2.2 2.2L9.5 3.8" /></svg>}
                </span>
                {r.label}<span className="sr-only">{ok ? " (done)" : " (not yet)"}</span>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
