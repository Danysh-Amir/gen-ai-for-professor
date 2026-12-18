// Lupa's own answers: used when the AI is unavailable, for visitors who are not signed in, and for instant
// navigation questions. Plain matching on words, no model involved.

export type LupaLink = { label: string; href: string };
export type LupaAnswer = { answer: string; links: LupaLink[]; offline?: boolean };

const PAGES: { path: RegExp; name: string; about: string; href: string }[] = [
  { path: /^\/app$/, name: "Dashboard", href: "/app", about: "your headline numbers, where every 100 you sell ends up, and what to set up next" },
  { path: /^\/app\/profit/, name: "Profit", href: "/app/profit", about: "profit per product and order after delivery, fees and returns. Anything in red loses money" },
  { path: /^\/app\/ask/, name: "Ask ReturnSignal", href: "/app/ask", about: "questions about your own orders and returns, answered with figures and a chart" },
  { path: /^\/app\/simulator/, name: "What if", href: "/app/simulator", about: "a place to try a change, like another courier in one city or pushing prepaid, and see the effect first" },
  { path: /^\/app\/sales/, name: "Sales", href: "/app/sales", about: "your orders. You can add or fix a sale by hand here" },
  { path: /^\/app\/cod/, name: "Cash on delivery", href: "/app/cod", about: "parcels likely to be refused (50+ is worth a call before shipping) and cash couriers still owe you" },
  { path: /^\/app\/products/, name: "Products", href: "/app/products", about: "your catalogue and what each item costs you" },
  { path: /^\/app\/stock/, name: "Stock", href: "/app/stock", about: "stock levels and restock dates that already count supplier lead times" },
  { path: /^\/app\/incidents/, name: "Returns", href: "/app/incidents", about: "every return and refund. The review queue holds the ones the AI was unsure about" },
  { path: /^\/app\/findings|^\/app\/digests/, name: "Findings", href: "/app/findings", about: "problems found in your data, sorted by what they cost you each month" },
  { path: /^\/app\/approvals/, name: "Approvals", href: "/app/approvals", about: "messages drafted to vendors and couriers. Nothing is sent without you" },
  { path: /^\/app\/partners|^\/app\/couriers|^\/app\/scorecards/, name: "Vendors and couriers", href: "/app/partners", about: "a scorecard for each vendor and courier" },
  { path: /^\/app\/uploads|^\/app\/connections/, name: "Uploads", href: "/app/uploads", about: "where you bring in orders and returns from CSV or Excel files, or connect Shopify and couriers" },
  { path: /^\/app\/api/, name: "API", href: "/app/api", about: "API keys for reading your figures from other tools" },
  { path: /^\/app\/settings|^\/app\/costs|^\/app\/activity/, name: "Plan and settings", href: "/app/settings", about: "your plan, payment, cost assumptions and activity log" },
];

const INTENTS: { re: RegExp; answer: string; links: LupaLink[] }[] = [
  { re: /upload|import|csv|excel|file|spreadsheet/, answer: "Drop your CSV or Excel file on the Uploads page. Messy columns are fine: I'll ask about anything odd before importing.", links: [{ label: "Uploads", href: "/app/uploads" }] },
  { re: /shopify|connect|integrat|courier api|leopards|tcs|postex|trax/, answer: "You can link Shopify and courier accounts under Connections, next to Uploads.", links: [{ label: "Connections", href: "/app/connections" }] },
  { re: /refus|cod|cash on delivery|owe|remit/, answer: "The Cash on delivery page shows parcels likely to be refused and the cash couriers still owe you. Call buyers scoring 50 or more before you ship.", links: [{ label: "Cash on delivery", href: "/app/cod" }] },
  { re: /profit|margin|los(e|ing) money|earn/, answer: "Profit shows what each product and order really earns after delivery, fees and returns. Red rows lose money.", links: [{ label: "Profit", href: "/app/profit" }] },
  { re: /review|unsure|check (the )?ai|wrong categor/, answer: "Returns the AI was unsure about wait in the review queue. Your decision always overrules the AI.", links: [{ label: "Review queue", href: "/app/incidents?view=review" }] },
  { re: /approv|draft|message|email (the )?vendor|send/, answer: "Drafted messages to vendors and couriers wait in Approvals. Nothing is sent until you approve it.", links: [{ label: "Approvals", href: "/app/approvals" }] },
  { re: /stock|restock|inventory|run out/, answer: "Stock shows what to reorder and when, with supplier lead times already counted.", links: [{ label: "Stock", href: "/app/stock" }] },
  { re: /what if|simulat|switch courier|change price|try/, answer: "What if lets you try a change, like another courier in one city, and see the result before you make it.", links: [{ label: "What if", href: "/app/simulator" }] },
  { re: /which (city|courier|vendor|month|product)|how (much|many)|most|worst|best|trend/, answer: "That needs a sum over your own data. Ask ReturnSignal answers it with figures and a chart.", links: [{ label: "Ask ReturnSignal", href: "/app/ask" }] },
  { re: /finding|problem|fix first|priorit|digest/, answer: "Findings lists the problems in your data, biggest monthly cost first. Start at the top.", links: [{ label: "Findings", href: "/app/findings" }] },
  { re: /vendor|supplier|scorecard|partner/, answer: "Every vendor and courier has a scorecard under Vendors and couriers.", links: [{ label: "Vendors and couriers", href: "/app/partners" }] },
  { re: /plan|price|pay|bill|upgrade|subscription|card/, answer: "Your plan and payment are under Plan and settings. You can pay by card or by invoice.", links: [{ label: "Plan and settings", href: "/app/settings" }] },
  { re: /product|sku|unit cost|catalog/, answer: "Products holds your catalogue and unit costs. Add one with New product.", links: [{ label: "Products", href: "/app/products" }, { label: "New product", href: "/app/products/new" }] },
  { re: /api|key|token|integrate with/, answer: "Create an API key on the API page. It's shown once, so copy it somewhere safe.", links: [{ label: "API", href: "/app/api" }] },
  { re: /sale|order/, answer: "Your orders live in Sales. You can add or fix a sale by hand there too.", links: [{ label: "Sales", href: "/app/sales" }] },
  { re: /return|refund/, answer: "Every return and refund is under All returns, and the reasons are summed up on the Dashboard.", links: [{ label: "All returns", href: "/app/incidents" }] },
  { re: /delete|remove (my )?account|privacy|data/, answer: "You can download or delete your data and account from Plan and settings.", links: [{ label: "Plan and settings", href: "/app/settings" }] },
];

export function pageInfo(path: string) {
  return PAGES.find((p) => p.path.test(path)) ?? null;
}

/** Answers from rules. Returns null when the rules don't know, so the AI can try. */
export function lupaRules(question: string, path: string, signedIn: boolean): LupaAnswer | null {
  const q = question.toLowerCase();
  if (/^(hi|hey|hello|salam|assalam|yo|hii+)\b/.test(q) && q.length < 25) {
    return { answer: "Mrrp, hi! Ask me where something is, what this page shows, or what to do next.", links: [] };
  }
  if (/\b(who|what) are you\b|your name/.test(q)) {
    return { answer: "I'm Lupa, the kitten who lives in ReturnSignal. I nap on your cards, and I help you find your way around.", links: [] };
  }
  if (!signedIn) {
    if (/price|plan|cost|how much|free|trial/.test(q)) return { answer: "There's a free trial, then Starter and Growth plans. The pricing page has the details.", links: [{ label: "Pricing", href: "/pricing" }] };
    if (/what (is|does)|how does|explain/.test(q)) return { answer: "ReturnSignal shows online shops what every order really earns after returns, refused cash-on-delivery parcels and courier fees, and tells you what to fix first.", links: [{ label: "Create a free account", href: "/signup" }] };
    return { answer: "Sign up and I'll show you around your own numbers. I can answer questions about your shop once you're in.", links: [{ label: "Create a free account", href: "/signup" }, { label: "Sign in", href: "/login" }] };
  }
  if (/this page|what am i (looking|seeing)|what('s| is) (this|here)|explain (this|the page)|where am i/.test(q)) {
    const p = pageInfo(path);
    if (p) return { answer: `This is ${p.name}: ${p.about}.`, links: [] };
  }
  for (const it of INTENTS) if (it.re.test(q)) return { answer: it.answer, links: it.links };
  return null;
}

export function lupaFallback(question: string, path: string): LupaAnswer {
  const hit = lupaRules(question, path, true);
  if (hit) return { ...hit, offline: true };
  return {
    answer: "My thinking cap is off right now, so I can only point the way. For questions about your figures, Ask ReturnSignal works them out.",
    links: [{ label: "Ask ReturnSignal", href: "/app/ask" }, { label: "Dashboard", href: "/app" }],
    offline: true,
  };
}
