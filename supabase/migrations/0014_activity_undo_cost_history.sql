-- 0014: edit, delete and undo, with an activity log; profit uses the cost at the time of sale.
-- Every change to sales, stock, courier payments, products and fixed costs is written to
-- activity_log with what it replaced, so it can be undone from the website. Safe to re-run.

-- Activity log ----------------------------------------------------------------
create table if not exists public.activity_log (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  at timestamptz not null default now(),
  action text not null,
  summary text not null,
  data jsonb not null default '{}',
  undone_at timestamptz
);
create index if not exists activity_user_at on public.activity_log (user_id, at desc);
alter table public.activity_log enable row level security;
revoke all on public.activity_log from anon, authenticated;
grant select on public.activity_log to authenticated;
drop policy if exists activity_log_read on public.activity_log;
create policy activity_log_read on public.activity_log for select to authenticated
  using (user_id = auth.uid() or public.is_owner());

create or replace function engine.log(p_user uuid, p_action text, p_summary text, p_data jsonb) returns uuid
language plpgsql security definer set search_path = public as $$
declare new_id uuid;
begin
  insert into activity_log (user_id, action, summary, data) values (p_user, p_action, left(p_summary, 300), coalesce(p_data, '{}'))
  returning id into new_id;
  return new_id;
end $$;
revoke all on function engine.log(uuid, text, text, jsonb) from public, anon, authenticated;

-- Cost at the time of sale ------------------------------------------------------
-- Each order keeps the unit cost it was sold at, so a later cost change only affects later sales.
alter table public.orders add column if not exists unit_cost numeric(14,2);
create or replace function engine.order_cost() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.unit_cost is null then
    select p.unit_cost into new.unit_cost from products p where p.user_id = new.user_id and p.sku = new.sku;
  end if;
  return new;
end $$;
drop trigger if exists orders_cost_at_sale on public.orders;
create trigger orders_cost_at_sale before insert on public.orders for each row execute function engine.order_cost();
-- Orders recorded before this change take the cost on file today.
update public.orders o set unit_cost = p.unit_cost from public.products p
where o.unit_cost is null and p.user_id = o.user_id and p.sku = o.sku;

-- Products gaining a cost for the first time fill it in on their orders that have none.
create or replace function engine.product_changed() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if coalesce(current_setting('rs.undoing', true), '') = '1' then return coalesce(new, old); end if;
  if tg_op = 'DELETE' then
    perform engine.log(old.user_id, 'product_removed', 'Removed ' || old.sku || ' (' || old.name || ') from the catalogue', jsonb_build_object('old', to_jsonb(old)));
    return old;
  end if;
  if (old.unit_cost, old.price, old.packaging_cost, old.name, coalesce(old.category, ''), coalesce(old.vendor_ref, ''), old.lead_time_days, old.safety_days)
     is distinct from (new.unit_cost, new.price, new.packaging_cost, new.name, coalesce(new.category, ''), coalesce(new.vendor_ref, ''), new.lead_time_days, new.safety_days) then
    perform engine.log(new.user_id, 'product_changed',
      'Changed ' || new.sku || case when old.unit_cost <> new.unit_cost then ': unit cost ' || old.unit_cost || ' to ' || new.unit_cost else '' end,
      jsonb_build_object('old', to_jsonb(old)));
  end if;
  update orders set unit_cost = new.unit_cost where user_id = new.user_id and sku = new.sku and unit_cost is null;
  return new;
end $$;
drop trigger if exists products_log on public.products;
create trigger products_log after update or delete on public.products for each row execute function engine.product_changed();

-- Applies a new unit cost to past orders too, when the person asks for that.
create or replace function public.apply_cost_to_past(p_sku text) returns int
language plpgsql security definer set search_path = public as $$
declare n int; c numeric; prior jsonb;
begin
  select unit_cost into c from products where user_id = auth.uid() and sku = p_sku;
  if c is null then raise exception 'Product not found.'; end if;
  select coalesce(jsonb_agg(jsonb_build_object('id', id, 'unit_cost', unit_cost)), '[]') into prior
  from orders where user_id = auth.uid() and sku = p_sku and unit_cost is distinct from c;
  update orders set unit_cost = c where user_id = auth.uid() and sku = p_sku and unit_cost is distinct from c;
  get diagnostics n = row_count;
  if n > 0 then
    perform engine.log(auth.uid(), 'cost_backdated', 'Applied unit cost ' || c || ' to ' || n || ' past orders of ' || p_sku, jsonb_build_object('orders', prior));
  end if;
  return n;
end $$;
revoke all on function public.apply_cost_to_past(text) from public, anon;
grant execute on function public.apply_cost_to_past(text) to authenticated;

-- Fixed costs and stock moves log their removal.
create or replace function engine.row_removed() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if coalesce(current_setting('rs.undoing', true), '') = '1' then return old; end if;
  if tg_table_name = 'fixed_costs' then
    perform engine.log(old.user_id, 'fixed_cost_removed', 'Removed ' || old.label || ' (' || old.amount || ') for ' || to_char(old.month, 'Mon YYYY'), jsonb_build_object('old', to_jsonb(old)));
  end if;
  return old;
end $$;
drop trigger if exists fixed_costs_log on public.fixed_costs;
create trigger fixed_costs_log after delete on public.fixed_costs for each row execute function engine.row_removed();

-- Profit uses the order's own cost, falling back to the catalogue.
create or replace function public.sale_lines(uid uuid, p_from date, p_to date)
returns table (order_id text, sku text, order_date date, quantity int, revenue numeric, cogs numeric,
  shipping numeric, packaging numeric, fees numeric, outcome text, payment_method text, city text,
  rider_ref text, vendor_ref text, customer_ref text, remitted_at date, unit_cost numeric)
language sql stable security definer set search_path = public as $$
  select o.order_id, o.sku, o.order_date, o.quantity,
    case when o.outcome in ('delivered','returned') then o.quantity * coalesce(o.price, p.price, 0) - o.discount + o.delivery_charge else 0 end,
    case when o.outcome = 'delivered' then o.quantity * coalesce(o.unit_cost, p.unit_cost, 0) else 0 end,
    -- Refused parcels pay delivery both ways.
    case when o.outcome <> 'pending' then coalesce(o.shipping_cost, cs.default_shipping_cost, 0)
      + case when o.outcome = 'refused' then coalesce(cs.reverse_shipping_cost, 0) else 0 end else 0 end,
    case when o.outcome <> 'pending' then coalesce(p.packaging_cost, 0) else 0 end,
    case when o.outcome in ('delivered','returned') then
      (o.quantity * coalesce(o.price, p.price, 0) - o.discount + o.delivery_charge)
      * (coalesce(cs.platform_fee_pct, 0) + case when o.payment_method = 'cod' then coalesce(cs.cod_fee_pct, 0) else 0 end) / 100
    else 0 end,
    o.outcome, o.payment_method, o.city, o.rider_ref, coalesce(o.vendor_ref, p.vendor_ref), o.customer_ref, o.remitted_at,
    coalesce(o.unit_cost, p.unit_cost, 0)
  from orders o
  left join products p on p.user_id = o.user_id and p.sku = o.sku
  left join cost_settings cs on cs.user_id = o.user_id
  where o.user_id = uid and (p_from is null or o.order_date >= p_from) and (p_to is null or o.order_date <= p_to)
$$;
revoke all on function public.sale_lines(uuid, date, date) from public, anon, authenticated;

-- Sales: shared checks, add, edit, delete -------------------------------------------
create or replace function engine.check_sale(p jsonb) returns jsonb
language plpgsql stable as $$
declare q int; pr numeric; disc numeric; dlv numeric; ship numeric; d date;
begin
  begin
    q := coalesce(nullif(p->>'quantity', '')::int, 1);
    pr := nullif(p->>'price', '')::numeric;
    disc := coalesce(nullif(p->>'discount', '')::numeric, 0);
    dlv := coalesce(nullif(p->>'delivery_charge', '')::numeric, 0);
    ship := nullif(p->>'shipping_cost', '')::numeric;
    d := coalesce(nullif(p->>'order_date', '')::date, current_date);
  exception when others then
    raise exception 'One of the values is not a valid number or date.';
  end;
  if q < 1 or q > 10000 then raise exception 'Quantity must be between 1 and 10,000.'; end if;
  if pr is null or pr < 0 then raise exception 'Price cannot be negative.'; end if;
  if disc < 0 then raise exception 'Discount cannot be negative.'; end if;
  if dlv < 0 then raise exception 'Delivery charge cannot be negative.'; end if;
  if ship is not null and ship < 0 then raise exception 'Shipping cost cannot be negative.'; end if;
  if disc > q * pr + dlv then raise exception 'The discount is bigger than the order total.'; end if;
  if d > current_date + 1 then raise exception 'Order date cannot be in the future.'; end if;
  if d < date '2000-01-01' then raise exception 'Order date looks too far in the past.'; end if;
  if coalesce(p->>'outcome', '') <> '' and p->>'outcome' not in ('pending','delivered','refused','returned') then raise exception 'Unknown delivery status.'; end if;
  if coalesce(p->>'payment_method', '') <> '' and p->>'payment_method' not in ('cod','prepaid') then raise exception 'Unknown payment method.'; end if;
  return jsonb_build_object('quantity', q, 'price', pr, 'discount', disc, 'delivery_charge', dlv, 'shipping_cost', ship, 'order_date', d,
    'outcome', coalesce(nullif(p->>'outcome', ''), 'pending'), 'payment_method', nullif(p->>'payment_method', ''),
    'city', nullif(left(p->>'city', 80), ''), 'rider_ref', nullif(left(p->>'rider_ref', 80), ''),
    'customer_ref', nullif(left(p->>'customer_ref', 80), ''));
end $$;

create or replace function public.add_sale(p jsonb) returns void
language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid(); v jsonb; oid text := left(p->>'order_id', 80); s text := left(p->>'sku', 80);
begin
  if uid is null then raise exception 'Sign in first'; end if;
  if coalesce(oid, '') = '' or coalesce(s, '') = '' then raise exception 'Order ID and product are required.'; end if;
  v := engine.check_sale(p);
  if exists (select 1 from orders where user_id = uid and order_id = oid and sku = s) then
    raise exception 'Order % already has this product. Open it from Sales to change it, or use a new order ID.', oid;
  end if;
  insert into orders (user_id, order_id, sku, quantity, price, discount, delivery_charge, shipping_cost, payment_method,
    city, outcome, order_date, vendor_ref, rider_ref, customer_ref, source)
  values (uid, oid, s, (v->>'quantity')::int, (v->>'price')::numeric, (v->>'discount')::numeric, (v->>'delivery_charge')::numeric,
    (v->>'shipping_cost')::numeric, v->>'payment_method', v->>'city', v->>'outcome', (v->>'order_date')::date,
    nullif(left(p->>'vendor_ref', 80), ''), v->>'rider_ref', v->>'customer_ref', 'manual');
  perform engine.log(uid, 'sale_added', 'Recorded sale ' || oid || ' (' || s || ')', jsonb_build_object('order_id', oid, 'sku', s));
end $$;

create or replace function public.update_sale(p jsonb) returns void
language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid(); v jsonb; o orders; oid text := p->>'order_id'; s text := coalesce(p->>'sku', '');
begin
  if uid is null then raise exception 'Sign in first'; end if;
  select * into o from orders where user_id = uid and order_id = oid and sku = s;
  if not found then raise exception 'That sale no longer exists.'; end if;
  v := engine.check_sale(p);
  update orders set quantity = (v->>'quantity')::int, price = (v->>'price')::numeric, discount = (v->>'discount')::numeric,
    delivery_charge = (v->>'delivery_charge')::numeric, shipping_cost = (v->>'shipping_cost')::numeric,
    payment_method = v->>'payment_method', city = v->>'city', outcome = v->>'outcome', order_date = (v->>'order_date')::date,
    rider_ref = v->>'rider_ref', customer_ref = v->>'customer_ref'
  where id = o.id;
  perform engine.log(uid, 'sale_edited', 'Edited sale ' || oid || ' (' || s || ')', jsonb_build_object('old', to_jsonb(o)));
end $$;
revoke all on function public.update_sale(jsonb) from public, anon;
grant execute on function public.update_sale(jsonb) to authenticated;

create or replace function public.delete_sale(p_order text, p_sku text) returns uuid
language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid(); o orders;
begin
  if uid is null then raise exception 'Sign in first'; end if;
  delete from orders where user_id = uid and order_id = p_order and sku = coalesce(p_sku, '') returning * into o;
  if not found then raise exception 'That sale no longer exists.'; end if;
  return engine.log(uid, 'sale_deleted', 'Deleted sale ' || o.order_id || ' (' || o.sku || ', ' || coalesce(o.quantity * o.price - o.discount, 0) || ')',
    jsonb_build_object('old', to_jsonb(o)));
end $$;
revoke all on function public.delete_sale(text, text) from public, anon;
grant execute on function public.delete_sale(text, text) to authenticated;

create or replace function public.set_order_outcome(p_order text, p_outcome text) returns void
language plpgsql security definer set search_path = public as $$
declare prior jsonb;
begin
  if p_outcome not in ('pending','delivered','refused','returned') then raise exception 'Unknown outcome'; end if;
  select coalesce(jsonb_agg(jsonb_build_object('id', id, 'outcome', outcome)), '[]') into prior
  from orders where user_id = auth.uid() and order_id = p_order and outcome <> p_outcome;
  update orders set outcome = p_outcome where user_id = auth.uid() and order_id = p_order;
  if jsonb_array_length(prior) > 0 then
    perform engine.log(auth.uid(), 'outcome_changed', 'Marked order ' || p_order || ' as ' || p_outcome, jsonb_build_object('orders', prior));
  end if;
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
    perform engine.log(auth.uid(), 'cod_paid', 'Marked ' || n || ' orders from ' || p_courier || ' as paid (' || round(total, 2) || ')', jsonb_build_object('orders', ids));
  end if;
  return n;
end $$;

-- Stock moves ------------------------------------------------------------------------
create or replace function public.record_stock(p_sku text, p_quantity int, p_kind text, p_note text default null, p_date date default null)
returns int language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid(); on_hand int; mid uuid;
begin
  if uid is null then raise exception 'Sign in first'; end if;
  if coalesce(p_sku, '') = '' or p_quantity is null or p_quantity = 0 then raise exception 'Enter a product and a quantity.'; end if;
  if p_kind not in ('received','adjustment') then raise exception 'Unknown kind of stock move.'; end if;
  if p_kind = 'received' and p_quantity < 0 then raise exception 'Received stock must be a positive number. Use an adjustment to remove units.'; end if;
  if abs(p_quantity) > 1000000 then raise exception 'That quantity is too large.'; end if;
  if p_date is not null and p_date > current_date + 1 then raise exception 'The date cannot be in the future.'; end if;
  select coalesce(l.on_hand, 0) into on_hand from stock_levels(uid) l where l.sku = p_sku;
  on_hand := coalesce(on_hand, 0);
  if on_hand + p_quantity < 0 then
    raise exception 'You have % units of % in stock, so you can remove at most %.', on_hand, p_sku, greatest(on_hand, 0);
  end if;
  insert into stock_movements (user_id, sku, quantity, kind, note, moved_at)
  values (uid, left(p_sku, 80), p_quantity, p_kind, nullif(left(coalesce(p_note, ''), 200), ''), coalesce(p_date, current_date))
  returning id into mid;
  perform engine.log(uid, 'stock_moved', case when p_kind = 'received' then 'Received ' else 'Adjusted ' end || p_quantity || ' units of ' || p_sku,
    jsonb_build_object('id', mid));
  return on_hand + p_quantity;
end $$;

create or replace function public.remove_stock_move(p_id uuid) returns void
language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid(); m stock_movements;
begin
  select * into m from stock_movements where id = p_id and user_id = uid;
  if not found then raise exception 'That stock move no longer exists.'; end if;
  -- Removing a mistaken entry always restores the records, even if that shows a shortfall.
  delete from stock_movements where id = m.id;
  perform engine.log(uid, 'stock_move_removed', 'Removed a stock move of ' || m.quantity || ' units of ' || m.sku, jsonb_build_object('old', to_jsonb(m)));
end $$;
revoke all on function public.remove_stock_move(uuid) from public, anon;
grant execute on function public.remove_stock_move(uuid) to authenticated;

-- Undo ---------------------------------------------------------------------------------
create or replace function public.undo_activity(p_id uuid) returns text
language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid(); a activity_log; x jsonb;
begin
  select * into a from activity_log where id = p_id and user_id = uid for update;
  if not found then raise exception 'That change is not in your activity log.'; end if;
  if a.undone_at is not null then raise exception 'That change was already undone.'; end if;
  -- Changes made by the undo itself are not logged again.
  perform set_config('rs.undoing', '1', true);

  if a.action = 'sale_deleted' then
    if exists (select 1 from orders where user_id = uid and order_id = a.data->'old'->>'order_id' and sku = a.data->'old'->>'sku') then
      raise exception 'Order % has been recorded again since, so it cannot be restored.', a.data->'old'->>'order_id';
    end if;
    insert into orders select * from jsonb_populate_record(null::orders, a.data->'old');
  elsif a.action = 'sale_added' then
    delete from orders where user_id = uid and order_id = a.data->>'order_id' and sku = a.data->>'sku';
  elsif a.action = 'sale_edited' then
    update orders o set quantity = r.quantity, price = r.price, discount = r.discount, delivery_charge = r.delivery_charge,
      shipping_cost = r.shipping_cost, payment_method = r.payment_method, city = r.city, outcome = r.outcome,
      order_date = r.order_date, rider_ref = r.rider_ref, customer_ref = r.customer_ref
    from jsonb_populate_record(null::orders, a.data->'old') r where o.id = r.id and o.user_id = uid;
  elsif a.action = 'outcome_changed' then
    for x in select * from jsonb_array_elements(a.data->'orders') loop
      update orders set outcome = x->>'outcome' where id = (x->>'id')::uuid and user_id = uid;
    end loop;
  elsif a.action = 'cod_paid' then
    update orders set remitted_at = null where user_id = uid and id in (select (jsonb_array_elements_text(a.data->'orders'))::uuid);
  elsif a.action = 'stock_moved' then
    delete from stock_movements where id = (a.data->>'id')::uuid and user_id = uid;
  elsif a.action = 'stock_move_removed' then
    insert into stock_movements select * from jsonb_populate_record(null::stock_movements, a.data->'old');
  elsif a.action = 'product_changed' then
    update products p set name = r.name, category = r.category, vendor_ref = r.vendor_ref, unit_cost = r.unit_cost, price = r.price,
      packaging_cost = r.packaging_cost, lead_time_days = r.lead_time_days, safety_days = r.safety_days, updated_at = now()
    from jsonb_populate_record(null::products, a.data->'old') r where p.user_id = uid and p.sku = r.sku;
  elsif a.action = 'product_removed' then
    insert into products select * from jsonb_populate_record(null::products, a.data->'old') on conflict do nothing;
  elsif a.action = 'cost_backdated' then
    for x in select * from jsonb_array_elements(a.data->'orders') loop
      update orders set unit_cost = (x->>'unit_cost')::numeric where id = (x->>'id')::uuid and user_id = uid;
    end loop;
  elsif a.action = 'fixed_cost_removed' then
    insert into fixed_costs select * from jsonb_populate_record(null::fixed_costs, a.data->'old') on conflict do nothing;
  else
    raise exception 'This kind of change cannot be undone.';
  end if;

  update activity_log set undone_at = now() where id = a.id;
  perform set_config('rs.undoing', '', true);
  return a.summary;
end $$;
revoke all on function public.undo_activity(uuid) from public, anon;
grant execute on function public.undo_activity(uuid) to authenticated;
