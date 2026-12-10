-- 0012: markets and currencies (UK, US, Pakistan), a sales calendar per market, currency-aware AI text.

alter table public.profiles add column if not exists market text not null default 'US' check (market in ('UK','US','PK','Other'));
alter table public.profiles add column if not exists currency text not null default 'USD' check (currency in ('USD','GBP','EUR','PKR'));
grant update (market, currency) on public.profiles to authenticated;

-- Each market has its own sales calendar. The existing dates are Pakistan's.
alter table public.sales_events add column if not exists market text not null default 'PK';
alter table public.sales_events drop constraint if exists sales_events_pkey;
alter table public.sales_events add primary key (market, name, starts);
-- Approximate dates. Prime Day is announced each year; Islamic holidays move about 11 days earlier each year.
insert into public.sales_events (market, name, starts, ends) values
  ('UK', 'Valentine''s Day', '2026-02-14', '2026-02-14'),
  ('UK', 'Mother''s Day', '2026-03-15', '2026-03-15'),
  ('UK', 'Easter', '2026-04-03', '2026-04-06'),
  ('UK', 'Prime Day', '2026-07-14', '2026-07-17'),
  ('UK', 'Back to school', '2026-08-10', '2026-09-06'),
  ('UK', 'Black Friday', '2026-11-27', '2026-11-27'),
  ('UK', 'Cyber Monday', '2026-11-30', '2026-11-30'),
  ('UK', 'Christmas', '2026-12-01', '2026-12-24'),
  ('UK', 'Boxing Day sales', '2026-12-26', '2027-01-04'),
  ('UK', 'Valentine''s Day', '2027-02-14', '2027-02-14'),
  ('UK', 'Mother''s Day', '2027-03-07', '2027-03-07'),
  ('UK', 'Easter', '2027-03-26', '2027-03-29'),
  ('UK', 'Prime Day', '2027-07-13', '2027-07-16'),
  ('UK', 'Back to school', '2027-08-09', '2027-09-05'),
  ('UK', 'Black Friday', '2027-11-26', '2027-11-26'),
  ('UK', 'Cyber Monday', '2027-11-29', '2027-11-29'),
  ('UK', 'Christmas', '2027-12-01', '2027-12-24'),
  ('UK', 'Boxing Day sales', '2027-12-26', '2028-01-04'),
  ('US', 'Valentine''s Day', '2026-02-14', '2026-02-14'),
  ('US', 'Easter', '2026-04-03', '2026-04-05'),
  ('US', 'Mother''s Day', '2026-05-10', '2026-05-10'),
  ('US', 'Memorial Day', '2026-05-22', '2026-05-25'),
  ('US', 'Prime Day', '2026-07-14', '2026-07-17'),
  ('US', 'Back to school', '2026-07-20', '2026-09-07'),
  ('US', 'Labor Day', '2026-09-04', '2026-09-07'),
  ('US', 'Halloween', '2026-10-15', '2026-10-31'),
  ('US', 'Black Friday', '2026-11-27', '2026-11-27'),
  ('US', 'Cyber Monday', '2026-11-30', '2026-11-30'),
  ('US', 'Christmas', '2026-12-01', '2026-12-24'),
  ('US', 'After-Christmas sales', '2026-12-26', '2027-01-03'),
  ('US', 'Valentine''s Day', '2027-02-14', '2027-02-14'),
  ('US', 'Easter', '2027-03-26', '2027-03-28'),
  ('US', 'Mother''s Day', '2027-05-09', '2027-05-09'),
  ('US', 'Memorial Day', '2027-05-28', '2027-05-31'),
  ('US', 'Prime Day', '2027-07-13', '2027-07-16'),
  ('US', 'Back to school', '2027-07-19', '2027-09-06'),
  ('US', 'Labor Day', '2027-09-03', '2027-09-06'),
  ('US', 'Halloween', '2027-10-15', '2027-10-31'),
  ('US', 'Black Friday', '2027-11-26', '2027-11-26'),
  ('US', 'Cyber Monday', '2027-11-29', '2027-11-29'),
  ('US', 'Christmas', '2027-12-01', '2027-12-24'),
  ('US', 'After-Christmas sales', '2027-12-26', '2028-01-03'),
  ('PK', 'Independence Day', '2026-08-14', '2026-08-14'),
  ('PK', '12.12 sale', '2026-12-12', '2026-12-12'),
  ('PK', '12.12 sale', '2027-12-12', '2027-12-12'),
  ('PK', 'Ramadan', '2028-01-28', '2028-02-25'),
  ('PK', 'Eid ul Fitr', '2028-02-26', '2028-02-28'),
  ('PK', 'Eid ul Adha', '2028-05-05', '2028-05-07')
on conflict do nothing;

create or replace function public.stock_plan() returns jsonb
language sql stable security definer set search_path = public as $$
  with lv as (select * from stock_levels(auth.uid())),
  today as (select coalesce((select max(order_date) from orders where user_id = auth.uid()), current_date) d),
  demand as (
    select o.sku, sum(o.quantity) filter (where o.order_date > t.d - 30)::numeric / 30 daily,
      max(o.order_date) last_sale
    from orders o cross join today t where o.user_id = auth.uid() group by o.sku
  ),
  mk as (select coalesce((select case when market in ('UK','US','PK') then market else 'UK' end from profiles where id = auth.uid()), 'UK') m),
  upcoming as (select e.* from sales_events e, today t, mk where e.market = mk.m and e.starts between t.d and t.d + 120),
  -- Last year's run-up (21 days before the same event) against the 60 days before that.
  seasonal as (
    select u.name event, u.starts, o.sku,
      sum(o.quantity) filter (where o.order_date between ly.starts - 21 and ly.starts)::numeric / 22 peak_daily,
      sum(o.quantity) filter (where o.order_date between ly.starts - 81 and ly.starts - 22)::numeric / 60 base_daily
    from upcoming u
    join lateral (select starts from sales_events l where l.market = u.market and l.name = u.name and l.starts < u.starts order by l.starts desc limit 1) ly on true
    join orders o on o.user_id = auth.uid() and o.order_date between ly.starts - 81 and ly.starts
    group by u.name, u.starts, o.sku
  ),
  rows as (
    select lv.sku, coalesce(p.name, lv.sku) name, p.category, p.vendor_ref, coalesce(p.unit_cost, 0) unit_cost,
      coalesce(p.lead_time_days, 14) lead, coalesce(p.safety_days, 7) safety, lv.on_hand, lv.received,
      round(coalesce(d.daily, 0), 2) daily, d.last_sale
    from lv left join products p on p.user_id = auth.uid() and p.sku = lv.sku left join demand d on d.sku = lv.sku
    where lv.sku <> ''
  )
  select jsonb_build_object(
    'as_of', (select d from today),
    'items', coalesce((select jsonb_agg(jsonb_build_object(
      'sku', sku, 'name', name, 'category', category, 'vendor_ref', vendor_ref, 'on_hand', on_hand, 'daily', daily,
      'lead_time_days', lead, 'safety_days', safety,
      'days_cover', case when daily > 0 then round(on_hand / daily) end,
      'reorder_point', ceil(daily * (lead + safety)),
      'suggested_qty', greatest(0, ceil(daily * (lead + safety + 30)) - on_hand),
      'status', case when daily = 0 and on_hand > 0 then 'no recent sales'
        when daily = 0 then 'no sales' when on_hand <= ceil(daily * lead) then 'order now'
        when on_hand <= ceil(daily * (lead + safety)) then 'order soon' else 'ok' end,
      'stock_value', on_hand * unit_cost, 'last_sale', last_sale,
      'dead', on_hand > 0 and (last_sale is null or last_sale < (select d from today) - 60))
      order by case when daily > 0 and on_hand <= ceil(daily * lead) then 0 when daily > 0 and on_hand <= ceil(daily * (lead + safety)) then 1 else 2 end, sku)
      from rows), '[]'),
    'events', coalesce((select jsonb_agg(e order by e.starts) from (select name, starts, ends from upcoming) e), '[]'),
    'seasonal', coalesce((select jsonb_agg(jsonb_build_object('event', x.event, 'starts', x.starts, 'sku', x.sku,
        'name', coalesce(p.name, x.sku), 'uplift', round(x.peak_daily / x.base_daily, 1),
        'extra_units', ceil((x.peak_daily - x.base_daily) * 22),
        'order_by', x.starts - 22 - coalesce(p.lead_time_days, 14))
      order by x.starts, x.peak_daily / x.base_daily desc)
      from seasonal x left join products p on p.user_id = auth.uid() and p.sku = x.sku
      where x.base_daily > 0.2 and x.peak_daily >= 1.3 * x.base_daily), '[]')
  )
$$;

-- Money in AI-written text uses the shop's currency.
update public.prompts set body = replace(body, 'Reply with JSON only',
  'Money amounts are in the currency given in currency (USD if it is missing); write them with that currency, for example £120, $120 or Rs 12,000.' || chr(10) || 'Reply with JSON only')
where (name, version) in (('explain','v2'), ('investigate','v2'), ('digest','v2')) and body not like '%given in currency%';

create or replace function engine.intake_save_mapping(p jsonb) returns jsonb language plpgsql as $$
declare j public.jobs; u public.uploads; answer jsonb; ai jsonb; rules jsonb; merged jsonb := '{}'; detail jsonb := '{}';
  f text; col text; conf numeric; notes jsonb; d text;
begin
  select * into j from public.jobs where execution_id = p->>'execution_id';
  select * into u from public.uploads where id = j.upload_id;
  perform engine.log_ai(j.user_id, 'mapping', j.upload_id, null, p->'response', p->>'version', u.row_count);
  answer := engine.content(p->'response');
  ai := answer->'mapping';
  rules := engine.rule_mapping(u.headers);
  foreach f in array array['order_id','sku','product','customer_ref','vendor_ref','rider_ref','reason','notes','refund_amount','date','price',
    'quantity','payment_method','city','outcome','shipping_cost','discount'] loop
    col := ai->f->>'column';
    if col is not null and u.headers ? col and not exists (select 1 from jsonb_each_text(merged) e where e.value = col) then
      conf := coalesce(engine.try_numeric(ai->f->>'confidence'), 0.5);
      merged := merged || jsonb_build_object(f, col);
      detail := detail || jsonb_build_object(f, jsonb_build_object('column', col, 'confidence', least(greatest(conf, 0), 1), 'source', 'ai'));
    elsif rules ? f and not exists (select 1 from jsonb_each_text(merged) e where e.value = rules->>f) then
      merged := merged || jsonb_build_object(f, rules->>f);
      detail := detail || jsonb_build_object(f, jsonb_build_object('column', rules->>f, 'confidence', 0.5, 'source', 'name match'));
    end if;
  end loop;
  d := case when answer->>'date_order' in ('dmy','mdy','ymd') then answer->>'date_order' end;
  -- When the dates do not say (03/04 could be either), the shop's market decides: month first in the US.
  if d is null and (select market from public.profiles where id = u.user_id) = 'US' then
    d := 'MDY';
  end if;
  notes := coalesce(u.data_notes, '[]');
  if ai is null then
    notes := notes || jsonb_build_object('level', 'warning', 'message', 'The AI could not read this file, so columns were matched by name only. Please check every match below.');
  end if;
  if jsonb_typeof(answer->'issues') = 'array' then
    notes := notes || coalesce((select jsonb_agg(jsonb_build_object('level', 'info', 'message', left(x, 240)))
      from (select jsonb_array_elements_text(answer->'issues') x limit 4) t where btrim(x) <> ''), '[]');
  end if;
  if d = 'MDY' then
    d := 'mdy';
    notes := notes || jsonb_build_object('level', 'info', 'message', 'The dates could be read either way, so they are read month first because your market is set to the US. Change it in Plan and settings if that is wrong.');
  elsif d = 'mdy' then notes := notes || jsonb_build_object('level', 'info', 'message', 'Dates look US-style (month first), so 03/04 is read as 4 March.'); end if;
  update public.uploads set status = 'needs_confirmation', ai_mapping = detail, column_mapping = merged, date_order = d, data_notes = notes,
    validation = engine.validate(u.id, merged, u.kind), updated_at = now()
  where id = u.id;
  update public.jobs set status = 'done', finished_at = now() where execution_id = j.execution_id;
  return jsonb_build_object('upload_id', u.id, 'used_ai', ai is not null);
end $$;

create or replace function engine.analyze_compute(p_exec text) returns jsonb language plpgsql as $$
declare j public.jobs;
begin
  select * into j from public.jobs where execution_id = p_exec;
  perform engine.compute(j.user_id);
  update public.analyses set metrics = (
    select jsonb_build_object('records', count(*), 'refunds', coalesce(sum(refund_amount), 0),
      'needs_review', count(*) filter (where needs_review), 'suspicious', count(*) filter (where suspicious_input),
      'languages', (select jsonb_object_agg(language, n) from (select language, count(*) n from public.incidents
        where upload_id = j.upload_id and language is not null group by language) l))
    from public.incidents where upload_id = j.upload_id)
  where id = j.analysis_id;
  return engine.context('explain') || jsonb_build_object('input', jsonb_build_object(
    'write_in', (select report_language from public.profiles where id = j.user_id),
    'currency', (select currency from public.profiles where id = j.user_id),
    'findings', coalesce((
    select jsonb_agg(jsonb_build_object('id', f.id, 'title', f.title, 'metrics', f.metrics,
      'examples', (select jsonb_agg(coalesce(i.reason_raw, '') || ' ' || coalesce(i.notes_raw, '')) from (
        select * from public.incidents where id = any(f.evidence_ids) limit 4) i)))
    from (select * from public.findings where user_id = j.user_id and explanation is null
      order by case severity when 'high' then 1 when 'medium' then 2 else 3 end limit 8) f), '[]')));
end $$;

create or replace function engine.investigate_context(p_exec text) returns jsonb language plpgsql as $$
declare j public.jobs; f public.findings;
begin
  perform engine.assert_no_drill();
  select * into j from public.jobs where execution_id = p_exec;
  select * into f from public.findings where id = j.finding_id;
  return engine.context('investigate') || jsonb_build_object('input', jsonb_build_object(
    'write_in', (select report_language from public.profiles where id = j.user_id),
    'currency', (select currency from public.profiles where id = j.user_id),
    'finding', f.title, 'party_type', f.party_type, 'party', f.party_ref, 'metrics', f.metrics,
    'records', (select jsonb_agg(jsonb_build_object('order', order_id, 'sku', sku, 'product', product,
      'vendor', vendor_ref, 'rider', rider_ref, 'date', incident_date, 'refund', refund_amount,
      'reason', reason_raw, 'notes', notes_raw, 'category', category, 'verified_by_person', review_status in ('confirmed','corrected')))
      from (select * from public.incidents where id = any(f.evidence_ids) order by incident_date desc nulls last limit 30) t)));
end $$;

create or replace function engine.digest_candidates(p_user text default null) returns setof jsonb language sql as $$
  select engine.context('digest') || jsonb_build_object('user_id', p.id, 'input', jsonb_build_object(
    'write_in', p.report_language,
    'currency', p.currency,
    'company', p.company,
    'this_week', (select jsonb_build_object('records', count(*), 'refunds', coalesce(sum(refund_amount), 0))
      from public.incidents where user_id = p.id and created_at >= now() - interval '7 days'),
    'previous_week', (select jsonb_build_object('records', count(*), 'refunds', coalesce(sum(refund_amount), 0))
      from public.incidents where user_id = p.id and created_at >= now() - interval '14 days' and created_at < now() - interval '7 days'),
    'top_categories', (select jsonb_agg(x) from (select public.category_label(category) category, count(*) n
      from public.incidents where user_id = p.id and category is not null and created_at >= now() - interval '7 days'
      group by category order by count(*) desc limit 3) x),
    'open_findings', (select jsonb_agg(title) from (select title from public.findings where user_id = p.id and status in ('open','investigating')
      order by case severity when 'high' then 1 when 'medium' then 2 else 3 end limit 5) x),
    'waiting_for_review', (select count(*) from public.incidents where user_id = p.id and needs_review and review_status = 'pending'),
    'drafts_waiting', (select count(*) from public.drafts where user_id = p.id and status = 'pending')))
  from public.profiles p
  where case when nullif(p_user, '') is null then p.monitoring_enabled else p.id = p_user::uuid end
$$;
