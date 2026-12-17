-- 0027: figures for the profit simulator. One row per city, courier, vendor and payment method over the last
-- 90 days of orders (counted back from the newest order, so older demo data still works), plus refunds per vendor.
-- The page does the what-if arithmetic in the browser so sliders respond instantly. Safe to re-run.

create or replace function public.simulator_data(p_days int default 90) returns jsonb
language sql stable security definer set search_path = public as $$
  with lastd as (select max(order_date) d from orders where user_id = auth.uid()),
  win as (select d - greatest(least(coalesce(p_days, 90), 365), 14) + 1 f, d t from lastd),
  s as (select * from sale_lines(auth.uid(), (select f from win), (select t from win)) where outcome <> 'pending'),
  r as (select rl.refund, rl.cost, i.vendor_ref from return_lines(auth.uid(), (select f from win), (select t from win)) rl
        join incidents i on i.id = rl.incident_id)
  select jsonb_build_object(
    'from', (select f from win), 'to', (select t from win),
    'days', (select t - f + 1 from win),
    'segments', coalesce((select jsonb_agg(x) from (
      select coalesce(nullif(btrim(city), ''), 'Unknown') city, coalesce(nullif(btrim(rider_ref), ''), 'Unknown') courier,
        coalesce(nullif(btrim(vendor_ref), ''), 'Unknown') vendor, coalesce(payment_method, 'prepaid') pm,
        count(*) n,
        count(*) filter (where outcome = 'refused') refused,
        round(sum(revenue), 2) revenue, round(sum(cogs), 2) cogs, round(sum(shipping), 2) shipping,
        round(sum(packaging), 2) packaging, round(sum(fees), 2) fees,
        round(sum(shipping + packaging) filter (where outcome = 'refused'), 2) refused_cost
      from s group by 1, 2, 3, 4) x), '[]'::jsonb),
    'vendor_returns', coalesce((select jsonb_object_agg(v, jsonb_build_object('refunds', refunds, 'cost', cost)) from (
      select coalesce(nullif(btrim(vendor_ref), ''), 'Unknown') v, round(sum(refund), 2) refunds, round(sum(cost), 2) cost from r group by 1) y), '{}'::jsonb),
    'fixed_monthly', coalesce((select round(avg(t), 2) from (select sum(amount) t from fixed_costs where user_id = auth.uid() group by month) z), 0),
    'cod_fee_pct', coalesce((select cod_fee_pct from cost_settings where user_id = auth.uid()), 0)
  )
$$;
revoke all on function public.simulator_data(int) from public, anon;
grant execute on function public.simulator_data(int) to authenticated;
