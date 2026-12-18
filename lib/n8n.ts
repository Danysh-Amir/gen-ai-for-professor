import "server-only";

// N8N_WEBHOOK_URL may override the base address; the course instance is the default.
const BASE = (process.env.N8N_WEBHOOK_URL || "https://n8n.devplusops.com/webhook").replace(/\/+$/, "");

const PATHS = {
  intake: "returnsignal-intake",
  analyze: "returnsignal-analyze",
  investigate: "returnsignal-investigate",
  digest: "returnsignal-digest",
  ask: "returnsignal-ask",
  lupa: "returnsignal-lupa",
} as const;

export class EngineError extends Error {}

/** The only place the website calls n8n. The secret never leaves the server. */
export async function callEngine(workflow: keyof typeof PATHS, payload: Record<string, unknown>) {
  const secret = process.env.WEBHOOK_SECRET;
  if (!secret) throw new EngineError("The analysis service is not configured yet. Please contact support.");
  let response: Response;
  try {
    response = await fetch(`${BASE}/${PATHS[workflow]}`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-webhook-secret": secret },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(15000),
      cache: "no-store",
    });
  } catch {
    throw new EngineError("The analysis service did not respond. Your data is saved; please try again.");
  }
  if (!response.ok) {
    throw new EngineError(`The analysis service refused the request (code ${response.status}). Your data is saved; please try again.`);
  }
}

/** Like callEngine, but waits for the workflow's reply (used by Lupa's chat, which answers in one go). */
export async function askEngine<T>(workflow: keyof typeof PATHS, payload: Record<string, unknown>, timeoutMs = 25000): Promise<T> {
  const secret = process.env.WEBHOOK_SECRET;
  if (!secret) throw new EngineError("not configured");
  const response = await fetch(`${BASE}/${PATHS[workflow]}`, {
    method: "POST",
    headers: { "Content-Type": "application/json", "x-webhook-secret": secret },
    body: JSON.stringify(payload),
    signal: AbortSignal.timeout(timeoutMs),
    cache: "no-store",
  }).catch(() => { throw new EngineError("no response"); });
  if (!response.ok) throw new EngineError(`code ${response.status}`);
  return (await response.json()) as T;
}
