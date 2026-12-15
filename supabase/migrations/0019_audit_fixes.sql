-- 0019: fixes from the 12 December product audit.
-- Plan features in the database, self-serve deletion, demo returns that match demo orders,
-- one recipient per drafted message, and two leftover security items.

-- 1. Plan rank: trial 0, starter 1, growth 2, pro (enterprise) 3; the owner account counts as everything.
create or replace function engine.plan_rank(p_user uuid) returns int language sql stable
set search_path = public as $$
  select case when p.role = 'owner' then 9 else case p.plan when 'starter' then 1 when 'growth' then 2 when 'enterprise' then 3 else 0 end end
  from public.profiles p where p.id = p_user
$$;

-- 2. Price-band rules only for Growth and above.
CREATE OR REPLACE FUNCTION engine.compute(p_user uuid)
 RETURNS void
 LANGUAGE plpgsql
AS $function$
declare s public.rule_settings;
begin
  select * into s from public.rule_settings where user_id = p_user;
  if s.user_id is null then
    s.min_records := 4; s.sku_share_pct := 40; s.vendor_rate_pct := 20;
    -- The price limit follows the shop's currency, so the rule can fire in a dollar or pound store.
    s.vendor_min_price := case (select currency from public.profiles where id = p_user) when 'PKR' then 5000 else 50 end;
  end if;

  delete from public.scorecards where user_id = p_user;
  insert into public.scorecards (user_id, party_type, ref, incidents, orders, refund_total, category_mix,
    score, factors, period_start, period_end)
  with long as (
    select 'vendor' party_type, vendor_ref ref, i.*, exists (select 1 from public.orders o where o.user_id = p_user and o.order_id = i.order_id) matched from public.incidents i where user_id = p_user and vendor_ref is not null
    union all select 'rider', rider_ref, i.*, exists (select 1 from public.orders o where o.user_id = p_user and o.order_id = i.order_id) matched from public.incidents i where user_id = p_user and rider_ref is not null
    union all select 'sku', sku, i.*, exists (select 1 from public.orders o where o.user_id = p_user and o.order_id = i.order_id) matched from public.incidents i where user_id = p_user and sku is not null
    union all select 'customer', customer_ref, i.*, exists (select 1 from public.orders o where o.user_id = p_user and o.order_id = i.order_id) matched from public.incidents i where user_id = p_user and customer_ref is not null
  ),
  counted as (
    select party_type, ref, category, count(*) n from long where category is not null group by 1, 2, 3
  ),
  agg as (
    select party_type, ref, count(*)::int n, coalesce(sum(refund_amount), 0) refunds,
      count(*) filter (where review_status = 'pending')::int unverified,
      count(*) filter (where review_status <> 'pending' and category = any(
        case party_type
          when 'vendor' then array['defect_quality','wrong_missing','not_as_described']
          when 'rider' then array['damaged_delivery','delivery_delay']
          when 'sku' then array['defect_quality','not_as_described','size_fit','damaged_delivery']
          else array['unusual_activity'] end))::int attributable,
      count(*) filter (where matched)::int matched_n,
      count(*) filter (where matched and review_status <> 'pending' and category = any(
        case party_type
          when 'vendor' then array['defect_quality','wrong_missing','not_as_described']
          when 'rider' then array['damaged_delivery','delivery_delay']
          when 'sku' then array['defect_quality','not_as_described','size_fit','damaged_delivery']
          else array['unusual_activity'] end))::int matched_attr,
      min(incident_date) d1, max(incident_date) d2
    from long group by 1, 2
  ),
  withorders as (
    select a.*, case a.party_type
      when 'vendor' then (select count(distinct order_id) from public.orders where user_id = p_user and vendor_ref = a.ref)
      when 'rider' then (select count(distinct order_id) from public.orders where user_id = p_user and rider_ref = a.ref)
      when 'sku' then (select count(distinct order_id) from public.orders where user_id = p_user and sku = a.ref)
      else (select count(distinct order_id) from public.orders where user_id = p_user and customer_ref = a.ref)
      end::int orders
    from agg a
  )
  select p_user, party_type, ref, n, nullif(orders, 0), refunds,
    coalesce((select jsonb_object_agg(c.category, c.n) from counted c where c.party_type = w.party_type and c.ref = w.ref), '{}'),
    case
      when n - unverified < 5 then null
      -- A rate against orders only when the returns belong to those orders; otherwise the share of
      -- returns linked to this party, so a party with mostly linked returns scores low.
      when orders >= 10 and matched_n >= 5 then round(100 * (1 - least(matched_attr::numeric / orders * 10, 1)))::int
      else round(100 * (1 - attributable::numeric / n))::int
    end,
    jsonb_build_array(
      attributable || ' of ' || n || ' records fall in categories linked to this ' ||
        case party_type when 'sku' then 'product' when 'rider' then 'courier' else party_type end ||
        case when party_type = 'customer' then ' (only unusual activity counts; change of mind does not)' else '' end,
      unverified || ' records are awaiting review and do not lower the score',
      case when orders >= 10 and matched_n >= 5 then 'Rate measured against ' || orders || ' orders; a 10% linked rate scores 0'
        when orders >= 10 then 'Most of these returns do not match an order on file, so the score is the share of returns not linked to it'
        else 'No order volume for this party, so the score is the share of its returns not linked to it' end,
      case when n - unverified < 5 then 'Fewer than 5 reviewed records: no score is given' else 'Sample size: ' || (n - unverified) || ' reviewed records' end),
    d1, d2
  from withorders w;

  insert into public.findings (user_id, rule, party_type, party_ref, category, title, severity, confidence, evidence_ids, metrics)
  with base as (select * from public.incidents where user_id = p_user and category is not null),
  sku as (
    select 'sku_cluster' rule, 'sku' party_type, b.sku party_ref, b.category,
      count(*)::int n, (select count(*) from base x where x.sku = b.sku)::int total,
      coalesce(sum(refund_amount), 0) refunds, array_agg(id) ids, null::numeric extra
    from base b where b.sku is not null and b.category not in ('unknown','unusual_activity')
    group by b.sku, b.category
    having count(*) >= s.min_records and count(*) >= s.sku_share_pct / 100.0 * (select count(*) from base x where x.sku = b.sku)
  ),
  rider as (
    select 'rider_delivery', 'rider', b.rider_ref, '', count(*) filter (where category in ('damaged_delivery','delivery_delay'))::int,
      count(*)::int, coalesce(sum(refund_amount) filter (where category in ('damaged_delivery','delivery_delay')), 0),
      array_agg(id) filter (where category in ('damaged_delivery','delivery_delay')), null::numeric
    from base b where b.rider_ref is not null group by b.rider_ref
    having count(*) filter (where category in ('damaged_delivery','delivery_delay')) >= s.min_records
      and count(*) filter (where category in ('damaged_delivery','delivery_delay')) >= 0.5 * count(*)
  ),
  vendor as (
    select 'vendor_fulfilment', 'vendor', b.vendor_ref, '', count(*) filter (where category in ('wrong_missing','defect_quality'))::int,
      count(*)::int, coalesce(sum(refund_amount) filter (where category in ('wrong_missing','defect_quality')), 0),
      array_agg(id) filter (where category in ('wrong_missing','defect_quality')), null::numeric
    from base b where b.vendor_ref is not null group by b.vendor_ref
    having count(*) filter (where category in ('wrong_missing','defect_quality')) >= s.min_records
      and count(*) filter (where category in ('wrong_missing','defect_quality')) >= 0.4 * count(*)
  ),
  vendor_orders as (
    select vendor_ref, count(distinct order_id)::int orders, avg(price) avg_price
    from public.orders where user_id = p_user and vendor_ref is not null group by vendor_ref
  ),
  price_band as (
    select 'vendor_price_band', 'vendor', b.vendor_ref, '', count(distinct b.order_id)::int, vo.orders,
      coalesce(sum(b.refund_amount), 0), array_agg(b.id),
      round(coalesce(vo.avg_price, avg(coalesce(b.price, b.refund_amount))), 2)
    from base b join vendor_orders vo on vo.vendor_ref = b.vendor_ref
    where b.order_id is not null
      -- Price-band rules are part of Growth and Pro (and always on for the owner's demo account).
      and engine.plan_rank(p_user) >= 2
    group by b.vendor_ref, vo.orders, vo.avg_price
    having vo.orders >= 10 and count(distinct b.order_id) >= s.min_records
      and count(distinct b.order_id) >= s.vendor_rate_pct / 100.0 * vo.orders
      and coalesce(vo.avg_price, avg(coalesce(b.price, b.refund_amount))) >= s.vendor_min_price
  ),
  customer as (
    select 'repeat_claims', 'customer', b.customer_ref, '', count(*)::int, count(*)::int,
      coalesce(sum(refund_amount), 0), array_agg(id), null::numeric
    from base b where b.customer_ref is not null and b.category <> 'change_of_mind' and b.review_status <> 'pending'
    group by b.customer_ref having count(*) >= greatest(5, s.min_records)
  ),
  latest as (select max(incident_date) d from base),
  spike as (
    select 'sudden_change', 'category', b.category, b.category,
      count(*) filter (where b.incident_date > l.d - 30)::int,
      count(*) filter (where b.incident_date <= l.d - 30 and b.incident_date > l.d - 60)::int,
      coalesce(sum(refund_amount) filter (where b.incident_date > l.d - 30), 0),
      array_agg(b.id) filter (where b.incident_date > l.d - 30), null::numeric
    from base b cross join latest l where b.incident_date is not null and b.category <> 'unknown'
    group by b.category
    having count(*) filter (where b.incident_date > l.d - 30) >= 5
      and count(*) filter (where b.incident_date <= l.d - 30 and b.incident_date > l.d - 60) >= 1
      and count(*) filter (where b.incident_date > l.d - 30)
        >= 2 * count(*) filter (where b.incident_date <= l.d - 30 and b.incident_date > l.d - 60)
  ),
  checked as (
    select b.id, b.refund_amount,
      not exists (select 1 from public.orders o where o.user_id = p_user and o.order_id = b.order_id
        and (o.sku = '' or b.sku is null or o.sku = b.sku)) as differs
    from base b where b.order_id is not null and exists (select 1 from public.orders where user_id = p_user)
  ),
  mismatch as (
    select 'data_mismatch', 'data', 'orders file', '',
      count(*) filter (where differs)::int, count(*)::int,
      coalesce(sum(refund_amount) filter (where differs), 0), array_agg(id) filter (where differs), null::numeric
    from checked having count(*) filter (where differs) >= 4
  ),
  every as (select * from sku union all select * from rider union all select * from vendor union all select * from price_band
    union all select * from customer union all select * from spike union all select * from mismatch)
  select p_user, rule, party_type, party_ref, category,
    case rule
      when 'sku_cluster' then party_ref || ': ' || n || ' of ' || total || ' returns are ' || public.category_label(category)
      when 'rider_delivery' then party_ref || ': ' || n || ' of ' || total || ' linked returns report damage or delay'
      when 'vendor_fulfilment' then party_ref || ': ' || n || ' of ' || total || ' returns report a wrong, missing or defective item'
      when 'vendor_price_band' then party_ref || ': ' || round(100.0 * n / total) || '% of ' || total || ' orders returned at an average price of '
        || to_char(extra, 'FM999,999,990') || ' (your limit: ' || s.vendor_rate_pct || '% above ' || to_char(s.vendor_min_price, 'FM999,999,990') || ')'
      when 'sudden_change' then 'Sudden rise: ' || public.category_label(category) || ' returns went from ' || total || ' to ' || n || ' in the latest 30 days of data'
      when 'data_mismatch' then n || ' of ' || total || ' returns do not match your orders file (unknown order ID or different SKU)'
      else party_ref || ': ' || n || ' reviewed return claims, not counting change of mind. Worth reviewing; this is not proof of misuse'
    end,
    case when rule = 'repeat_claims' then 'low' when rule = 'data_mismatch' then 'medium'
      when rule = 'vendor_price_band' then case when n >= 2 * s.vendor_rate_pct / 100.0 * total then 'high' else 'medium' end
      when n >= 8 or refunds >= 500 then 'high' when n >= 5 then 'medium' else 'low' end,
    case when rule = 'repeat_claims' then 'low' when n >= 8 then 'high' when n >= 5 then 'medium' else 'low' end,
    ids, jsonb_strip_nulls(jsonb_build_object('matching', n, 'total', total, 'refunds', refunds, 'avg_price', extra))
  from every
  on conflict (user_id, rule, party_type, party_ref, category) do update set
    title = excluded.title, severity = excluded.severity, confidence = excluded.confidence,
    evidence_ids = excluded.evidence_ids, metrics = excluded.metrics, updated_at = now();

  -- Findings this run did not produce no longer meet a rule. Keep any the user has acted on.
  delete from public.findings f
  where f.user_id = p_user and f.status = 'open' and f.updated_at < now()
    and f.action_note is null and f.owner is null
    and not exists (select 1 from public.drafts d where d.finding_id = f.id);
end $function$;

-- 3. Scheduled Monday summaries only for Starter and above.
CREATE OR REPLACE FUNCTION engine.digest_candidates(p_user text DEFAULT NULL::text)
 RETURNS SETOF jsonb
 LANGUAGE sql
AS $function$
  select engine.context('digest') || jsonb_build_object('user_id', p.id, 'input', jsonb_build_object(
    'write_in', p.report_language,
    'currency', p.currency,
    'company', p.company,
    'week_start', w.start, 'week_end', w.start + 6, 'previous_week_start', w.start - 7,
    'this_week', (select jsonb_build_object('records', count(*), 'refunds', coalesce(sum(refund_amount), 0))
      from public.incidents where user_id = p.id and coalesce(incident_date, created_at::date) between w.start and w.start + 6),
    'previous_week', (select jsonb_build_object('records', count(*), 'refunds', coalesce(sum(refund_amount), 0))
      from public.incidents where user_id = p.id and coalesce(incident_date, created_at::date) between w.start - 7 and w.start - 1),
    'top_categories', (select jsonb_agg(x) from (select public.category_label(category) category, count(*) n
      from public.incidents where user_id = p.id and category is not null and coalesce(incident_date, created_at::date) between w.start and w.start + 6
      group by category order by count(*) desc limit 3) x),
    'open_findings', (select jsonb_agg(title) from (select title from public.findings where user_id = p.id and status in ('open','investigating')
      order by case severity when 'high' then 1 when 'medium' then 2 else 3 end limit 5) x),
    'waiting_for_review', (select count(*) from public.incidents where user_id = p.id and needs_review and review_status = 'pending'),
    'drafts_waiting', (select count(*) from public.drafts where user_id = p.id and status = 'pending')))
  from public.profiles p
  -- Weeks run Monday to Sunday by return date: the week of the latest return (never later than today).
  cross join lateral (select date_trunc('week', least(current_date, coalesce(
      (select max(coalesce(incident_date, created_at::date)) from public.incidents where user_id = p.id
        and coalesce(incident_date, created_at::date) <= current_date), current_date)))::date start) w
  -- Scheduled summaries go only to plans that include them (Starter and above); a summary on request is checked by the website.
  where case when nullif(p_user, '') is null then p.monitoring_enabled and engine.plan_rank(p.id) >= 1 else p.id = p_user::uuid end
$function$;

-- 4. Sample returns and the demo store share order IDs.
-- A return from a sample file whose order is unknown is pointed at a delivered demo order for the same product,
-- placed before the return. Real files are never touched.
create or replace function engine.sample_order_for(p_user uuid, p_sku text, p_order text, p_date date) returns text
language sql stable set search_path = public as $$
  select o.order_id from public.orders o
  where o.user_id = p_user and o.source = 'demo' and o.sku = p_sku and o.outcome = 'delivered'
    and o.order_date <= coalesce(p_date, current_date) - 2
  order by md5(coalesce(p_order, '') || o.order_id) limit 1
$$;

create or replace function engine.link_sample_on_insert() returns trigger language plpgsql
set search_path = public as $$
declare picked text;
begin
  if new.upload_id is null or new.sku is null then return new; end if;
  if not exists (select 1 from public.uploads u where u.id = new.upload_id and u.is_sample) then return new; end if;
  if new.order_id is not null and exists (select 1 from public.orders o where o.user_id = new.user_id and o.order_id = new.order_id and o.sku = new.sku) then
    return new;
  end if;
  picked := engine.sample_order_for(new.user_id, new.sku, new.order_id, new.incident_date);
  if picked is not null then new.order_id := picked; end if;
  return new;
end $$;

drop trigger if exists link_sample_returns on public.incidents;
create trigger link_sample_returns before insert on public.incidents
  for each row execute function engine.link_sample_on_insert();

create or replace function engine.link_sample_returns(p_user uuid) returns int language plpgsql
set search_path = public as $$
declare n int;
begin
  update public.incidents i set order_id = engine.sample_order_for(p_user, i.sku, i.order_id, i.incident_date)
  from public.uploads u
  where u.id = i.upload_id and u.is_sample and i.user_id = p_user and i.sku is not null
    and not exists (select 1 from public.orders o where o.user_id = p_user and o.order_id = i.order_id and o.sku = i.sku)
    and engine.sample_order_for(p_user, i.sku, i.order_id, i.incident_date) is not null;
  get diagnostics n = row_count;
  if n > 0 then perform engine.compute(p_user); end if;
  return n;
end $$;

CREATE OR REPLACE FUNCTION public.load_demo_store()
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare uid uuid := auth.uid(); n int;
begin
  if uid is null then raise exception 'Sign in first'; end if;
  perform clear_demo_store();
  perform setseed(0.42);

  insert into products (user_id, sku, name, category, vendor_ref, unit_cost, price, packaging_cost, lead_time_days, safety_days, is_demo) values
    (uid, 'TEE-BLK-M', 'Black tee (M)', 'Fashion', 'Northline Supply', 7, 19, 0.6, 21, 7, true),
    (uid, 'JKT-OLV-L', 'Olive field jacket (L)', 'Fashion', 'Northline Supply', 32, 75, 1.5, 30, 10, true),
    (uid, 'LMP-DSK-02', 'Desk lamp', 'Home', 'Brightway', 34, 41, 2.0, 25, 7, true),
    (uid, 'MUG-CER-01', 'Ceramic mug set', 'Home', 'Kiln & Co', 9, 28, 1.8, 18, 7, true),
    (uid, 'SNK-WHT-42', 'White sneaker (42)', 'Footwear', 'Stride Works', 26, 63, 1.0, 28, 10, true),
    (uid, 'SRM-VTC-30', 'Vitamin C serum 30ml', 'Beauty', 'Glow Labs', 6, 24, 0.4, 14, 5, true),
    (uid, 'CAP-NVY-01', 'Navy cap', 'Fashion', 'Northline Supply', 4, 14, 0.3, 21, 7, true)
  on conflict (user_id, sku) do update set name = excluded.name, category = excluded.category, vendor_ref = excluded.vendor_ref,
    unit_cost = excluded.unit_cost, price = excluded.price, packaging_cost = excluded.packaging_cost,
    lead_time_days = excluded.lead_time_days, safety_days = excluded.safety_days, is_demo = true;

  insert into cost_settings (user_id, platform_fee_pct, cod_fee_pct, default_shipping_cost, reverse_shipping_cost, return_handling_cost, writeoff_pct)
  values (uid, 3, 2, 2.5, 2.5, 1, 100)
  on conflict (user_id) do nothing;

  insert into fixed_costs (user_id, month, label, amount, is_demo)
  select uid, m::date, l, a, true
  from generate_series(date '2025-09-01', date '2026-11-01', interval '1 month') m,
       (values ('Warehouse rent', 400), ('Staff', 900), ('Ads', 600)) v(l, a);

  -- Daily sales by product with seasonal peaks (winter for jackets, gifting for mugs, Eid and 11.11 for fashion).
  insert into orders (user_id, order_id, sku, quantity, price, discount, delivery_charge, shipping_cost, payment_method, city, outcome,
    order_date, vendor_ref, rider_ref, customer_ref, remitted_at, source)
  select uid, 'DM-' || to_char(d, 'YYMMDD') || '-' || p.sku || '-' || g, p.sku,
    case when random() < 0.15 then 2 else 1 end, p.price,
    case when extract(month from d) = 11 and extract(day from d) between 11 and 30 then round(p.price * 0.1, 2) else 0 end,
    0, case c.courier when 'Rapid Riders' then 2.4 when 'Metro Express' then 2.1 else 2.8 end,
    case when random() < 0.72 then 'cod' else 'prepaid' end, c.city,
    'delivered', d::date, p.vendor_ref, c.courier, 'C-' || (1000 + floor(random() * 900))::int, null, 'demo'
  from generate_series(date '2025-09-01', date '2026-12-07', interval '1 day') d
  cross join products p
  cross join lateral generate_series(1, greatest(0, round(
      (case p.sku when 'TEE-BLK-M' then 2.2 when 'JKT-OLV-L' then 0.9 when 'LMP-DSK-02' then 1.1 when 'MUG-CER-01' then 1.0
                  when 'SNK-WHT-42' then 0.8 when 'SRM-VTC-30' then 1.4 else 0 end)
      * case
          when p.sku = 'JKT-OLV-L' and extract(month from d) in (11, 12, 1) then 2.6
          when p.sku = 'MUG-CER-01' and (extract(month from d) = 12 or (extract(month from d) = 11 and extract(day from d) >= 11)) then 2.4
          when p.category = 'Fashion' and d between date '2026-03-01' and date '2026-03-21' then 2.2
          when extract(month from d) = 11 and extract(day from d) between 11 and 13 then 2.0
          else 1 end
      * (0.6 + random() * 0.8))::int)) g
  cross join lateral (
    select (array['Lahore','Lahore','Karachi','Karachi','Islamabad','Faisalabad','Multan','Peshawar'])[1 + floor(random() * 8 + 0 * g)::int] city,
           (array['Rapid Riders','Metro Express','City Courier'])[1 + floor(random() * 3 + 0 * g)::int] courier
  ) c
  where p.user_id = uid and p.is_demo and p.sku <> 'CAP-NVY-01'
  on conflict (user_id, order_id, sku) do nothing;

  -- Outcomes: refusals are COD-only and vary by city and courier; the last five days are still on the road.
  update orders o set outcome = case
      when o.order_date > date '2026-12-02' then 'pending'
      when o.payment_method = 'cod' and random() < (0.07
        + case o.city when 'Peshawar' then 0.14 when 'Multan' then 0.08 when 'Karachi' then 0.04 else 0 end
        + case o.rider_ref when 'Metro Express' then 0.06 else 0 end) then 'refused'
      else 'delivered' end
  where o.user_id = uid and o.source = 'demo';

  -- Couriers pay COD within two weeks, except Metro Express, which is behind.
  update orders o set remitted_at = o.order_date + 10
  where o.user_id = uid and o.source = 'demo' and o.payment_method = 'cod' and o.outcome = 'delivered'
    and (o.order_date < date '2026-11-20' and (o.rider_ref <> 'Metro Express' or o.order_date < date '2026-10-15'));

  -- Stock received from vendors, sized to leave a set number of days of cover per product:
  -- the tee and jacket need ordering now, the lamp soon, the rest are fine.
  insert into stock_movements (user_id, sku, quantity, kind, note, moved_at, is_demo)
  select uid, l.sku, greatest(0, -l.on_hand + ceil(coalesce(d.daily, 0) * t.days))::int, 'received', 'Demo purchase orders', date '2025-08-25', true
  from stock_levels(uid) l
  join (values ('TEE-BLK-M', 9), ('JKT-OLV-L', 12), ('LMP-DSK-02', 28), ('MUG-CER-01', 45), ('SNK-WHT-42', 60), ('SRM-VTC-30', 50)) t(sku, days) on t.sku = l.sku
  left join (select sku, sum(quantity)::numeric / 30 daily from orders where user_id = uid and order_date > date '2026-12-07' - 30 group by sku) d on d.sku = l.sku;
  insert into stock_movements (user_id, sku, quantity, kind, note, moved_at, is_demo)
  values (uid, 'CAP-NVY-01', 140, 'received', 'Demo purchase order', date '2026-06-01', true);

  -- Sample returns uploaded before the demo store now point at demo orders, so the demo shows a return rate.
  perform engine.link_sample_returns(uid);

  select count(*) into n from orders where user_id = uid and source = 'demo';
  return jsonb_build_object('orders', n);
end $function$;

-- 5. Self-serve deletion.
create policy "uploads own delete" on storage.objects for delete to authenticated
  using (bucket_id = 'uploads' and (storage.foldername(name))[1] = auth.uid()::text);

create or replace function public.delete_upload(p_id uuid) returns void language plpgsql security definer
set search_path = public as $$
declare uid uuid := auth.uid();
begin
  if uid is null then raise exception 'Sign in first'; end if;
  delete from public.uploads where id = p_id and user_id = uid and status not in ('mapping', 'analyzing');
  if not found then raise exception 'That file was not found, or it is still being read.'; end if;
  perform engine.compute(uid);
end $$;

-- Deleting the sign-in removes the profile, and every table keyed to it cascades.
create or replace function public.delete_account() returns void language plpgsql security definer
set search_path = public as $$
declare uid uuid := auth.uid();
begin
  if uid is null then raise exception 'Sign in first'; end if;
  if (select role from public.profiles where id = uid) = 'owner' then raise exception 'The owner account cannot be deleted here.'; end if;
  -- Nothing is logged for an account that is being removed (the activity log goes with it).
  perform set_config('rs.undoing', '1', true);
  delete from auth.users where id = uid;
end $$;

revoke execute on function public.delete_upload(uuid), public.delete_account() from public, anon;
grant execute on function public.delete_upload(uuid), public.delete_account() to authenticated;

-- 6. One recipient per drafted message.
update public.prompts set body = body || E'\n\nThe recipient is exactly one party: the single vendor or courier the evidence points to most, or Internal team. Never address two parties in one message.'
where active and name = 'investigate' and body not like '%exactly one party%';

-- 7. The owner's numbers page shows which model is live.
CREATE OR REPLACE FUNCTION public.economics()
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare ref jsonb; rin numeric; rout numeric;
begin
  if not is_owner() then raise exception 'Owner only'; end if;
  select value into ref from app_settings where key = 'reference_price';
  rin := (ref->>'input_per_m')::numeric; rout := (ref->>'output_per_m')::numeric;
  return jsonb_build_object(
    'usd_pkr', (select value from app_settings where key = 'usd_pkr'),
    'model', (select value from app_settings where key = 'model'),
    'fixed_costs_usd', (select value from app_settings where key = 'fixed_costs_usd'),
    'reference_price', ref,
    'manual_minutes_per_record', (select value from app_settings where key = 'manual_minutes_per_record'),
    'hourly_cost_usd', (select value from app_settings where key = 'hourly_cost_usd'),
    'price_usd', (select price_usd from plan_limits where plan = 'growth'),
    'growth_limit', (select monthly_records from plan_limits where plan = 'growth'),
    'steps', coalesce((select jsonb_agg(x order by x.workflow) from (
      select workflow, count(*)::int as calls, round(avg(input_tokens)) as avg_input,
        round(avg(output_tokens)) as avg_output, avg(cost_usd) as avg_cost_usd,
        avg(input_tokens * rin / 1e6 + output_tokens * rout / 1e6) as avg_reference_usd,
        count(*) filter (where status = 'error')::int as errors
      from ai_runs group by workflow) x), '[]'),
    'per_run', (select jsonb_build_object(
        'runs', count(*), 'input', avg(i), 'output', avg(o), 'records', avg(n),
        'cost_usd', avg(c), 'reference_usd', avg(i * rin / 1e6 + o * rout / 1e6))
      from (select upload_id, sum(input_tokens) i, sum(output_tokens) o, sum(cost_usd) c,
              coalesce(sum(records) filter (where workflow = 'classify'), 0) n
            from ai_runs where upload_id is not null and status = 'ok'
            group by upload_id having count(*) filter (where workflow = 'classify') > 0) t),
    'month', (select jsonb_build_object(
        'active_customers', count(distinct user_id),
        'cost_usd', coalesce(sum(cost_usd), 0),
        'reference_usd', coalesce(sum(input_tokens * rin / 1e6 + output_tokens * rout / 1e6), 0),
        'classified_records', coalesce(sum(records) filter (where workflow = 'classify'), 0))
      from ai_runs where created_at >= date_trunc('month', now()) and user_id is not null)
  );
end $function$;

-- 8. Leftovers from the security scan: row security on the sales calendar as on the live database,
-- and the sign-up trigger function is not callable from outside.
alter table public.sales_events enable row level security;
revoke execute on function public.handle_new_user() from public, anon, authenticated;
