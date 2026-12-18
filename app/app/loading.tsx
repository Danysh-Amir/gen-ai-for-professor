/** Shown the instant a tab is clicked, while the server gathers that page's figures. */
export default function Loading() {
  return (
    <div role="status" aria-label="Loading" className="animate-none">
      <div className="skel mb-3 h-4 w-24 rounded-md" />
      <div className="skel mb-8 h-10 w-72 rounded-xl" />
      <div className="mb-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {[0, 1, 2, 3].map((i) => <div key={i} className="skel h-[132px]" />)}
      </div>
      <div className="grid gap-5 lg:grid-cols-12">
        <div className="skel h-72 lg:col-span-7" />
        <div className="skel h-72 lg:col-span-5" />
      </div>
      <span className="sr-only">Loading…</span>
    </div>
  );
}
