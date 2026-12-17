import { NextResponse, type NextRequest } from "next/server";
import { confirm, isPaid, safepayConfigured } from "@/lib/safepay";

// Safepay's payment notifications. The body only tells us which payment to look at: we take the tracker
// from it and ask Safepay directly whether it was paid, so a forged notification can't change anything.
export async function POST(request: NextRequest) {
  if (!safepayConfigured()) return NextResponse.json({ ok: false }, { status: 503 });
  const text = (await request.text()).slice(0, 100_000);
  const tracker = text.match(/track_[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/)?.[0];
  if (!tracker) return NextResponse.json({ ok: true, ignored: true });
  try {
    if (!(await isPaid(tracker))) return NextResponse.json({ ok: true, paid: false });
    const result = await confirm(tracker, true);
    return NextResponse.json({ ok: true, paid: true, known: result.ok || result.reason !== "unknown" });
  } catch (e) {
    console.error("safepay webhook", e);
    return NextResponse.json({ ok: false }, { status: 500 });
  }
}
