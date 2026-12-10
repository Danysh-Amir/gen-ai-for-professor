import Link from "next/link";
import { Suspense } from "react";
import { signOut } from "@/app/auth-actions";
import { Nav } from "@/components/nav";
import { Wordmark } from "@/components/site";
import { requireUser, type Usage } from "@/lib/session";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const { supabase, profile } = await requireUser();
  const [usageResult, review, drafts, plan] = await Promise.all([
    supabase.rpc("usage_summary"),
    supabase.from("incidents").select("id", { count: "exact", head: true }).eq("user_id", profile.id).eq("needs_review", true).eq("review_status", "pending"),
    supabase.from("drafts").select("id", { count: "exact", head: true }).eq("user_id", profile.id).eq("status", "pending"),
    supabase.rpc("stock_plan"),
  ]);
  const restock = ((plan.data as { items?: { status: string }[] } | null)?.items ?? []).filter((i) => i.status === "order now").length;
  const usage = usageResult.data as Usage | null;
  const share = usage ? Math.min(100, (usage.used / usage.limit) * 100) : 0;
  const groups = [
    {
      items: [
        { href: "/app", label: "Dashboard", icon: "dashboard", exact: true },
        { href: "/app/profit", label: "Profit", icon: "profit" },
      ],
    },
    {
      title: "Sell",
      items: [
        { href: "/app/sales", label: "Sales", icon: "sales" },
        { href: "/app/products", label: "Products", icon: "products" },
        { href: "/app/stock", label: "Stock", icon: "stock", count: restock ?? 0, urgent: true },
        { href: "/app/partners", label: "Vendors and couriers", icon: "partners" },
      ],
    },
    {
      title: "Deliver",
      items: [
        { href: "/app/cod", label: "Cash on delivery", icon: "cod" },
        { href: "/app/couriers", label: "Couriers by city", icon: "couriers" },
      ],
    },
    {
      title: "Returns",
      items: [
        { href: "/app/incidents?view=review", label: "Review queue", icon: "review", count: review.count ?? 0, urgent: true },
        { href: "/app/findings", label: "Findings", icon: "findings" },
        { href: "/app/approvals", label: "Approvals", icon: "approvals", count: drafts.count ?? 0 },
        { href: "/app/incidents", label: "All returns", icon: "returns" },
        { href: "/app/scorecards", label: "Scorecards", icon: "scorecards" },
        { href: "/app/digests", label: "Weekly summaries", icon: "digests" },
      ],
    },
    {
      title: "Data",
      items: [
        { href: "/app/uploads", label: "Uploads", icon: "uploads" },
        { href: "/app/connections", label: "Connections", icon: "connections" },
        { href: "/app/costs", label: "Costs", icon: "costs" },
        { href: "/app/activity", label: "Activity", icon: "activity" },
        { href: "/app/settings", label: "Plan and settings", icon: "settings" },
        ...(profile.role === "owner" ? [{ href: "/admin", label: "Owner admin", icon: "admin" }] : []),
      ],
    },
  ];
  return (
    <div className="md:flex md:min-h-screen">
      <aside className="border-b border-line bg-canvas p-3 md:sticky md:top-0 md:flex md:h-screen md:w-60 md:shrink-0 md:flex-col md:gap-6 md:overflow-y-auto md:border-r md:border-b-0 md:px-3 md:py-4">
        <div className="mb-3 flex items-center justify-between px-1 md:mb-0">
          <Wordmark href="/app" />
          <form action={signOut} className="md:hidden"><button className="text-sm text-muted">Sign out</button></form>
        </div>
        <Suspense fallback={<div className="md:flex-1" />}><Nav groups={groups} /></Suspense>
        <div className="mt-auto hidden md:block">
          {usage && (
            <div className="rounded-xl border border-line bg-surface p-3 text-xs">
              <div className="flex items-baseline justify-between gap-2">
                <span className="text-muted">{usage.label}</span>
                <span className="tnum"><span className="font-semibold text-ink">{usage.used}</span><span className="text-muted"> / {usage.limit}</span></span>
              </div>
              <div className="mt-2 h-1 overflow-hidden rounded-full bg-line-strong">
                <div className={`h-full rounded-full ${share >= 100 ? "bg-danger" : share >= 80 ? "bg-warn" : "bg-accent"}`} style={{ width: `${share}%` }} />
              </div>
              <p className="mt-2 text-muted">records this month</p>
              {(profile.plan === "trial" || profile.plan === "starter") && <Link href="/app/settings" className="link mt-2 inline-block font-medium">{profile.plan === "trial" ? "Choose a plan →" : "Upgrade to Growth →"}</Link>}
            </div>
          )}
          <div className="mt-3 flex items-center justify-between gap-2 px-1 text-xs">
            <span className="truncate text-muted">{profile.company || profile.email}</span>
            <form action={signOut}><button className="text-muted transition-colors hover:text-ink">Sign out</button></form>
          </div>
        </div>
      </aside>
      <main className="min-w-0 flex-1 px-4 py-6 md:px-10 md:py-10"><div className="mx-auto max-w-5xl">{children}</div></main>
    </div>
  );
}
