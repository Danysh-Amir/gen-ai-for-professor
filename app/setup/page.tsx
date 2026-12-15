import { redirect } from "next/navigation";
import { SiteHeader } from "@/components/site";
import { SUPABASE_KEY, SUPABASE_URL } from "@/lib/supabase";

export default function Setup() {
  // This notice is only for a site that is missing its configuration; a working site goes home.
  if (SUPABASE_URL && SUPABASE_KEY) redirect("/");
  return (
    <>
      <SiteHeader />
      <main className="mx-auto max-w-lg px-4 py-16">
        <h1 className="text-xl font-semibold">Sign-in is temporarily unavailable</h1>
        <p className="mt-2 text-sm text-muted">The site is missing part of its configuration. Please try again later.</p>
      </main>
    </>
  );
}
