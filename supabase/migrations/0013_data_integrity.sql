-- 0013: data you can trust.
-- Server-side checks on manual sales and stock moves, no silent overwrites, refunds always counted
-- as money out, and reports that a future-dated order cannot knock off course. Safe to re-run.

-- Manual sales: every value checked here as well as in the website; an existing order is never overwritten.
create or replace function public.add_sale(p jsonb) returns void
language plpgsql security definer set search_path = public as $$
declare
  uid uuid := auth.uid();
  q int; pr numeric; disc numeric; dlv numeric; ship numeric; d date;
begin
  if uid is null then raise exception 'Sign in first'; end if;
  if coalesce(p->>'order_id', '') = '' or coalesce(p->>'sku', '') = '' then raise exception 'Order ID and product are required.'; end if;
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
  if exists (select 1 from orders where user_id = uid and order_id = left(p->>'order_id', 80) and sku = left(p->>'sku', 80)) then
    raise exception 'Order % already has this product. Open it from Sales to change it, or use a new order ID.', left(p->>'order_id', 80);
  end if;
  insert into orders (user_id, order_id, sku, quantity, price, discount, delivery_charge, shipping_cost, payment_method,
    city, outcome, order_date, vendor_ref, rider_ref, customer_ref, source)
  values (uid, left(p->>'order_id', 80), left(p->>'sku', 80), q, pr, disc, dlv, ship,
    nullif(p->>'payment_method', ''), nullif(left(p->>'city', 80), ''), coalesce(nullif(p->>'outcome', ''), 'pending'),
    d, nullif(left(p->>'vendor_ref', 80), ''), nullif(left(p->>'rider_ref', 80), ''), nullif(left(p->>'customer_ref', 80), ''), 'manual');
end $$;

-- Stock moves: received stock is positive, and no adjustment can take a product below zero.
create or replace function public.record_stock(p_sku text, p_quantity int, p_kind text, p_note text default null, p_date date default null)
returns int language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid(); on_hand int;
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
  values (uid, left(p_sku, 80), p_quantity, p_kind, nullif(left(coalesce(p_note, ''), 200), ''), coalesce(p_date, current_date));
  return on_hand + p_quantity;
end $$;
revoke all on function public.record_stock(text, int, text, text, date) from public, anon;
grant execute on function public.record_stock(text, int, text, text, date) to authenticated;

-- Refunds are money out. Some exports write them as negative numbers; store the amount refunded.
create or replace function engine.refund_positive() returns trigger language plpgsql as $$
begin
  if new.refund_amount is not null and new.refund_amount < 0 then new.refund_amount := abs(new.refund_amount); end if;
  return new;
end $$;
drop trigger if exists incidents_refund_positive on public.incidents;
create trigger incidents_refund_positive before insert or update of refund_amount on public.incidents
  for each row execute function engine.refund_positive();
update public.incidents set refund_amount = abs(refund_amount) where refund_amount < 0;

-- Stock planning: "today" is the latest order date but never in the future.
create or replace function public.stock_plan() returns jsonb
language sql stable security definer set search_path = public as $$
  with lv as (select * from stock_levels(auth.uid())),
  -- The latest order date, but never later than today, so one mistyped future date cannot move the clock.
  today as (select least(coalesce((select max(order_date) from orders where user_id = auth.uid() and order_date <= current_date + 1), current_date), current_date) d),
  demand as (
    select o.sku, sum(o.quantity) filter (where o.order_date > t.d - 30)::numeric / 30 daily,
      max(o.order_date) last_sale
    from orders o cross join today t where o.user_id = auth.uid() and o.order_date <= t.d group by o.sku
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

-- Cash on delivery: how long couriers have held cash, counted to today at the latest.
create or replace function public.cod_report() returns jsonb
language sql stable security definer set search_path = public as $$
  with s as (select * from sale_lines(auth.uid(), null, null)),
  done as (select * from s where payment_method = 'cod' and outcome in ('delivered','refused','returned')),
  base as (select coalesce(avg((outcome = 'refused')::int), 0) rate, count(*) n from done),
  by_city as (select city, avg((outcome = 'refused')::int) rate, count(*) n from done where city is not null group by city),
  by_courier as (select rider_ref, avg((outcome = 'refused')::int) rate, count(*) n from done where rider_ref is not null group by rider_ref),
  by_customer as (select customer_ref, count(*) filter (where outcome = 'refused') refused, count(*) n from done where customer_ref is not null group by customer_ref),
  value as (select percentile_cont(0.75) within group (order by o.quantity * coalesce(o.price, 0)) p75 from orders o where o.user_id = auth.uid()),
  pending as (
    select s.*, o.price * s.quantity order_value,
      coalesce(c.rate, b.rate) city_rate, coalesce(r.rate, b.rate) courier_rate, coalesce(cu.refused, 0) customer_refusals, b.rate base_rate
    from s cross join base b
    join orders o on o.user_id = auth.uid() and o.order_id = s.order_id and o.sku = s.sku
    left join by_city c on c.city = s.city and c.n >= 10
    left join by_courier r on r.rider_ref = s.rider_ref and r.n >= 10
    left join by_customer cu on cu.customer_ref = s.customer_ref
    where s.outcome = 'pending' and s.payment_method = 'cod'
  ),
  scored as (
    select *, least(99, round(100 * (0.45 * city_rate + 0.25 * courier_rate + 0.30 * base_rate)
      + 25 * least(customer_refusals, 2) + case when order_value > (select p75 from value) * 3 then 8 else 0 end))::int score
    from pending
  )
  select jsonb_build_object(
    'base_rate', (select round(rate * 100, 1) from base), 'history', (select n from base),
    'queue', coalesce((select jsonb_agg(jsonb_build_object('order_id', order_id, 'sku', sku, 'city', city, 'courier', rider_ref,
        'customer', customer_ref, 'value', order_value, 'date', order_date, 'score', score,
        'reasons', array_remove(array[
          case when city_rate > base_rate * 1.3 then coalesce(city, 'This city') || ' refuses ' || round(city_rate * 100) || '% of COD orders' end,
          case when courier_rate > base_rate * 1.3 then rider_ref || ' has ' || round(courier_rate * 100) || '% refusals' end,
          case when customer_refusals > 0 then 'Customer refused ' || customer_refusals || ' before' end], null))
        order by score desc) from scored), '[]'),
    'cash', coalesce((select jsonb_agg(c order by c.amount desc) from (
      select rider_ref courier, count(*) orders, round(sum(revenue), 2) amount,
        max(greatest(0, least(current_date, (select max(order_date) from orders where user_id = auth.uid() and order_date <= current_date + 1)) - order_date)) oldest_days
      from s where payment_method = 'cod' and outcome = 'delivered' and remitted_at is null and rider_ref is not null
      group by rider_ref) c), '[]')
  )
$$;
