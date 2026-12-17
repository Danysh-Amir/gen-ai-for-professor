-- Live connections to stores (Shopify, WooCommerce) and couriers (Leopards, PostEx).
-- Credentials are kept encrypted in Supabase Vault; the connections table only holds a pointer to the secret.
-- Nothing here can be reached from the browser: every change goes through these functions, which check the caller.

create table if not exists public.connections (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  provider text not null check (provider in ('shopify', 'woocommerce', 'leopards', 'postex')),
  kind text not null check (kind in ('store', 'courier')),
  status text not null default 'connected' check (status in ('connected', 'syncing', 'error')),
  label text,                 -- what the customer sees: shop address or account name
  shop_domain text,           -- stores only
  secret_id uuid,             -- vault.secrets id; never selectable by customers
  last_sync_at timestamptz,
  last_sync_status text,
  last_error text,
  synced_records int not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, provider)
);
alter table public.connections enable row level security;
drop policy if exists connections_read on public.connections;
create policy connections_read on public.connections for select to authenticated using (user_id = auth.uid());
revoke all on public.connections from anon, authenticated;
grant select (id, provider, kind, status, label, shop_domain, last_sync_at, last_sync_status, last_error, synced_records, created_at, updated_at)
  on public.connections to authenticated;

-- One-time values that tie a sign-in at Shopify or WooCommerce back to the customer who started it.
create table if not exists public.oauth_states (
  state text primary key,
  user_id uuid not null references public.profiles(id) on delete cascade,
  provider text not null,
  shop text,
  created_at timestamptz not null default now()
);
alter table public.oauth_states enable row level security;
revoke all on public.oauth_states from anon, authenticated;

-- Start a sign-in: returns a random state the provider sends back.
create or replace function public.oauth_state_create(p_provider text, p_shop text)
returns text language plpgsql security definer set search_path = public as $$
declare s text := replace(gen_random_uuid()::text, '-', '') || replace(gen_random_uuid()::text, '-', '');
begin
  if auth.uid() is null then raise exception 'Sign in first.'; end if;
  if p_provider not in ('shopify', 'woocommerce') then raise exception 'Unknown provider.'; end if;
  delete from oauth_states where created_at < now() - interval '1 day';
  insert into oauth_states (state, user_id, provider, shop) values (s, auth.uid(), p_provider, nullif(btrim(p_shop), ''));
  return s;
end $$;
revoke all on function public.oauth_state_create(text, text) from public, anon;
grant execute on function public.oauth_state_create(text, text) to authenticated;

-- Save or replace a connection's credentials for the signed-in customer.
create or replace function public.connection_save(p_provider text, p_label text, p_shop text, p_secret jsonb)
returns uuid language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid(); c connections; k text; sid uuid;
begin
  if uid is null then raise exception 'Sign in first.'; end if;
  k := case when p_provider in ('shopify', 'woocommerce') then 'store' when p_provider in ('leopards', 'postex') then 'courier' end;
  if k is null then raise exception 'Unknown provider.'; end if;
  if p_secret is null or jsonb_typeof(p_secret) <> 'object' or octet_length(p_secret::text) > 4000 then raise exception 'Invalid credentials.'; end if;
  select * into c from connections where user_id = uid and provider = p_provider;
  if c.secret_id is not null then
    perform vault.update_secret(c.secret_id, p_secret::text);
    sid := c.secret_id;
  else
    sid := vault.create_secret(p_secret::text, 'connection:' || uid || ':' || p_provider || ':' || gen_random_uuid(), 'ReturnSignal connection credentials');
  end if;
  insert into connections (user_id, provider, kind, status, label, shop_domain, secret_id, last_error, updated_at)
  values (uid, p_provider, k, 'connected', left(p_label, 120), left(p_shop, 255), sid, null, now())
  on conflict (user_id, provider) do update
    set status = 'connected', label = excluded.label, shop_domain = excluded.shop_domain, secret_id = excluded.secret_id, last_error = null, updated_at = now()
  returning id into sid;
  return sid;
end $$;
revoke all on function public.connection_save(text, text, text, jsonb) from public, anon;
grant execute on function public.connection_save(text, text, text, jsonb) to authenticated;

-- WooCommerce sends the keys from the store's server, not the customer's browser, so this one is keyed by the state.
create or replace function public.connection_save_from_state(p_state text, p_provider text, p_label text, p_shop text, p_secret jsonb)
returns boolean language plpgsql security definer set search_path = public as $$
declare st oauth_states; c connections; sid uuid;
begin
  delete from oauth_states where state = p_state and provider = p_provider and created_at > now() - interval '30 minutes' returning * into st;
  if st.user_id is null then return false; end if;
  if p_secret is null or jsonb_typeof(p_secret) <> 'object' or octet_length(p_secret::text) > 4000 then return false; end if;
  select * into c from connections where user_id = st.user_id and provider = p_provider;
  if c.secret_id is not null then
    perform vault.update_secret(c.secret_id, p_secret::text); sid := c.secret_id;
  else
    sid := vault.create_secret(p_secret::text, 'connection:' || st.user_id || ':' || p_provider || ':' || gen_random_uuid(), 'ReturnSignal connection credentials');
  end if;
  insert into connections (user_id, provider, kind, status, label, shop_domain, secret_id, updated_at)
  values (st.user_id, p_provider, 'store', 'connected', left(coalesce(p_label, st.shop), 120), left(coalesce(p_shop, st.shop), 255), sid, now())
  on conflict (user_id, provider) do update
    set status = 'connected', label = excluded.label, shop_domain = excluded.shop_domain, secret_id = excluded.secret_id, last_error = null, updated_at = now();
  return true;
end $$;
revoke all on function public.connection_save_from_state(text, text, text, text, jsonb) from public;
grant execute on function public.connection_save_from_state(text, text, text, text, jsonb) to anon, authenticated;

-- Check a returning Shopify sign-in: the state must be this customer's, recent, and for the same shop. Used once.
create or replace function public.oauth_state_take(p_state text, p_provider text)
returns text language plpgsql security definer set search_path = public as $$
declare st oauth_states;
begin
  delete from oauth_states where state = p_state and provider = p_provider and user_id = auth.uid()
    and created_at > now() - interval '30 minutes' returning * into st;
  return st.shop;  -- null when the state is unknown, expired or someone else's
end $$;
revoke all on function public.oauth_state_take(text, text) from public, anon;
grant execute on function public.oauth_state_take(text, text) to authenticated;

-- The website's server reads the customer's own credentials to sync. Never called from the browser.
create or replace function public.connection_secret(p_provider text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare c connections; s text;
begin
  select * into c from connections where user_id = auth.uid() and provider = p_provider;
  if c.secret_id is null then return null; end if;
  select decrypted_secret into s from vault.decrypted_secrets where id = c.secret_id;
  return s::jsonb;
end $$;
revoke all on function public.connection_secret(text) from public, anon;
grant execute on function public.connection_secret(text) to authenticated;

create or replace function public.connection_remove(p_provider text)
returns void language plpgsql security definer set search_path = public as $$
declare c connections;
begin
  delete from connections where user_id = auth.uid() and provider = p_provider returning * into c;
  if c.secret_id is not null then delete from vault.secrets where id = c.secret_id; end if;
end $$;
revoke all on function public.connection_remove(text) from public, anon;
grant execute on function public.connection_remove(text) to authenticated;

create or replace function public.connection_mark(p_provider text, p_status text, p_message text, p_records int)
returns void language sql security definer set search_path = public as $$
  update connections set
    status = case when p_status in ('connected', 'syncing', 'error') then p_status else status end,
    last_sync_at = case when p_status <> 'syncing' then now() else last_sync_at end,
    last_sync_status = case when p_status <> 'syncing' then left(p_message, 300) else last_sync_status end,
    last_error = case when p_status = 'error' then left(p_message, 300) else null end,
    synced_records = synced_records + greatest(coalesce(p_records, 0), 0),
    updated_at = now()
  where user_id = auth.uid() and provider = p_provider;
$$;
revoke all on function public.connection_mark(text, text, text, int) from public, anon;
grant execute on function public.connection_mark(text, text, text, int) to authenticated;

-- A sync becomes an ordinary upload, already read and matched, waiting in Uploads for the customer to confirm and
-- answer the data checks. Same path as a CSV from then on, so nothing is analysed without the customer.
create or replace function public.connection_stage_upload(p_provider text, p_kind text, p_filename text, p_headers jsonb, p_mapping jsonb, p_rows jsonb)
returns uuid language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid(); up uuid; n int;
begin
  if uid is null then raise exception 'Sign in first.'; end if;
  if not exists (select 1 from connections where user_id = uid and provider = p_provider) then raise exception 'Connect the account first.'; end if;
  if p_kind not in ('returns', 'orders') then raise exception 'Unknown file type.'; end if;
  n := coalesce(jsonb_array_length(p_rows), 0);
  if n = 0 then return null; end if;
  if n > 30000 then raise exception 'A single sync can stage up to 30,000 rows.'; end if;
  insert into uploads (user_id, kind, filename, file_path, status, headers, column_mapping, ai_mapping, sample_rows, row_count, data_notes)
  values (uid, p_kind, left(p_filename, 200), 'connection://' || p_provider, 'needs_confirmation', p_headers, p_mapping, p_mapping,
          (select jsonb_agg(e) from (select e from jsonb_array_elements(p_rows) with ordinality t(e, i) order by i limit 5) s),
          n, jsonb_build_array(jsonb_build_object('level', 'info', 'message', 'Imported directly from your connected account, so the columns are already matched.')))
  returning id into up;
  insert into upload_rows (upload_id, user_id, row_no, data)
  select up, uid, i::int, e from jsonb_array_elements(p_rows) with ordinality t(e, i);
  return up;
end $$;
revoke all on function public.connection_stage_upload(text, text, text, jsonb, jsonb, jsonb) from public, anon;
grant execute on function public.connection_stage_upload(text, text, text, jsonb, jsonb, jsonb) to authenticated;

-- Parcels to follow with the couriers: tracking numbers come from the store's fulfilments (Shopify, WooCommerce).
create table if not exists public.shipments (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  courier text not null,          -- leopards, postex, tcs, other
  order_id text,
  tracking text not null,
  status text,
  final boolean not null default false,
  booked_at date,
  updated_at timestamptz not null default now(),
  unique (user_id, tracking)
);
alter table public.shipments enable row level security;
drop policy if exists shipments_read on public.shipments;
create policy shipments_read on public.shipments for select to authenticated using (user_id = auth.uid());
revoke all on public.shipments from anon, authenticated;
grant select on public.shipments to authenticated;

-- p_rows: [{"courier": "leopards", "order_id": "#1001", "tracking": "KI7512345678", "booked_at": "2026-12-01"}]
create or replace function public.shipments_save(p_rows jsonb)
returns int language plpgsql security definer set search_path = public as $$
declare n int;
begin
  if auth.uid() is null then raise exception 'Sign in first.'; end if;
  insert into shipments (user_id, courier, order_id, tracking, booked_at)
  select auth.uid(), left(lower(coalesce(r->>'courier', 'other')), 40), left(r->>'order_id', 120), left(btrim(r->>'tracking'), 80),
         case when r->>'booked_at' ~ '^\d{4}-\d{2}-\d{2}' then left(r->>'booked_at', 10)::date end
  from jsonb_array_elements(coalesce(p_rows, '[]')) r
  where nullif(btrim(r->>'tracking'), '') is not null
  on conflict (user_id, tracking) do update set courier = excluded.courier, order_id = coalesce(excluded.order_id, shipments.order_id);
  get diagnostics n = row_count;
  return n;
end $$;
revoke all on function public.shipments_save(jsonb) from public, anon;
grant execute on function public.shipments_save(jsonb) to authenticated;

-- p_rows: [{"tracking": "...", "status": "Returned to shipper", "final": true}]
create or replace function public.shipments_update(p_rows jsonb)
returns void language sql security definer set search_path = public as $$
  update shipments s set status = left(r->>'status', 120), final = coalesce((r->>'final')::boolean, false), updated_at = now()
  from jsonb_array_elements(coalesce(p_rows, '[]')) r
  where s.user_id = auth.uid() and s.tracking = r->>'tracking';
$$;
revoke all on function public.shipments_update(jsonb) from public, anon;
grant execute on function public.shipments_update(jsonb) to authenticated;

-- Courier results update the delivery outcome of orders already imported, then the figures are recalculated.
-- p_rows: [{"order_id": "#1001", "outcome": "returned", "courier": "Leopards"}]
create or replace function public.orders_set_outcome(p_rows jsonb)
returns int language plpgsql security definer set search_path = public as $$
declare n int;
begin
  if auth.uid() is null then raise exception 'Sign in first.'; end if;
  update orders o set outcome = r->>'outcome', rider_ref = coalesce(o.rider_ref, left(r->>'courier', 80))
  from jsonb_array_elements(coalesce(p_rows, '[]')) r
  where o.user_id = auth.uid() and o.order_id = r->>'order_id'
    and r->>'outcome' in ('pending', 'delivered', 'refused', 'returned') and o.outcome is distinct from r->>'outcome';
  get diagnostics n = row_count;
  return n;
end $$;
revoke all on function public.orders_set_outcome(jsonb) from public, anon;
grant execute on function public.orders_set_outcome(jsonb) to authenticated;
