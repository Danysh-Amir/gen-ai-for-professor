-- 0025: card payments through Safepay (sandbox first). Starter and Growth can be paid for a month at a time.
-- A payment only counts once the website's server has confirmed it with Safepay. That server proves itself
-- with a confirmation key kept in Vault, so a customer can't mark their own payment as paid. Safe to re-run.

create table if not exists public.payments (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  plan text not null references public.plan_limits(plan),
  provider text not null default 'safepay',
  environment text not null check (environment in ('sandbox', 'production')),
  tracker text not null unique,
  amount_minor bigint not null check (amount_minor > 0),
  currency text not null,
  status text not null default 'created' check (status in ('created', 'paid', 'failed')),
  created_at timestamptz not null default now(),
  paid_at timestamptz,
  period_end date
);
alter table public.payments enable row level security;
revoke all on public.payments from anon, authenticated;
grant select on public.payments to authenticated;
drop policy if exists payments_read on public.payments;
create policy payments_read on public.payments for select to authenticated using (user_id = auth.uid() or public.is_owner());

alter table public.plan_events drop constraint if exists plan_events_method_check;
alter table public.plan_events add constraint plan_events_method_check
  check (method in ('test_payment', 'invoice', 'downgrade', 'owner', 'safepay'));

-- The confirmation key is created once and lives only in Vault and in the website's environment (SAFEPAY_CONFIRM_KEY).
do $$
begin
  if not exists (select 1 from vault.secrets where name = 'safepay_confirm_key') then
    perform vault.create_secret(replace(gen_random_uuid()::text, '-', '') || replace(gen_random_uuid()::text, '-', ''),
                                'safepay_confirm_key', 'ReturnSignal: proves a payment confirmation came from the website server');
  end if;
end $$;

-- Record a checkout the customer has just started. Nothing changes on the account yet.
create or replace function public.payment_start(p_plan text, p_tracker text, p_amount bigint, p_currency text, p_env text)
returns uuid language plpgsql security definer set search_path = public as $$
declare pid uuid;
begin
  if auth.uid() is null then raise exception 'Sign in first.'; end if;
  if p_plan not in ('starter', 'growth') then raise exception 'Only Starter and Growth can be paid by card. Pro is quoted.'; end if;
  if p_tracker !~ '^track_[0-9a-f-]{36}$' then raise exception 'Invalid payment reference.'; end if;
  insert into payments (user_id, plan, environment, tracker, amount_minor, currency)
  values (auth.uid(), p_plan, p_env, p_tracker, p_amount, upper(left(p_currency, 3)))
  returning id into pid;
  return pid;
end $$;
revoke all on function public.payment_start(text, text, bigint, text, text) from public, anon;
grant execute on function public.payment_start(text, text, bigint, text, text) to authenticated;

-- Called by the website server after Safepay says the payment went through (on return or by webhook).
-- Paid once only: a second confirmation for the same payment changes nothing.
create or replace function public.payment_confirm(p_tracker text, p_key text, p_paid boolean)
returns jsonb language plpgsql security definer set search_path = public as $$
declare k text; p payments; old text;
begin
  select decrypted_secret into k from vault.decrypted_secrets where name = 'safepay_confirm_key';
  if k is null or p_key is distinct from k then raise exception 'Not allowed.'; end if;
  select * into p from payments where tracker = p_tracker for update;
  if not found then return jsonb_build_object('ok', false, 'reason', 'unknown'); end if;
  if p.status = 'paid' then return jsonb_build_object('ok', true, 'plan', p.plan, 'already', true); end if;
  if not p_paid then
    update payments set status = 'failed' where id = p.id;
    return jsonb_build_object('ok', false, 'reason', 'not_paid', 'plan', p.plan);
  end if;
  select plan into old from profiles where id = p.user_id;
  update payments set status = 'paid', paid_at = now(), period_end = (now() + interval '1 month')::date where id = p.id;
  update profiles set plan = p.plan where id = p.user_id;
  insert into plan_events (user_id, from_plan, to_plan, amount_usd, method, invoiced_at)
  values (p.user_id, old, p.plan, (select price_usd from plan_limits where plan = p.plan), 'safepay', now());
  return jsonb_build_object('ok', true, 'plan', p.plan, 'user_id', p.user_id);
end $$;
revoke all on function public.payment_confirm(text, text, boolean) from public;
grant execute on function public.payment_confirm(text, text, boolean) to anon, authenticated;
