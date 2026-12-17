import { Simulator, type SimData } from "@/components/simulator";
import { Empty, PageHeader } from "@/components/ui";
import { requireUser } from "@/lib/session";

export default async function SimulatorPage() {
  const { supabase, profile } = await requireUser();
  const { data, error } = await supabase.rpc("simulator_data", { p_days: 90 });
  if (error) throw new Error("simulator");
  const sim = data as SimData;
  return (
    <>
      <PageHeader title="What if" description="Try changes before making them: a different courier per city, a prepaid discount, new prices or dropping a vendor. The figures come from your own last 90 days of orders and returns." />
      {sim.segments.length ? <Simulator data={sim} currency={profile.currency ?? "USD"} />
        : <Empty title="No orders yet" body="The simulator needs delivered or refused orders. Import your orders or load the demo store first." href="/app/uploads" cta="Go to uploads" />}
    </>
  );
}
