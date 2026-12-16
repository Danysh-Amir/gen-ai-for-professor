-- "Check your data": before a file is imported, problems are shown to the customer one at a time and
-- nothing is guessed. Plain rules find them (no AI): problem rows to keep or discard, the same value
-- written differently (case, spaces, dashes), and information the analysis needs that the file lacks
-- (prices, courier, vendor, dates, refunds). The customer's answers are applied to the staged rows in
-- upload_rows, and only then does the usual import run.

alter table public.uploads add column if not exists checks_done_at timestamptz;
alter table public.uploads add column if not exists check_summary jsonb;

-- Row problems. One row can have several. kind: duplicate, repeat_order, no_id, no_reason, bad_date,
-- future_date, bad_refund, refund_over_price.
create or replace function engine.check_issue_rows(p_upload uuid, m jsonb)
returns table (kind text, row_no int, detail jsonb)
language sql stable as $$
  with up as (select kind from public.uploads where id = p_upload),
  r as (
    select x.*,
      row_number() over (partition by x.dedupe_key order by x.row_no) dk_n,
      row_number() over (partition by x.order_id, x.sku order by x.row_no) os_n,
      count(*) over (partition by x.order_id) order_rows,
      min(x.dedupe_key) over (partition by x.order_id) <> max(x.dedupe_key) over (partition by x.order_id) order_mixed
    from engine.mapped_rows(p_upload, m) x
  ),
  k as (select (select kind from up) as file_kind)
  -- An exact copy of an earlier row (returns), or the same order line again (orders).
  select 'duplicate', r.row_no, jsonb_build_object('order_id', r.order_id) from r, k
    where (k.file_kind = 'returns' and r.dk_n > 1) or (k.file_kind = 'orders' and r.order_id is not null and r.os_n > 1)
  union all
  -- The same order returned more than once with different details: could be two items, or a double claim.
  select 'repeat_order', r.row_no, jsonb_build_object('order_id', r.order_id, 'rows', r.order_rows) from r, k
    where k.file_kind = 'returns' and r.order_id is not null and r.dk_n = 1 and r.order_mixed
  union all
  select 'no_id', r.row_no, '{}'::jsonb from r, k
    where (k.file_kind = 'returns' and r.order_id is null and r.sku is null) or (k.file_kind = 'orders' and r.order_id is null)
  union all
  select 'no_reason', r.row_no, '{}'::jsonb from r, k
    where k.file_kind = 'returns' and r.reason_raw is null and r.notes_raw is null
  union all
  select 'bad_date', r.row_no, jsonb_build_object('value', r.date_raw) from r
    where r.date_raw is not null and r.incident_date is null
  union all
  select 'future_date', r.row_no, jsonb_build_object('value', r.date_raw) from r
    where r.incident_date > current_date
  union all
  select 'bad_refund', r.row_no, jsonb_build_object('value', r.refund_raw) from r, k
    where k.file_kind = 'returns' and r.refund_raw is not null and (r.refund_amount is null or r.refund_amount < 0)
  union all
  select 'refund_over_price', r.row_no, jsonb_build_object('refund', r.refund_amount, 'price', r.price) from r, k
    where k.file_kind = 'returns' and r.refund_amount > 0 and r.price > 0 and r.refund_amount > r.price * 1.0001
$$;

-- The same value written in different ways in one column (case, extra spaces, dashes or dots).
create or replace function engine.check_value_groups(p_upload uuid, m jsonb)
returns table (field text, col text, norm text, variants jsonb, suggestion text)
language sql stable as $$
  with f(field) as (values ('sku'), ('product'), ('vendor_ref'), ('rider_ref'), ('city'), ('customer_ref')),
  v as (
    select f.field, m->>f.field col, btrim(u.data->>(m->>f.field)) val
    from f join public.upload_rows u on u.upload_id = p_upload
    where m->>f.field is not null and nullif(btrim(u.data->>(m->>f.field)), '') is not null
  ),
  c as (
    select field, col, val, btrim(regexp_replace(lower(val), '[\s_\-\.]+', ' ', 'g')) norm, count(*) n
    from v group by 1, 2, 3
  ),
  g as (
    select field, col, norm, jsonb_agg(jsonb_build_object('value', val, 'rows', n) order by n desc, val) variants,
      (array_agg(val order by n desc, val))[1] suggestion, count(*) k, sum(n) total
    from c group by 1, 2, 3 having count(*) > 1
  )
  select field, col, norm, variants, suggestion from (
    select g.*, row_number() over (partition by field order by total desc) rn from g
  ) x where rn <= 40
$$;

-- What the dialogs need: row problems with a sample of each, spelling groups, and the products that
-- would need a price (with the catalogue price where one is known).
create or replace function public.upload_check_plan(p_upload uuid, p_mapping jsonb)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare uid uuid := auth.uid(); u uploads; m jsonb := coalesce(p_mapping, '{}'); key_field text; res jsonb;
begin
  select * into u from uploads where id = p_upload and user_id = uid;
  if u.id is null then raise exception 'That upload was not found.'; end if;
  key_field := case when m ? 'sku' then 'sku' when m ? 'product' then 'product' end;

  select jsonb_build_object(
    'kind', u.kind,
    'rows', (select count(*) from upload_rows where upload_id = u.id),
    'issues', coalesce((
      select jsonb_object_agg(kind, jsonb_build_object('count', n, 'sample', sample, 'row_nos', row_nos)) from (
        select i.kind, count(*) n,
          (jsonb_agg(jsonb_build_object('row_no', i.row_no, 'detail', i.detail,
             'order_id', r.order_id, 'sku', r.sku, 'product', r.product, 'reason', left(coalesce(r.reason_raw, r.notes_raw), 120),
             'date', r.date_raw, 'refund', r.refund_raw) order by i.row_no)
           filter (where i.rn <= 25)) sample,
          jsonb_agg(i.row_no order by i.row_no) row_nos
        from (select *, row_number() over (partition by kind order by row_no) rn from engine.check_issue_rows(u.id, m)) i
        join engine.mapped_rows(u.id, m) r on r.row_no = i.row_no
        group by i.kind) x), '{}'),
    'values', coalesce((select jsonb_agg(jsonb_build_object('field', field, 'column', col, 'variants', variants, 'suggestion', suggestion) order by field)
                        from engine.check_value_groups(u.id, m)), '[]'),
    'price_key', key_field,
    'price_items', case when m ? 'price' or key_field is null then '[]'::jsonb else coalesce((
      select jsonb_agg(jsonb_build_object('key', k, 'rows', n, 'catalogue', p.price, 'name', p.name) order by n desc, k)
      from (select btrim(data->>(m->>key_field)) k, count(*) n from upload_rows
            where upload_id = u.id and nullif(btrim(data->>(m->>key_field)), '') is not null group by 1 order by 2 desc limit 200) s
      left join products p on p.user_id = uid and key_field = 'sku' and p.sku = s.k and p.price > 0), '[]') end,
    'price_items_more', case when m ? 'price' or key_field is null then 0 else greatest((
      select count(distinct btrim(data->>(m->>key_field))) from upload_rows where upload_id = u.id) - 200, 0) end
  ) into res;
  return res;
end $$;
revoke all on function public.upload_check_plan(uuid, jsonb) from public, anon;
grant execute on function public.upload_check_plan(uuid, jsonb) to authenticated;

-- Remembers the column matches while the customer answers the checks.
create or replace function public.save_upload_mapping(p_upload uuid, p_mapping jsonb)
returns void language plpgsql security definer set search_path = public as $$
begin
  update uploads set column_mapping = p_mapping, checks_done_at = null, updated_at = now()
  where id = p_upload and user_id = auth.uid() and status in ('needs_confirmation', 'failed');
  if not found then raise exception 'That upload was not found, or it is being read.'; end if;
end $$;
revoke all on function public.save_upload_mapping(uuid, jsonb) from public, anon;
grant execute on function public.save_upload_mapping(uuid, jsonb) to authenticated;

-- Applies the customer's answers to the staged rows in one pass and returns the column matches to analyse with.
-- d: {"discard_kinds": [kind], "rows": {"<row_no>": "keep"|"discard"},
--     "merges": [{"column": c, "from": [..], "to": v}], "prices": {"<sku or product>": number},
--     "constants": {"rider_ref": v, "vendor_ref": v, "date": "YYYY-MM-DD"}, "refund_from_price": bool}
create or replace function public.apply_upload_checks(p_upload uuid, p_mapping jsonb, d jsonb)
returns jsonb language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid(); u uploads; m jsonb := coalesce(p_mapping, '{}'); key_field text;
  discard int[]; n_discard int := 0; n_priced int := 0; merges jsonb := '{}'; mg jsonb; f text;
  prices jsonb := coalesce(d->'prices', '{}'); consts jsonb := coalesce(d->'constants', '{}');
  extra jsonb := '{}'; heads jsonb; notes jsonb := '[]'; summary jsonb; n_left int;
begin
  select * into u from uploads where id = p_upload and user_id = uid and status in ('needs_confirmation', 'failed');
  if u.id is null then raise exception 'That upload was not found, or it is being read.'; end if;
  key_field := case when m ? 'sku' then 'sku' when m ? 'product' then 'product' end;

  -- 1. Rows to leave out: every row of a kind the customer discarded in bulk, except rows they kept one by one,
  --    plus rows they discarded one by one.
  select coalesce(array_agg(distinct row_no), '{}') into discard from (
    select i.row_no from engine.check_issue_rows(u.id, m) i
    where i.kind in (select jsonb_array_elements_text(coalesce(d->'discard_kinds', '[]')))
      and coalesce(d->'rows'->>i.row_no::text, '') <> 'keep'
    union
    select (e.key)::int from jsonb_each_text(coalesce(d->'rows', '{}')) e where e.value = 'discard' and e.key ~ '^\d+$'
  ) x;
  delete from upload_rows where upload_id = u.id and row_no = any(discard);
  get diagnostics n_discard = row_count;

  -- 2. One spelling per value: {"<column>": {"<written>": "<chosen>"}}.
  for mg in select * from jsonb_array_elements(coalesce(d->'merges', '[]')) loop
    if not (u.headers ? (mg->>'column')) or nullif(btrim(mg->>'to'), '') is null then continue; end if;
    merges := jsonb_set(merges, array[mg->>'column'],
      coalesce(merges->(mg->>'column'), '{}') || (select coalesce(jsonb_object_agg(x, btrim(mg->>'to')), '{}') from jsonb_array_elements_text(mg->'from') x));
  end loop;

  -- 3. New columns for information the file did not have.
  heads := coalesce(u.headers, '[]');
  if jsonb_typeof(prices) = 'object' and prices <> '{}' and key_field is not null and not (m ? 'price') then
    heads := heads || '["Price (entered)"]'; m := m || '{"price": "Price (entered)"}';
  end if;
  if nullif(btrim(consts->>'rider_ref'), '') is not null and not (m ? 'rider_ref') then
    heads := heads || '["Courier (entered)"]'; m := m || '{"rider_ref": "Courier (entered)"}';
  end if;
  if nullif(btrim(consts->>'vendor_ref'), '') is not null and not (m ? 'vendor_ref') then
    heads := heads || '["Vendor (entered)"]'; m := m || '{"vendor_ref": "Vendor (entered)"}';
  end if;
  if coalesce(consts->>'date', '') ~ '^\d{4}-\d{2}-\d{2}$' and not (m ? 'date') then
    heads := heads || '["Date (entered)"]'; m := m || '{"date": "Date (entered)"}';
  end if;
  if coalesce((d->>'refund_from_price')::boolean, false) and u.kind = 'returns' and not (m ? 'refund_amount') and m ? 'price' then
    heads := heads || '["Refund (from price)"]'; m := m || '{"refund_amount": "Refund (from price)"}';
  end if;

  -- 4. Every change in one update.
  update upload_rows r set data = x.nd from (
    select r2.row_no,
      (select coalesce(jsonb_object_agg(e.key, coalesce(merges->e.key->>btrim(e.value #>> '{}'), e.value #>> '{}')), '{}')
         from jsonb_each(r2.data) e)
      || case when m->>'price' = 'Price (entered)' and prices ? x2.k
              then jsonb_build_object('Price (entered)', prices->>x2.k) else '{}' end
      || case when m->>'rider_ref' = 'Courier (entered)' then jsonb_build_object('Courier (entered)', btrim(consts->>'rider_ref')) else '{}' end
      || case when m->>'vendor_ref' = 'Vendor (entered)' then jsonb_build_object('Vendor (entered)', btrim(consts->>'vendor_ref')) else '{}' end
      || case when m->>'date' = 'Date (entered)' then jsonb_build_object('Date (entered)', consts->>'date') else '{}' end
      as nd
    from upload_rows r2
    -- The product key after merging, so every spelling of one product gets the price entered for it.
    cross join lateral (select coalesce(merges->(m->>key_field)->>btrim(coalesce(r2.data->>(m->>key_field), '')),
                                        btrim(coalesce(r2.data->>(m->>key_field), ''))) as k) x2
    where r2.upload_id = u.id
  ) x where r.upload_id = u.id and r.row_no = x.row_no;
  if m->>'refund_amount' = 'Refund (from price)' then
    update upload_rows set data = data || jsonb_build_object('Refund (from price)', coalesce(data->>(m->>'price'), ''))
    where upload_id = u.id;
  end if;

  select count(*) into n_priced from upload_rows where upload_id = u.id and nullif(data->>'Price (entered)', '') is not null;
  select count(*) into n_left from upload_rows where upload_id = u.id;

  if n_discard > 0 then notes := notes || jsonb_build_object('level', 'info', 'message', n_discard || case when n_discard = 1 then ' row was' else ' rows were' end || ' left out because you chose to discard them.'); end if;
  if merges <> '{}' then notes := notes || jsonb_build_object('level', 'info', 'message', 'Different spellings were merged into the one you chose.'); end if;
  if n_priced > 0 then notes := notes || jsonb_build_object('level', 'info', 'message', 'Prices you entered were added to ' || n_priced || ' rows.'); end if;
  if m->>'rider_ref' = 'Courier (entered)' then notes := notes || jsonb_build_object('level', 'info', 'message', 'Courier set to ' || btrim(consts->>'rider_ref') || ' for every row, as you chose.'); end if;

  summary := jsonb_build_object('discarded', n_discard, 'merged_fields', (select coalesce(jsonb_agg(k), '[]') from jsonb_object_keys(merges) k),
    'priced_rows', n_priced, 'rows_left', n_left, 'constants', consts);
  update uploads set column_mapping = m, headers = heads, row_count = n_left, checks_done_at = now(), check_summary = summary,
    data_notes = coalesce(data_notes, '[]') || notes,
    sample_rows = (select jsonb_agg(data order by row_no) from (select data, row_no from upload_rows where upload_id = u.id order by row_no limit 5) s),
    updated_at = now()
  where id = u.id;
  return m;
end $$;
revoke all on function public.apply_upload_checks(uuid, jsonb, jsonb) from public, anon;
grant execute on function public.apply_upload_checks(uuid, jsonb, jsonb) to authenticated;

-- Reading the file again replaces the staged rows, so earlier answers no longer apply.
create or replace function public.reset_upload_checks(p_upload uuid)
returns void language sql security definer set search_path = public as $$
  update uploads set checks_done_at = null, check_summary = null where id = p_upload and user_id = auth.uid();
$$;
revoke all on function public.reset_upload_checks(uuid) from public, anon;
grant execute on function public.reset_upload_checks(uuid) to authenticated;
