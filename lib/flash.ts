import "server-only";
import { randomUUID } from "node:crypto";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";

// Messages after an action travel in a short-lived cookie the server sets, not in the address.
// The address only carries a random id, so nobody can craft a link that shows their own text
// as an official notice, and nothing personal ends up in browser history or server logs.

const COOKIE = "rs_flash";

export type FlashMessage = { id: string; text: string; kind: "notice" | "error"; undo: string | null };

/** Shows a message on the next page and goes there. */
export async function flash(to: string, text: string, kind: "notice" | "error" = "notice", undo?: string | null): Promise<never> {
  const id = randomUUID().slice(0, 8);
  const value: FlashMessage = { id, text: text.slice(0, 500), kind, undo: undo ?? null };
  // Encoded, so characters such as % in a message can never make the cookie unreadable.
  (await cookies()).set(COOKIE, encodeURIComponent(JSON.stringify(value)), { httpOnly: true, secure: true, sameSite: "lax", path: "/", maxAge: 120 });
  const [path, hash] = to.split("#");
  redirect(`${path}${path.includes("?") ? "&" : "?"}flash=${id}${hash ? `#${hash}` : ""}`);
}

/** The message for this page, if the address carries the id of the one just set. */
export async function readFlash(id: string | undefined): Promise<FlashMessage | null> {
  if (!id) return null;
  const raw = (await cookies()).get(COOKIE)?.value;
  if (!raw) return null;
  try {
    const value = JSON.parse(raw.startsWith("%7B") ? decodeURIComponent(raw) : raw) as FlashMessage;
    return value.id === id ? value : null;
  } catch {
    return null;
  }
}

// Fixed messages the email-code and password-reset steps still pass in the address. Only these exact
// texts are shown from the address; anything else is ignored.
export const KNOWN_ADDRESS_MESSAGES = new Set([
  "Enter a valid email address.",
  "Enter the code from the email: 6 to 8 digits.",
  "That code is wrong or has expired. Check the latest email, or send a new code.",
  "If that email has an account, a new code is on its way.",
  "The new password needs at least 8 characters.",
  "The two passwords do not match.",
  "That code is wrong or has expired. Send a new one and use the latest email.",
  "The code worked but the new password could not be saved. Try a different password.",
  "Your password was changed.",
  "Confirm your email first: we have sent a new code to it.",
  // The password rules (lib/password.ts), as passwordProblem words them.
  "The password can be at most 72 characters.",
  "The password needs at least 8 characters.",
  "The password needs a lowercase letter (a to z).",
  "The password needs an uppercase letter (A to Z).",
  "The password needs a number (0 to 9).",
  "The password needs a symbol, such as ! @ # or $.",
]);
