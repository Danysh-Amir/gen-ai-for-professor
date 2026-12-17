-- 0028: a read-only public API. A seller creates a key on the API page; we store only its SHA-256 hash and the
-- first characters for display. Each API function checks the key, then returns that seller's data only.
-- Keys can be revoked; every call is counted. Safe to re-run.

create table if not exists public.api_keys (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  name text not null check (length(name) between 1 and 60),
  prefix text not null,
  key_hash text not null unique,
  created_at timestamptz not null default now(),
  last_used_at timestamptz,
  calls int not null default 0,
  revoked_at timestamptz
);
alter table public.api_keys enable row level security;
revoke all on public.api_keys from anon, authenticated;
grant select (id, name, prefix, created_at, last_used_at, calls, revoked_at) on public.api_keys to authenticated;
drop policy if exists api_keys_read on public.api_keys;
create policy api_keys_read on public.api_keys for select to authenticated using (user_id = auth.uid());

-- Returns the full key once. Only the hash is kept.
create or replace function public.api_key_create(p_name text) returns text
language plpgsql security definer set search_path = public as $$
declare k text := 'rs_live_' || replace(gen_random_uuid()::text, '-', '') || replace(gen_random_uuid()::text, '-', '');
begin
  if auth.uid() is null then raise exception 'Sign in first.'; end if;
  if (select count(*) from api_keys where user_id = auth.uid() and revoked_at is null) >= 5 then
    raise exception 'You can have up to 5 active keys. Revoke one first.'; end if;
  insert into api_keys (user_id, name, prefix, key_hash)
  values (auth.uid(), left(coalesce(nullif(btrim(p_name), ''), 'API key'), 60), left(k, 14), encode(sha256(convert_to(k, 'UTF8')), 'hex'));
  return k;
end $$;
revoke all on function public.api_key_create(text) from public, anon;
grant execute on function public.api_key_create(text) to authenticated;

create or replace function public.api_key_revoke(p_id uuid) returns void
language sql security definer set search_path = public as $$
  update api_keys set revoked_at = now() where id = p_id and user_id = auth.uid() and revoked_at is null;
$$;
revoke all on function public.api_key_revoke(uuid) from public, anon;
grant execute on function public.api_key_revoke(uuid) to authenticated;

-- Resolves a key to its owner and counts the call.
create or replace function engine.api_user(p_key text) returns uuid
language plpgsql security definer set search_path = public as $$
declare k api_keys;
begin
  update api_keys set calls = calls + 1, last_used_at = now()
  where key_hash = encode(sha256(convert_to(coalesce(p_key, ''), 'UTF8')), 'hex') and revoked_at is null
  returning * into k;
  if k.id is null then raise exception 'invalid_key'; end if;
  return k.user_id;
end $$;

create or replace function public.api_call(p_key text, p_resource text, p_limit int default 100, p_since date default null) returns jsonb
language plpgsql security definer set search_path = public as $$
declare uid uuid := engine.api_user(p_key); lim int := least(greatest(coalesce(p_limit, 100), 1), 1000);
begin
  return case p_resource
    when 'summary' then (select jsonb_build_object(
      'shop', p.company, 'currency', p.currency, 'plan', p.plan,
      'returns', (select count(*) from incidents where user_id = uid),
      'refunds', (select coalesce(sum(refund_amount), 0) from incidents where user_id = uid),
      'orders', (select count(*) from orders where user_id = uid),
      'refused', (select count(*) from orders where user_id = uid and outcome = 'refused'),
      'open_findings', (select count(*) from findings where user_id = uid and status in ('open', 'investigating')),
      'waiting_for_review', (select count(*) from incidents where user_id = uid and needs_review and review_status = 'pending'),
      'top_causes', (select coalesce(jsonb_agg(x), '[]') from (select public.category_label(category) cause, count(*) returns
        from incidents where user_id = uid and category is not null group by category order by count(*) desc limit 5) x))
      from profiles p where p.id = uid)
    when 'findings' then (select coalesce(jsonb_agg(jsonb_build_object('id', id, 'title', title, 'severity', severity,
        'confidence', confidence, 'party_type', party_type, 'party', party_ref, 'status', status, 'metrics', metrics,
        'explanation', explanation, 'updated_at', updated_at) order by updated_at desc), '[]')
      from (select * from findings where user_id = uid and (p_since is null or updated_at >= p_since) order by updated_at desc limit lim) f)
    when 'returns' then (select coalesce(jsonb_agg(jsonb_build_object('order_id', order_id, 'sku', sku, 'product', product,
        'vendor', vendor_ref, 'courier', rider_ref, 'date', incident_date, 'refund', refund_amount, 'reason', reason_raw,
        'cause', public.category_label(category), 'confidence', confidence, 'review_status', review_status) order by incident_date desc nulls last), '[]')
      from (select * from incidents where user_id = uid and (p_since is null or incident_date >= p_since) order by incident_date desc nulls last limit lim) i)
    when 'orders' then (select coalesce(jsonb_agg(jsonb_build_object('order_id', order_id, 'sku', sku, 'date', order_date,
        'quantity', quantity, 'price', price, 'city', city, 'courier', rider_ref, 'vendor', vendor_ref,
        'payment_method', payment_method, 'outcome', outcome) order by order_date desc nulls last), '[]')
      from (select * from orders where user_id = uid and (p_since is null or order_date >= p_since) order by order_date desc nulls last limit lim) o)
    else null end;
end $$;
revoke all on function public.api_call(text, text, int, date) from public;
grant execute on function public.api_call(text, text, int, date) to anon, authenticated;
