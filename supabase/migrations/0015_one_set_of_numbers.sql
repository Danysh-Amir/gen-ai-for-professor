-- 0015: one set of numbers.
-- Every page counts returns and refunds the same way: all return records, including those with no
-- product code. The return rate counts orders with a return record or marked returned, and the
-- dashboard learns how many return records match an order on file. Safe to re-run.

create or replace function public.profit_report(p_from date default null, p_to date default null) returns jsonb
language sql stable security definer set search_path = public as $$
  with s as (select * from sale_lines(auth.uid(), p_from, p_to)),
  r as (select * from return_lines(auth.uid(), p_from, p_to)),
  refused as (select sku, count(*) n, sum(shipping) ship from s where outcome = 'refused' group by sku),
  per_sku as (
    select coalesce(a.sku, b.sku) sku,
      coalesce(a.units, 0) units, coalesce(a.orders, 0) orders, coalesce(a.revenue, 0) revenue, coalesce(a.cogs, 0) cogs,
      coalesce(a.shipping, 0) shipping, coalesce(a.packaging, 0) packaging, coalesce(a.fees, 0) fees,
      coalesce(b.returns, 0) returns, coalesce(b.refunds, 0) refunds, coalesce(b.return_cost, 0) return_cost,
      coalesce(f.n, 0) refused, coalesce(f.ship, 0) refused_shipping
    from (select sku, sum(quantity) filter (where outcome = 'delivered') units, count(*) orders, sum(revenue) revenue, sum(cogs) cogs,
            sum(shipping) shipping, sum(packaging) packaging, sum(fees) fees from s group by sku) a
    full join (select sku, count(*) returns, sum(refund) refunds, sum(cost) return_cost from r where sku is not null group by sku) b on b.sku = a.sku
    left join refused f on f.sku = coalesce(a.sku, b.sku)
  ),
  rows as (
    select p.sku, p.units, p.orders, round(p.revenue, 2) revenue, round(p.cogs, 2) cogs, round(p.shipping, 2) shipping,
      round(p.packaging, 2) packaging, round(p.fees, 2) fees, p.returns, round(p.refunds, 2) refunds,
      round(p.return_cost, 2) return_cost, p.refused, round(p.refused_shipping, 2) refused_shipping,
      pr.name, pr.category, pr.price list_price, pr.unit_cost,
      round(p.revenue - p.refunds - p.cogs - p.shipping - p.packaging - p.fees - p.return_cost, 2) profit,
      case when p.revenue > 0 then round(100 * (p.revenue - p.refunds - p.cogs - p.shipping - p.packaging - p.fees - p.return_cost) / p.revenue, 1) end margin_pct
    from per_sku p left join products pr on pr.user_id = auth.uid() and pr.sku = p.sku
  ),
  -- Returns with no product code still count: they are money out, just not tied to one product.
  unlinked as (select count(*) n, coalesce(sum(refund), 0) refund, coalesce(sum(cost), 0) cost from r where sku is null),
  fixed as (select coalesce(sum(amount), 0) total from fixed_costs where user_id = auth.uid()
    and (p_from is null or month >= date_trunc('month', p_from)) and (p_to is null or month <= p_to))
  select jsonb_build_object(
    'totals', (select jsonb_build_object(
      'revenue', coalesce(sum(revenue), 0), 'refunds', coalesce(sum(refunds), 0) + (select refund from unlinked), 'cogs', coalesce(sum(cogs), 0),
      'shipping', coalesce(sum(shipping), 0), 'packaging', coalesce(sum(packaging), 0), 'fees', coalesce(sum(fees), 0),
      'return_cost', coalesce(sum(return_cost), 0) + (select cost from unlinked), 'refused_shipping', coalesce(sum(refused_shipping), 0),
      'gross_profit', coalesce(sum(profit), 0) - (select refund + cost from unlinked), 'units', coalesce(sum(units), 0), 'orders', coalesce(sum(orders), 0),
      'returns', coalesce(sum(returns), 0) + (select n from unlinked), 'refused', coalesce(sum(refused), 0),
      'unlinked_returns', (select n from unlinked), 'unlinked_refunds', (select refund from unlinked)) from rows),
    'fixed_costs', (select total from fixed),
    'products', coalesce((select jsonb_agg(to_jsonb(x) order by x.profit) from rows x), '[]'),
    'months', coalesce((select jsonb_agg(m order by m.month) from (
      select to_char(date_trunc('month', order_date), 'YYYY-MM') as month, sum(revenue) revenue,
        sum(revenue - cogs - shipping - packaging - fees) contribution
      from s where order_date is not null group by 1 order by 1 desc limit 15) m), '[]'),
    'has_costs', exists (select 1 from products where user_id = auth.uid() and unit_cost > 0),
    'has_sales', exists (select 1 from orders where user_id = auth.uid() and price is not null)
  )
$$;

create or replace function public.dashboard_data() returns jsonb
language sql stable security invoker set search_path = public as $$
  with mine as (select * from incidents where user_id = auth.uid()),
  ord as (select count(distinct order_id) as n from orders where user_id = auth.uid()),
  -- A returned order is one with a return record, or one marked returned on the sale itself.
  returned as (
    select count(distinct o.order_id) as n from orders o
    where o.user_id = auth.uid()
      and (o.outcome = 'returned' or exists (select 1 from mine m where m.order_id = o.order_id))
  ),
  matched as (
    select count(*) as n from mine m
    where m.order_id is not null and exists (select 1 from orders o where o.user_id = auth.uid() and o.order_id = m.order_id)
  )
  select jsonb_build_object(
    'totals', (select jsonb_build_object(
        'incidents', count(*), 'refunds', coalesce(sum(refund_amount), 0),
        'review', count(*) filter (where needs_review and review_status = 'pending'),
        'unclassified', count(*) filter (where category is null),
        'suspicious', count(*) filter (where suspicious_input)) from mine),
    'orders', (select n from ord),
    'returned_orders', (select n from returned),
    'matched_returns', (select n from matched),
    'categories', coalesce((select jsonb_agg(x order by x.count desc) from (
        select category, category_label(category) as label, count(*)::int as count,
          coalesce(sum(refund_amount), 0) as refunds
        from mine where category is not null group by category) x), '[]'),
    'months', coalesce((select jsonb_agg(x order by x.month) from (
        select to_char(date_trunc('month', coalesce(incident_date, created_at::date)), 'YYYY-MM') as month,
          count(*)::int as count, coalesce(sum(refund_amount), 0) as refunds
        from mine group by 1 order by 1 desc limit 12) x), '[]'),
    'skus', coalesce((select jsonb_agg(x order by x.count desc) from (
        select sku, max(product) as product, count(*)::int as count, coalesce(sum(refund_amount), 0) as refunds
        from mine where sku is not null group by sku order by count(*) desc limit 8) x), '[]'),
    'findings_open', (select count(*) from findings where user_id = auth.uid() and status in ('open','investigating')),
    'drafts_pending', (select count(*) from drafts where user_id = auth.uid() and status = 'pending')
  )
$$;
