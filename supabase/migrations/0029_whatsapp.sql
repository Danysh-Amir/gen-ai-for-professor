-- 0029: WhatsApp order confirmation. A seller connects the WhatsApp Business Cloud API (Meta) with a phone number ID
-- and access token; ReturnSignal messages buyers of risky cash-on-delivery orders before dispatch, and their reply
-- ("1"/"haan" to confirm, "2"/"nahi" to cancel) comes back through Meta's webhook and shows on the COD page.
-- Without the API, the page still offers a one-tap wa.me link with the message filled in. Safe to re-run.

alter table public.connections drop constraint if exists connections_provider_check;
alter table public.connections add constraint connections_provider_check
  check (provider in ('shopify', 'woocommerce', 'leopards', 'postex', 'whatsapp'));
alter table public.connections drop constraint if exists connections_kind_check;
alter table public.connections add constraint connections_kind_check check (kind in ('store', 'courier', 'channel'));

create or replace function public.connection_save(p_provider text, p_label text, p_shop text, p_secret jsonb)
returns uuid language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid(); c connections; k text; sid uuid;
begin
  if uid is null then raise exception 'Sign in first.'; end if;
  k := case when p_provider in ('shopify', 'woocommerce') then 'store' when p_provider in ('leopards', 'postex') then 'courier' when p_provider = 'whatsapp' then 'channel' end;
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

create table if not exists public.wa_messages (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  order_id text not null,
  phone text not null,
  wa_id text unique,
  status text not null default 'sent' check (status in ('sent', 'delivered', 'read', 'failed')),
  decision text check (decision in ('confirmed', 'cancelled')),
  reply text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, order_id)
);
alter table public.wa_messages enable row level security;
revoke all on public.wa_messages from anon, authenticated;
grant select on public.wa_messages to authenticated;
drop policy if exists wa_messages_read on public.wa_messages;
create policy wa_messages_read on public.wa_messages for select to authenticated using (user_id = auth.uid());

-- The website records each message it sent. Sending again for the same order replaces the earlier one.
create or replace function public.wa_record_sent(p_order text, p_phone text, p_wa_id text) returns void
language sql security definer set search_path = public as $$
  insert into wa_messages (user_id, order_id, phone, wa_id)
  select auth.uid(), left(p_order, 80), left(p_phone, 20), left(p_wa_id, 200) where auth.uid() is not null
  on conflict (user_id, order_id) do update set phone = excluded.phone, wa_id = excluded.wa_id, status = 'sent',
    decision = null, reply = null, updated_at = now();
$$;
revoke all on function public.wa_record_sent(text, text, text) from public, anon;
grant execute on function public.wa_record_sent(text, text, text) to authenticated;

-- Called by the webhook route after it has checked Meta's signature.
create or replace function public.wa_inbound(p_phone_number_id text, p_from text, p_text text, p_context text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare uid uuid; m wa_messages; t text := lower(btrim(coalesce(p_text, ''))); d text;
begin
  select user_id into uid from connections where provider = 'whatsapp' and shop_domain = p_phone_number_id;
  if uid is null then return jsonb_build_object('ok', false, 'reason', 'unknown_number'); end if;
  select * into m from wa_messages where user_id = uid and wa_id = p_context;
  if m.id is null then
    select * into m from wa_messages where user_id = uid and regexp_replace(phone, '\D', '', 'g') = regexp_replace(coalesce(p_from, ''), '\D', '', 'g')
    order by (decision is null) desc, created_at desc limit 1;
  end if;
  if m.id is null then return jsonb_build_object('ok', false, 'reason', 'no_message'); end if;
  d := case when t ~ '^(1|yes|y|ok|okay|confirm|confirmed|haan|han|haa|ji|jee|g|theek|thik)\y' then 'confirmed'
            when t ~ '^(2|no|n|nahi|nahin|nai|cancel|cancelled|mat)\y' then 'cancelled' end;
  update wa_messages set reply = left(p_text, 300), decision = coalesce(d, decision), status = 'read', updated_at = now() where id = m.id;
  return jsonb_build_object('ok', true, 'decision', d);
end $$;
revoke all on function public.wa_inbound(text, text, text, text) from public;
grant execute on function public.wa_inbound(text, text, text, text) to anon, authenticated;

create or replace function public.wa_status(p_wa_id text, p_status text) returns void
language sql security definer set search_path = public as $$
  update wa_messages set status = p_status, updated_at = now()
  where wa_id = p_wa_id and p_status in ('delivered', 'read', 'failed')
    and not (status = 'read' and p_status = 'delivered');
$$;
revoke all on function public.wa_status(text, text) from public;
grant execute on function public.wa_status(text, text) to anon, authenticated;
