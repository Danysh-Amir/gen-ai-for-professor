-- 0010: test-mode checkout for every paid plan (Pro by request) and the owner dashboard.
-- No payment gateway: "Payment confirmed" switches the plan and records a test payment.
-- Run once in the Supabase SQL Editor. Safe to re-run.

-- Pro (stored as 'enterprise') gets a list price so revenue and margins can be worked out.
update public.plan_limits set price_usd = 99, label = 'Pro' where plan = 'enterprise';

create table if not exists public.plan_events (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  from_plan text,
  to_plan text not null,
  amount_usd numeric(10,2) not null default 0,
  method text not null default 'test_payment' check (method in ('test_payment','downgrade','owner')),
  created_at timestamptz not null default now()
);
alter table public.plan_events enable row level security;
revoke all on public.plan_events from anon;
grant select on public.plan_events to authenticated;
drop policy if exists plan_events_read on public.plan_events;
create policy plan_events_read on public.plan_events for select to authenticated using (user_id = auth.uid() or public.is_owner());

-- Every plan change goes through here and is recorded.
create or replace function public.change_plan(new_plan text) returns void
language plpgsql security definer set search_path = public as $$
declare old text; price numeric;
begin
  if auth.uid() is null then raise exception 'Sign in first'; end if;
  select price_usd into price from plan_limits where plan = new_plan;
  if not found then raise exception 'Unknown plan'; end if;
  select plan into old from profiles where id = auth.uid();
  if old = new_plan then return; end if;
  update profiles set plan = new_plan where id = auth.uid();
  insert into plan_events (user_id, from_plan, to_plan, amount_usd, method)
  values (auth.uid(), old, new_plan, coalesce(price, 0), case when coalesce(price, 0) > 0 then 'test_payment' else 'downgrade' end);
end $$;

-- Owner dashboard: customers, usage, AI cost, store activity, plan changes, failures.
create or replace function public.admin_dashboard() returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare ref jsonb; fx numeric; month_start timestamptz := date_trunc('month', now());
begin
  if not is_owner() then raise exception 'Owner only'; end if;
  select value into ref from app_settings where key = 'reference_price';
  select coalesce((value #>> '{}')::numeric, 280) into fx from app_settings where key = 'usd_pkr';
  return jsonb_build_object(
    'usd_pkr', coalesce(fx, 280),
    'customers', coalesce((select jsonb_agg(x order by x.created_at desc) from (
      select p.id, p.email, p.company, p.plan, pl.label plan_label, pl.price_usd, pl.monthly_records, p.role, p.created_at,
        records_used(p.id) records_month,
        (select count(*) from uploads u where u.user_id = p.id) uploads,
        (select count(*) from incidents i where i.user_id = p.id) returns,
        (select count(*) from orders o where o.user_id = p.id and o.source <> 'demo') sales,
        (select count(*) from orders o where o.user_id = p.id and o.source = 'demo') demo_sales,
        (select coalesce(sum(o.quantity * coalesce(o.price, 0) - o.discount), 0) from orders o where o.user_id = p.id and o.source <> 'demo' and o.outcome in ('delivered','returned')) sales_value,
        (select count(*) from products pr where pr.user_id = p.id and not pr.is_demo) products,
        (select count(*) from findings f where f.user_id = p.id) findings,
        (select count(*) from drafts d where d.user_id = p.id) drafts,
        (select count(*) from ai_runs r where r.user_id = p.id) ai_runs,
        (select coalesce(sum(r.input_tokens + r.output_tokens), 0) from ai_runs r where r.user_id = p.id) tokens,
        (select coalesce(sum(r.cost_usd), 0) from ai_runs r where r.user_id = p.id) ai_cost,
        (select coalesce(sum(r.cost_usd), 0) from ai_runs r where r.user_id = p.id and r.created_at >= month_start) ai_cost_month,
        (select count(*) from workflow_errors w where w.user_id = p.id) failures,
        greatest(
          (select max(u.created_at) from uploads u where u.user_id = p.id),
          (select max(o.created_at) from orders o where o.user_id = p.id and o.source <> 'demo'),
          (select max(r.created_at) from ai_runs r where r.user_id = p.id),
          p.created_at) last_active
      from profiles p left join plan_limits pl on pl.plan = p.plan) x), '[]'),
    'ai', (select jsonb_build_object(
        'runs', count(*), 'errors', count(*) filter (where status = 'error'),
        'tokens', coalesce(sum(input_tokens + output_tokens), 0),
        'cost', coalesce(sum(cost_usd), 0),
        'cost_month', coalesce(sum(cost_usd) filter (where created_at >= month_start), 0),
        'reference_cost', coalesce(sum(input_tokens * (ref->>'input_per_m')::numeric / 1e6 + output_tokens * (ref->>'output_per_m')::numeric / 1e6), 0))
      from ai_runs),
    'by_workflow', coalesce((select jsonb_agg(w order by w.cost desc) from (
      select workflow, count(*) runs, count(*) filter (where status = 'error') errors,
        coalesce(sum(input_tokens + output_tokens), 0) tokens, coalesce(sum(cost_usd), 0) cost,
        coalesce(sum(cost_usd) / nullif(count(*), 0), 0) per_run, coalesce(sum(records), 0) records
      from ai_runs group by workflow) w), '[]'),
    'daily', coalesce((select jsonb_agg(d order by d.day) from (
      select to_char(g::date, 'YYYY-MM-DD') as day,
        (select count(*) from profiles p where p.created_at::date = g::date) signups,
        (select count(*) from ai_runs r where r.created_at::date = g::date) runs,
        (select coalesce(sum(cost_usd), 0) from ai_runs r where r.created_at::date = g::date) cost,
        (select count(*) from orders o where o.created_at::date = g::date and o.source <> 'demo') sales
      from generate_series(current_date - 29, current_date, interval '1 day') g) d), '[]'),
    'jobs', (select jsonb_build_object('failed', count(*) filter (where status = 'failed'), 'running', count(*) filter (where status = 'running'), 'done', count(*) filter (where status = 'done')) from jobs),
    'payments', (select jsonb_build_object('count', count(*), 'total', coalesce(sum(amount_usd), 0),
        'month', coalesce(sum(amount_usd) filter (where created_at >= month_start), 0))
      from plan_events where method = 'test_payment'),
    'plan_events', coalesce((select jsonb_agg(e order by e.created_at desc) from (
      select pe.created_at, p.email, pe.from_plan, pe.to_plan, pe.amount_usd, pe.method
      from plan_events pe join profiles p on p.id = pe.user_id order by pe.created_at desc limit 25) e), '[]'),
    'errors', coalesce((select jsonb_agg(e) from (
      select w.created_at, w.source, w.node, w.message, w.execution_id, p.email
      from workflow_errors w left join profiles p on p.id = w.user_id order by w.created_at desc limit 25) e), '[]')
  );
end $$;
revoke all on function public.admin_dashboard() from public, anon;
grant execute on function public.admin_dashboard() to authenticated;
