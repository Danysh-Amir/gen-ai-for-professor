import { NextResponse } from "next/server";
import { askEngine } from "@/lib/n8n";
import { db } from "@/lib/supabase";
import { lupaFallback, lupaRules, type LupaAnswer } from "@/lib/lupa-answers";

// Ask Lupa. Signed-in sellers get an AI answer from n8n workflow "G05 RS 8 Lupa" (context: the page they are on and
// a few counts about their shop); visitors and anything the AI can't serve get Lupa's own rule-based answers.
export async function POST(req: Request) {
  let body: { question?: unknown; page?: unknown; pageText?: unknown };
  try { body = await req.json(); } catch { return NextResponse.json({ error: "Bad request" }, { status: 400 }); }
  const question = String(body.question ?? "").replace(/\s+/g, " ").trim().slice(0, 400);
  const page = String(body.page ?? "/").slice(0, 200);
  const pageText = String(body.pageText ?? "").slice(0, 4000);
  if (!question) return NextResponse.json({ error: "Type a question first." }, { status: 400 });

  let supabase: Awaited<ReturnType<typeof db>> | null = null;
  let userId: string | null = null;
  try {
    supabase = await db();
    const { data: { user } } = await supabase.auth.getUser();
    userId = user?.id ?? null;
  } catch { /* not configured: rules only */ }

  if (!userId || !supabase) return NextResponse.json(lupaRules(question, page, false) satisfies LupaAnswer | null);

  const quick = /^(hi|hey|hello|salam|assalam|yo|hii+)\b/i.test(question) && question.length < 25 || /\b(who|what) are you\b|your name/i.test(question);
  if (quick) return NextResponse.json(lupaRules(question, page, true));

  const { data: chatId, error } = await supabase.rpc("lupa_ask", { p_question: question, p_page: page, p_page_text: pageText });
  if (error) return NextResponse.json({ answer: error.message.replace(/^.*?: /, ""), links: [] } satisfies LupaAnswer);
  try {
    const r = await askEngine<{ ok: boolean; answer?: string; links?: LupaAnswer["links"] }>("lupa", { user_id: userId, chat_id: chatId });
    if (r?.ok && r.answer) return NextResponse.json({ answer: r.answer, links: r.links ?? [] } satisfies LupaAnswer);
  } catch { /* fall through to rules */ }
  await supabase.rpc("lupa_fail", { p_id: chatId });
  return NextResponse.json(lupaFallback(question, page));
}
