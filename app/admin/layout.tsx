import { Nav } from "@/components/nav";
import { Wordmark } from "@/components/site";
import { requireOwner } from "@/lib/session";

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  await requireOwner();
  return (
    <div className="md:flex md:min-h-screen">
      <aside className="border-b border-line bg-canvas p-3 md:w-60 md:shrink-0 md:border-r md:border-b-0 md:px-3 md:py-4">
        <div className="mb-3 px-1 md:mb-6"><Wordmark href="/app" /></div>
        <Nav groups={[{
          title: "Owner admin",
          items: [
            { href: "/admin", label: "Customers and failures", icon: "admin", exact: true },
            { href: "/admin/economics", label: "The numbers", icon: "scorecards" },
            { href: "/app", label: "Back to app", icon: "returns", exact: true },
          ],
        }]} />
      </aside>
      <main className="min-w-0 flex-1 px-4 py-6 md:px-10 md:py-10"><div className="mx-auto max-w-5xl">{children}</div></main>
    </div>
  );
}
