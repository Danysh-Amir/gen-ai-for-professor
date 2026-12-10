-- 0016: clearer AI text and summaries, fairer scorecards.
-- Weekly summaries count returns by return date in fixed Monday-to-Sunday weeks and replace an
-- earlier summary of the same week. AI text uses plain words, and investigations flag reasons that
-- do not fit the product. Scorecards only measure against orders the returns belong to. Write-offs
-- use the cost at the time of sale. Safe to re-run.

-- Small helpers -----------------------------------------------------------------
create or replace function engine.count_text(n bigint, one text, many text) returns text language sql immutable as $$
  select n || ' ' || case when n = 1 then one else many end
$$;

create or replace function engine.money_text(p_user uuid, amount numeric) returns text language sql stable as $$
  select case c when 'GBP' then '£' when 'EUR' then '€' when 'PKR' then 'Rs ' else '$' end
    || case when amount < 0 then '-' else '' end
    || to_char(abs(amount), case when c = 'PKR' then 'FM999,999,999,990' else 'FM999,999,999,990.00' end)
  from (select coalesce((select currency from public.profiles where id = p_user), 'USD') c) x
$$;

-- Weekly summaries -------------------------------------------------------------------
create or replace function engine.digest_candidates(p_user text default null) returns setof jsonb language sql as $$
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
  where case when nullif(p_user, '') is null then p.monitoring_enabled else p.id = p_user::uuid end
$$;

create or replace function engine.digest_save(p jsonb) returns jsonb language plpgsql as $$
declare txt text; m jsonb := p->'input'; uid uuid := (p->>'user_id')::uuid;
  d1 date := coalesce((p->'input'->>'week_start')::date, current_date - 6);
  d2 date := coalesce((p->'input'->>'week_end')::date, current_date);
begin
  perform engine.log_ai(uid, 'digest', null, null, p->'response', p->>'version', null);
  txt := engine.content(p->'response')->>'summary';
  if txt is null then
    txt := 'Week of ' || to_char(d1, 'FMDD Mon YYYY') || ': ' || engine.count_text((m->'this_week'->>'records')::bigint, 'return', 'returns')
      || '. Previous week: ' || (m->'previous_week'->>'records') || '. A written summary was not available, so only the figures are shown.';
    insert into public.workflow_errors (user_id, source, node, message)
    values (uid, 'RS 5 Weekly digest', 'Summary', 'Model summary unavailable; saved figures only');
  end if;
  -- One summary per week: a new request for the same week replaces the old one.
  delete from public.digests where user_id = uid and period_start = d1;
  insert into public.digests (user_id, period_start, period_end, metrics, summary, trigger)
  values (uid, d1, d2, m, left(txt, 2000), coalesce(p->>'trigger', 'schedule'));
  return jsonb_build_object('ok', true);
end $$;

-- Plain words in AI text; investigations check that reasons fit the product ------------------
update public.prompts set body = replace(body, 'Reply with JSON only', $t$Write for a shop owner in plain words. Never show field names or codes such as verified_by_person, rider_ref, vendor_ref, customer_ref, order_id, sku, refund_amount or category codes like damaged_delivery; say "checked by a person", "courier", "vendor", "customer", "order number", "product code", "refund" and "damaged in delivery" instead.
Reply with JSON only$t$)
where active and name in ('explain', 'investigate', 'digest') and body not like '%Write for a shop owner in plain words%';

update public.prompts set body = replace(body, 'issues: up to four short plain-English notes', $t$issues: call fields by plain names (courier, vendor, customer, order number, product code, refund amount), never by their codes. issues: up to four short plain-English notes$t$)
where active and name = 'mapping' and body not like '%call fields by plain names%';

update public.prompts set body = replace(body, 'Reply with JSON only', $t$Before writing, check each record's reason against the product it names. If a reason cannot apply to that product (for example a zip or stitching problem on a desk lamp), treat it as a likely data entry error: list it under missing_information, leave it out of confirmed_facts and the message, and say so in the summary.
Reply with JSON only$t$)
where active and name = 'investigate' and body not like '%cannot apply to that product%';

-- Write-offs at the cost of the sale -----------------------------------------------------
create or replace function public.return_lines(uid uuid, p_from date, p_to date)
returns table (incident_id uuid, sku text, category text, incident_date date, refund numeric,
  reverse_shipping numeric, handling numeric, writeoff numeric, cost numeric)
language sql stable security definer set search_path = public as $$
  select i.id, i.sku, i.category, coalesce(i.incident_date, i.created_at::date), coalesce(i.refund_amount, 0),
    coalesce(cs.reverse_shipping_cost, 0), coalesce(cs.return_handling_cost, 0),
    case when i.category in ('damaged_delivery','defect_quality') then coalesce(oc.unit_cost, p.unit_cost, 0) * coalesce(cs.writeoff_pct, 100) / 100 else 0 end,
    coalesce(cs.reverse_shipping_cost, 0) + coalesce(cs.return_handling_cost, 0)
      + case when i.category in ('damaged_delivery','defect_quality') then coalesce(oc.unit_cost, p.unit_cost, 0) * coalesce(cs.writeoff_pct, 100) / 100 else 0 end
  from incidents i
  left join products p on p.user_id = i.user_id and p.sku = i.sku
  -- Stock written off is valued at what it cost when it was sold, like the sale itself.
  left join lateral (select o.unit_cost from orders o where o.user_id = i.user_id and o.order_id = i.order_id and o.sku = i.sku limit 1) oc on true
  left join cost_settings cs on cs.user_id = i.user_id
  where i.user_id = uid
    and (p_from is null or coalesce(i.incident_date, i.created_at::date) >= p_from)
    and (p_to is null or coalesce(i.incident_date, i.created_at::date) <= p_to)
$$;

-- Activity log: money in the shop's currency; removing a stock move closes its own entry --------
create or replace function public.delete_sale(p_order text, p_sku text) returns uuid
language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid(); o orders;
begin
  if uid is null then raise exception 'Sign in first'; end if;
  delete from orders where user_id = uid and order_id = p_order and sku = coalesce(p_sku, '') returning * into o;
  if not found then raise exception 'That sale no longer exists.'; end if;
  return engine.log(uid, 'sale_deleted', 'Deleted sale ' || o.order_id || ' (' || o.sku || ', ' || engine.money_text(uid, coalesce(o.quantity * o.price - o.discount, 0)) || ')',
    jsonb_build_object('old', to_jsonb(o)));
end $$;

create or replace function public.mark_remitted(p_courier text) returns int
language plpgsql security definer set search_path = public as $$
declare n int; ids jsonb; total numeric;
begin
  select coalesce(jsonb_agg(id), '[]'), coalesce(sum(quantity * coalesce(price, 0) - discount + delivery_charge), 0) into ids, total
  from orders where user_id = auth.uid() and rider_ref = p_courier and payment_method = 'cod' and outcome = 'delivered' and remitted_at is null;
  update orders set remitted_at = current_date
  where user_id = auth.uid() and id in (select (jsonb_array_elements_text(ids))::uuid);
  get diagnostics n = row_count;
  if n > 0 then
    perform engine.log(auth.uid(), 'cod_paid', 'Marked ' || n || ' orders from ' || p_courier || ' as paid (' || engine.money_text(auth.uid(), total) || ')', jsonb_build_object('orders', ids));
  end if;
  return n;
end $$;

create or replace function public.remove_stock_move(p_id uuid) returns void
language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid(); m stock_movements;
begin
  select * into m from stock_movements where id = p_id and user_id = uid;
  if not found then raise exception 'That stock move no longer exists.'; end if;
  -- Removing a mistaken entry always restores the records, even if that shows a shortfall.
  delete from stock_movements where id = m.id;
  -- The entry that recorded this move can no longer be undone on its own.
  update activity_log set undone_at = now() where user_id = uid and action = 'stock_moved' and data->>'id' = m.id::text and undone_at is null;
  perform engine.log(uid, 'stock_move_removed', 'Removed a stock move of ' || m.quantity || ' units of ' || m.sku, jsonb_build_object('old', to_jsonb(m)));
end $$;

-- File checks: "1 repeated row", not "1 repeated rows" ----------------------------------------
create or replace function engine.validate(p_upload uuid, m jsonb, p_kind text) returns jsonb
language plpgsql stable as $$
declare s record; issues jsonb := '[]';
begin
  select count(*) total,
    count(*) filter (where order_id is null) no_order,
    count(*) filter (where reason_raw is null and notes_raw is null) no_text,
    count(*) - count(distinct dedupe_key) dupes,
    count(*) filter (where refund_raw is not null and refund_amount is null) bad_amount,
    count(*) filter (where date_raw is not null and incident_date is null) bad_date
  into s from engine.mapped_rows(p_upload, m);

  if p_kind = 'returns' then
    if m->>'reason' is null and m->>'notes' is null then
      issues := issues || jsonb_build_object('level','error','message','Missing: a column saying why each item came back (a return reason, comment or note). The AI needs it to sort returns into causes. Pick it below if we missed it, or add a file that has it.');
    end if;
    if m->>'order_id' is null and m->>'sku' is null then
      issues := issues || jsonb_build_object('level','error','message','Missing: an order number or product code (SKU). Without one, returns cannot be traced or counted once. Pick it below if we missed it, or add a file that has it.');
    end if;
    if (m->>'reason' is not null or m->>'notes' is not null) and s.no_text > 0 then
      issues := issues || jsonb_build_object('level','warning','message', engine.count_text(s.no_text, 'row has', 'rows have') || ' no reason or notes and will be skipped.');
    end if;
    if m->>'vendor_ref' is null then issues := issues || jsonb_build_object('level','warning','message','No supplier or vendor column, so supplier scorecards will be empty. Everything else still works.'); end if;
    if m->>'rider_ref' is null then issues := issues || jsonb_build_object('level','warning','message','No courier column, so courier scorecards will be empty. Everything else still works.'); end if;
    if m->>'customer_ref' is null then issues := issues || jsonb_build_object('level','warning','message','No customer column, so repeat claims by the same customer cannot be spotted.'); end if;
    if m->>'refund_amount' is null then issues := issues || jsonb_build_object('level','warning','message','No refund amount column, so the money lost to returns will show as blank.'); end if;
  else
    if m->>'order_id' is null then
      issues := issues || jsonb_build_object('level','error','message','Missing: an order number column. Sales cannot be counted without it. Pick it below if we missed it, or add a file that has it.');
    end if;
    if m->>'price' is null then issues := issues || jsonb_build_object('level','warning','message','No price column, so sales value and profit will be blank.'); end if;
  end if;
  if m->>'order_id' is not null and s.no_order > 0 then
    issues := issues || jsonb_build_object('level','warning','message', engine.count_text(s.no_order, 'row has', 'rows have') || ' an empty order number.');
  end if;
  if s.dupes > 0 then issues := issues || jsonb_build_object('level','warning','message', engine.count_text(s.dupes, 'repeated row', 'repeated rows') || ' will be imported once.'); end if;
  if s.bad_amount > 0 then issues := issues || jsonb_build_object('level','warning','message', engine.count_text(s.bad_amount, 'amount', 'amounts') || ' could not be read as a number and will be left blank.'); end if;
  if s.bad_date > 0 then issues := issues || jsonb_build_object('level','warning','message', engine.count_text(s.bad_date, 'date', 'dates') || ' could not be read and will be left blank.'); end if;
  return issues;
end $$;


-- Scorecards and findings ---------------------------------------------------------------
create or replace function engine.compute(p_user uuid) returns void language plpgsql as $$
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
end $$;

-- Recalculate scorecards for every shop with the fairer scoring.
do $$
declare u uuid;
begin
  for u in select distinct user_id from public.incidents loop
    perform engine.compute(u);
  end loop;
end $$;

-- "Not enough information to sort" reads better than "unknown or conflicting".
create or replace function public.category_label(c text) returns text language sql immutable as $$
  select case c
    when 'size_fit' then 'size or fit mismatch'
    when 'not_as_described' then 'not as described'
    when 'defect_quality' then 'defect or quality'
    when 'damaged_delivery' then 'damaged in delivery'
    when 'wrong_missing' then 'wrong or missing item'
    when 'delivery_delay' then 'delay or failed delivery'
    when 'change_of_mind' then 'change of mind'
    when 'unusual_activity' then 'unusual activity'
    else 'not enough information to sort'
  end
$$;
