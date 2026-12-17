import { NextResponse, type NextRequest } from "next/server";
import { db } from "@/lib/supabase";
import * as shopify from "@/lib/integrations/shopify";

// Shopify sends the customer back here after they approve access. Every check must pass before anything is saved:
// the signature from Shopify, a state this customer started in the last 30 minutes, and the same shop.
export async function GET(request: NextRequest) {
  const url = request.nextUrl;
  const back = (q: string) => NextResponse.redirect(new URL(`/app/connections?${q}`, url.origin));
  const params = url.searchParams;
  const shop = shopify.normalizeShop(params.get("shop") ?? "");
  if (!shopify.shopifyConfigured() || !shop || !params.get("code") || !shopify.verifyCallback(params)) return back("failed=shopify");
  const supabase = await db();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.redirect(new URL("/login", url.origin));
  const { data: expected } = await supabase.rpc("oauth_state_take", { p_state: params.get("state") ?? "", p_provider: "shopify" });
  if (expected !== shop) return back("failed=shopify");
  try {
    const token = await shopify.exchangeCode(shop, params.get("code") as string);
    const name = await shopify.shopName(shop, token.access_token).catch(() => shop);
    const { error } = await supabase.rpc("connection_save", { p_provider: "shopify", p_label: name, p_shop: shop, p_secret: { access_token: token.access_token, scope: token.scope } });
    if (error) return back("failed=shopify");
  } catch {
    return back("failed=shopify");
  }
  return back("connected=shopify");
}
