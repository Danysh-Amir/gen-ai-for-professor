import "server-only";

// Courier APIs. Both use keys the merchant copies from their own portal; we only read parcel status.
// Leopards: API key + API password from API Settings > API Management. PostEx: token from Settings > Developer Guide.

const LEOPARDS = process.env.LEOPARDS_API_BASE || "https://merchantapi.leopardscourier.com/api";
const POSTEX = process.env.POSTEX_API_BASE || "https://api.postex.pk/services/integration/api/order";

export type Tracked = { tracking: string; order_id?: string; status: string };

async function json(res: Response, who: string) {
  if (res.status === 401 || res.status === 403) throw new Error(`${who} refused these details. Check them and connect again.`);
  if (!res.ok) throw new Error(`${who} did not respond (code ${res.status}). Try again in a minute.`);
  try { return await res.json(); } catch { throw new Error(`${who} sent a reply we could not read.`); }
}

// ---------- Leopards ----------
type LeopardsCreds = { api_key: string; api_password: string };

async function leopards(path: string, creds: LeopardsCreds, extra: Record<string, string> = {}) {
  const res = await fetch(`${LEOPARDS}/${path}/format/json/`, {
    method: "POST", headers: { "Content-Type": "application/json", Accept: "application/json" },
    body: JSON.stringify({ api_key: creds.api_key, api_password: creds.api_password, ...extra }),
    cache: "no-store", signal: AbortSignal.timeout(20000),
  });
  const body = await json(res, "Leopards");
  if (String(body?.status) !== "1") throw new Error(`Leopards: ${String(body?.error ?? "these details were not accepted").slice(0, 200)}`);
  return body;
}

/** Throws with a plain message unless Leopards accepts the key and password. */
export async function checkLeopards(creds: LeopardsCreds) {
  const body = await leopards("getAllCities", creds);
  return `${(body.city_list ?? []).length} cities available`;
}

export async function trackLeopards(creds: LeopardsCreds, numbers: string[]): Promise<Tracked[]> {
  const out: Tracked[] = [];
  for (let i = 0; i < numbers.length; i += 50) {
    const body = await leopards("trackBookedPacket", creds, { track_numbers: numbers.slice(i, i + 50).join(",") });
    for (const p of body.packet_list ?? []) {
      out.push({ tracking: String(p.track_number ?? ""), order_id: p.booked_packet_order_id ? String(p.booked_packet_order_id) : undefined, status: String(p.booked_packet_status ?? p.status ?? "") });
    }
  }
  return out.filter((t) => t.tracking && t.status);
}

// ---------- PostEx ----------
type PostexCreds = { token: string };

async function postex(path: string, creds: PostexCreds) {
  const res = await fetch(`${POSTEX}${path}`, { headers: { token: creds.token, Accept: "application/json" }, cache: "no-store", signal: AbortSignal.timeout(20000) });
  const body = await json(res, "PostEx");
  if (body?.statusCode && String(body.statusCode) !== "200") throw new Error(`PostEx: ${String(body.statusMessage ?? "these details were not accepted").slice(0, 200)}`);
  return body;
}

export async function checkPostex(creds: PostexCreds) {
  const body = await postex("/v2/get-operational-city", creds);
  return `${(body.dist ?? []).length} cities available`;
}

export async function trackPostex(creds: PostexCreds, numbers: string[]): Promise<Tracked[]> {
  const out: Tracked[] = [];
  for (const n of numbers) {
    try {
      const body = await postex(`/v1/track-order/${encodeURIComponent(n)}`, creds);
      const d = body.dist ?? {};
      out.push({ tracking: n, order_id: d.orderRefNumber ? String(d.orderRefNumber) : undefined, status: String(d.transactionStatus ?? d.orderStatus ?? "") });
    } catch (e) {
      if (out.length === 0 && n === numbers[0]) throw e; // first call failing means the token itself is the problem
    }
  }
  return out.filter((t) => t.status);
}
