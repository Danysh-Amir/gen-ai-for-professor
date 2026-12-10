"use client";

// Starting points by kind of catalogue. They only fill the fields below; nothing is saved until "Save rules".
// Price limits per preset in rupees, and in pounds, dollars or euros.
const PRESETS = [
  { name: "Fashion and shoes", note: "Size returns are common, so the bar is higher.", values: { min_records: 5, sku_share_pct: 50, vendor_rate_pct: 25 }, price: { PKR: 2000, other: 50 } },
  { name: "Electronics", note: "Returns are rarer and costlier, so flag early.", values: { min_records: 3, sku_share_pct: 30, vendor_rate_pct: 8 }, price: { PKR: 5000, other: 120 } },
  { name: "Home and kitchen", note: "Breakage in transit is the usual cause.", values: { min_records: 4, sku_share_pct: 40, vendor_rate_pct: 12 }, price: { PKR: 1500, other: 40 } },
  { name: "Beauty", note: "Low return rates; any cluster matters.", values: { min_records: 3, sku_share_pct: 35, vendor_rate_pct: 6 }, price: { PKR: 1000, other: 25 } },
];

export function RulePresets({ currency }: { currency: string }) {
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
          <button key={p.name} type="button" title={p.note} onClick={(e) => apply(e, { ...p.values, vendor_min_price: currency === "PKR" ? p.price.PKR : p.price.other })} className="btn-quiet">{p.name}</button>
        ))}
      </div>
      <p className="mt-2 text-xs text-muted">Presets are starting points in {currency}. Adjust them to your own numbers before saving.</p>
    </fieldset>
  );
}
