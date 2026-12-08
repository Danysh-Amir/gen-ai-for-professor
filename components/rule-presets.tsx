"use client";

// Starting points by kind of catalogue. They only fill the fields below; nothing is saved until "Save rules".
const PRESETS = [
  { name: "Fashion and shoes", note: "Size returns are common, so the bar is higher.", values: { min_records: 5, sku_share_pct: 50, vendor_rate_pct: 25, vendor_min_price: 2000 } },
  { name: "Electronics", note: "Returns are rarer and costlier, so flag early.", values: { min_records: 3, sku_share_pct: 30, vendor_rate_pct: 8, vendor_min_price: 5000 } },
  { name: "Home and kitchen", note: "Breakage in transit is the usual cause.", values: { min_records: 4, sku_share_pct: 40, vendor_rate_pct: 12, vendor_min_price: 1500 } },
  { name: "Beauty", note: "Low return rates; any cluster matters.", values: { min_records: 3, sku_share_pct: 35, vendor_rate_pct: 6, vendor_min_price: 1000 } },
];

export function RulePresets() {
  const apply = (event: React.MouseEvent<HTMLButtonElement>, values: Record<string, number>) => {
    const form = event.currentTarget.form;
    if (!form) return;
    for (const [name, value] of Object.entries(values)) {
      const input = form.elements.namedItem(name);
      if (input instanceof HTMLInputElement) input.value = String(value);
    }
  };
  return (
    <fieldset>
      <legend className="label">Start from a preset</legend>
      <div className="flex flex-wrap gap-2">
        {PRESETS.map((p) => (
          <button key={p.name} type="button" title={p.note} onClick={(e) => apply(e, p.values)} className="btn-quiet">{p.name}</button>
        ))}
      </div>
      <p className="mt-2 text-xs text-muted">Presets are starting points in your files&apos; currency. Adjust them to your own numbers before saving.</p>
    </fieldset>
  );
}
