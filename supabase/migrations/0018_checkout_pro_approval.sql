-- 0018: honest checkout and Pro by approval.
-- Starter and Growth start straight away and are paid by invoice (no card form). Pro cannot be
-- switched on by a customer: they request it, and the owner approves it with the agreed price.
-- Safe to re-run.

alter table public.plan_events drop constraint if exists plan_events_method_check;
alter table public.plan_events add constraint plan_events_method_check
  check (method in ('test_payment','invoice','downgrade','owner'));
alter table public.plan_events add column if not exists invoiced_at timestamptz;

create table if not exists public.plan_requests (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  plan text not null default 'enterprise',
  note text,
  status text not null default 'pending' check (status in ('pending','approved','declined','withdrawn')),
  price_usd numeric(10,2),
  created_at timestamptz not null default now(),
  decided_at timestamptz
);
create unique index if not exists plan_requests_one_pending on public.plan_requests (user_id) where status = 'pending';
alter table public.plan_requests enable row level security;
revoke all on public.plan_requests from anon, authenticated;
grant select on public.plan_requests to authenticated;
drop policy if exists plan_requests_read on public.plan_requests;
create policy plan_requests_read on public.plan_requests for select to authenticated using (user_id = auth.uid() or public.is_owner());

-- Every plan change goes through here. Paid self-serve plans are invoiced; Pro needs the owner.
create or replace function public.change_plan(new_plan text) returns void
language plpgsql security definer set search_path = public as $$
declare old text; price numeric;
begin
  if auth.uid() is null then raise exception 'Sign in first'; end if;
  if new_plan = 'enterprise' then raise exception 'Pro starts once we have agreed your quote. Request it from the checkout page.'; end if;
  select price_usd into price from plan_limits where plan = new_plan;
  if not found then raise exception 'Unknown plan'; end if;
  select plan into old from profiles where id = auth.uid();
  if old = new_plan then return; end if;
  update profiles set plan = new_plan where id = auth.uid();
  insert into plan_events (user_id, from_plan, to_plan, amount_usd, method)
  values (auth.uid(), old, new_plan, coalesce(price, 0), case when coalesce(price, 0) > 0 then 'invoice' else 'downgrade' end);
end $$;

create or replace function public.request_pro(p_note text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'Sign in first'; end if;
  if exists (select 1 from profiles where id = auth.uid() and plan = 'enterprise') then raise exception 'You are already on Pro.'; end if;
  if exists (select 1 from plan_requests where user_id = auth.uid() and status = 'pending') then
    update plan_requests set note = nullif(left(coalesce(p_note, ''), 1000), '') where user_id = auth.uid() and status = 'pending';
    return;
  end if;
  insert into plan_requests (user_id, note) values (auth.uid(), nullif(left(coalesce(p_note, ''), 1000), ''));
end $$;
revoke all on function public.request_pro(text) from public, anon;
grant execute on function public.request_pro(text) to authenticated;

create or replace function public.withdraw_pro_request() returns void
language sql security definer set search_path = public as $$
  update plan_requests set status = 'withdrawn', decided_at = now() where user_id = auth.uid() and status = 'pending';
$$;
revoke all on function public.withdraw_pro_request() from public, anon;
grant execute on function public.withdraw_pro_request() to authenticated;

-- Owner: approve a Pro request at the agreed monthly price, or decline it.
create or replace function public.decide_pro_request(p_id uuid, p_approve boolean, p_price numeric default null) returns void
language plpgsql security definer set search_path = public as $$
declare r plan_requests; old text;
begin
  if not is_owner() then raise exception 'Owner only'; end if;
  select * into r from plan_requests where id = p_id and status = 'pending' for update;
  if not found then raise exception 'That request is no longer waiting.'; end if;
  if p_approve then
    if p_price is null or p_price < 0 then raise exception 'Enter the agreed monthly price.'; end if;
    select plan into old from profiles where id = r.user_id;
    update profiles set plan = 'enterprise' where id = r.user_id;
    insert into plan_events (user_id, from_plan, to_plan, amount_usd, method) values (r.user_id, old, 'enterprise', p_price, 'owner');
  end if;
  update plan_requests set status = case when p_approve then 'approved' else 'declined' end, price_usd = p_price, decided_at = now() where id = r.id;
end $$;
revoke all on function public.decide_pro_request(uuid, boolean, numeric) from public, anon;
grant execute on function public.decide_pro_request(uuid, boolean, numeric) to authenticated;

-- Owner: mark an invoice as sent.
create or replace function public.mark_invoiced(p_id uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not is_owner() then raise exception 'Owner only'; end if;
  update plan_events set invoiced_at = coalesce(invoiced_at, now()) where id = p_id;
end $$;
revoke all on function public.mark_invoiced(uuid) from public, anon;
grant execute on function public.mark_invoiced(uuid) to authenticated;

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
      from plan_events where method in ('test_payment','invoice','owner') and amount_usd > 0),
    'plan_events', coalesce((select jsonb_agg(e order by e.created_at desc) from (
      select pe.id, pe.created_at, p.email, pe.from_plan, pe.to_plan, pe.amount_usd, pe.method, pe.invoiced_at
      from plan_events pe join profiles p on p.id = pe.user_id order by pe.created_at desc limit 25) e), '[]'),
    'pro_requests', coalesce((select jsonb_agg(r order by r.created_at) from (
      select q.id, q.created_at, q.note, p.email, p.company, p.plan, records_used(p.id) records_month
      from plan_requests q join profiles p on p.id = q.user_id where q.status = 'pending') r), '[]'),
    'errors', coalesce((select jsonb_agg(e) from (
      select w.created_at, w.source, w.node, w.message, w.execution_id, p.email
      from workflow_errors w left join profiles p on p.id = w.user_id order by w.created_at desc limit 25) e), '[]')
  );
end $$;
