-- 0030: WhatsApp order confirmation removed from the product (scope). Drops what 0029 added and restores the
-- connection rules from 0024. Safe to re-run.

drop function if exists public.wa_record_sent(text, text, text);
drop function if exists public.wa_inbound(text, text, text, text);
drop function if exists public.wa_status(text, text);
drop table if exists public.wa_messages;

delete from vault.secrets where id in (select secret_id from public.connections where provider = 'whatsapp');
delete from public.connections where provider = 'whatsapp';

alter table public.connections drop constraint if exists connections_provider_check;
alter table public.connections add constraint connections_provider_check
  check (provider in ('shopify', 'woocommerce', 'leopards', 'postex'));
alter table public.connections drop constraint if exists connections_kind_check;
alter table public.connections add constraint connections_kind_check check (kind in ('store', 'courier'));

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
