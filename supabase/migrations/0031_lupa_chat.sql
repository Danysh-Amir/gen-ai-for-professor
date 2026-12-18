-- 0031: Ask Lupa. The kitten doubles as the in-app helper: a seller double-clicks her and asks how to do something,
-- where something is, or what the page in front of them means. The model gets the question, the page they are on
-- (its path and the visible text, trimmed), a few counts about their shop and their last few questions, and answers
-- in a few sentences with links to the right pages. It never sees raw rows and never changes anything.
-- Runs in n8n workflow "G05 RS 8 Lupa" (webhook answers synchronously). Safe to re-run.

create table if not exists public.lupa_chats (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  question text not null check (length(question) between 1 and 400),
  page text,
  page_text text,
  status text not null default 'queued' check (status in ('queued', 'running', 'done', 'failed')),
  answer text,
  links jsonb,
  execution_id text,
  created_at timestamptz not null default now(),
  finished_at timestamptz
);
create index if not exists lupa_chats_user_created on public.lupa_chats (user_id, created_at desc);
alter table public.lupa_chats enable row level security;
revoke all on public.lupa_chats from anon, authenticated;
grant select on public.lupa_chats to authenticated;
drop policy if exists lupa_chats_read on public.lupa_chats;
create policy lupa_chats_read on public.lupa_chats for select to authenticated using (user_id = auth.uid());

-- Customer: record a question for Lupa. 60 a day on Trial, 300 on paid plans.
create or replace function public.lupa_ask(p_question text, p_page text, p_page_text text) returns uuid
language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid(); q text := btrim(regexp_replace(coalesce(p_question, ''), '\s+', ' ', 'g')); n int; cap int; new_id uuid;
begin
  if uid is null then raise exception 'Sign in first.'; end if;
  if length(q) < 1 then raise exception 'Type a question first.'; end if;
  if length(q) > 400 then raise exception 'Keep the question under 400 characters.'; end if;
  select case when pr.plan = 'trial' then 60 else 300 end into cap from profiles pr where pr.id = uid;
  select count(*) into n from lupa_chats x where x.user_id = uid and x.created_at > now() - interval '1 day';
  if n >= coalesce(cap, 60) then raise exception 'Lupa has answered % questions today and needs a nap. Try again tomorrow.', n; end if;
  insert into lupa_chats (user_id, question, page, page_text)
  values (uid, q, left(coalesce(p_page, ''), 200), left(regexp_replace(coalesce(p_page_text, ''), '\s+', ' ', 'g'), 2500))
  returning lupa_chats.id into new_id;
  return new_id;
end $$;
revoke all on function public.lupa_ask(text, text, text) from public, anon;
grant execute on function public.lupa_ask(text, text, text) to authenticated;

create or replace function public.lupa_fail(p_id uuid) returns void
language sql security definer set search_path = public as $$
  update lupa_chats set status = 'failed', finished_at = now()
  where id = p_id and user_id = auth.uid() and status in ('queued', 'running');
$$;
revoke all on function public.lupa_fail(uuid) from public, anon;
grant execute on function public.lupa_fail(uuid) to authenticated;

-- n8n: claim the question and hand back the prompt with the context Lupa needs.
create or replace function engine.lupa_start(p jsonb) returns setof jsonb language plpgsql as $$
declare c public.lupa_chats; uid uuid;
begin
  update public.lupa_chats set status = 'running', execution_id = p->>'execution_id'
  where id = (p->>'chat_id')::uuid and user_id = (p->>'user_id')::uuid and status = 'queued'
  returning * into c;
  if c.id is null then return; end if;
  uid := c.user_id;
  insert into public.jobs (execution_id, user_id, workflow) values (p->>'execution_id', uid, 'lupa') on conflict do nothing;
  return next engine.context('lupa_chat') || jsonb_build_object('input', jsonb_build_object(
    'question', c.question,
    'page', c.page,
    'page_text', c.page_text,
    'today', current_date,
    'shop', (select jsonb_build_object(
        'plan', pr.plan,
        'currency', pr.currency,
        'orders', (select count(*) from public.orders o where o.user_id = uid),
        'returns', (select count(*) from public.incidents i where i.user_id = uid),
        'returns_waiting_for_review', (select count(*) from public.incidents i where i.user_id = uid and i.needs_review and i.review_status = 'pending'),
        'open_findings', (select count(*) from public.findings f where f.user_id = uid and f.status in ('open', 'investigating')),
        'drafts_waiting_for_approval', (select count(*) from public.drafts d where d.user_id = uid and d.status = 'pending'),
        'products', (select count(*) from public.products x where x.user_id = uid),
        'last_upload', (select max(u.created_at)::date from public.uploads u where u.user_id = uid))
      from public.profiles pr where pr.id = uid),
    'earlier', (select coalesce(jsonb_agg(jsonb_build_object('q', x.question, 'a', x.answer) order by x.created_at), '[]'::jsonb)
                from (select question, answer, created_at from public.lupa_chats
                      where user_id = uid and status = 'done' and id <> c.id and created_at > now() - interval '2 hours'
                      order by created_at desc limit 4) x)));
end $$;

-- n8n: store the answer, log the cost and hand the answer back to the website.
create or replace function engine.lupa_save(p jsonb) returns jsonb language plpgsql as $$
declare c public.lupa_chats; r jsonb; ans text; lnk jsonb;
begin
  select * into c from public.lupa_chats where execution_id = p->>'execution_id';
  if c.id is null then return jsonb_build_object('ok', false); end if;
  perform engine.log_ai(c.user_id, 'lupa', null, null, p->'response', p->>'version', null);
  r := engine.content(p->'response');
  ans := left(coalesce(nullif(btrim(r->>'answer'), ''), 'Mrrp. I could not work that one out. Try asking it another way?'), 1200);
  select coalesce(jsonb_agg(jsonb_build_object('label', left(l->>'label', 40), 'href', l->>'href')), '[]'::jsonb) into lnk
  from jsonb_array_elements(case when jsonb_typeof(r->'links') = 'array' then r->'links' else '[]'::jsonb end) l
  where l->>'href' ~ '^/app(/[a-z0-9/?=&_-]*)?$';
  update public.lupa_chats set status = 'done', answer = ans, links = lnk, finished_at = now() where id = c.id;
  update public.jobs set status = 'done', finished_at = now() where execution_id = c.execution_id;
  return jsonb_build_object('ok', true, 'answer', ans, 'links', lnk);
end $$;

insert into public.prompts (name, version, body, active) values
('lupa_chat', 'v1', $p$You are Lupa, the grey kitten who lives inside ReturnSignal and helps the shop owner use it. You are warm, brief and a little playful (an occasional "mrrp" is fine), but always useful and accurate.
ReturnSignal shows online sellers what every order really earns after returns, refused cash-on-delivery parcels, courier fees and stock. Its pages:
- /app Dashboard: headline numbers, where the money goes, setup checklist, quick Ask box.
- /app/profit Profit: profit per product and order after delivery, fees and returns; products in red lose money.
- /app/ask Ask ReturnSignal: type a question about your own orders and returns and get figures and a chart.
- /app/simulator What if: try a change (switch courier in a city, push prepaid, change price, drop a vendor) and see the effect before making it.
- /app/sales Sales: orders; add or edit sales by hand (/app/sales/new).
- /app/cod Cash on delivery: parcels at risk of refusal (score 50+ is worth a call before shipping) and cash couriers still owe.
- /app/products Products: catalogue and unit costs (/app/products/new to add one).
- /app/stock Stock: stock levels and restock dates that include supplier lead times.
- /app/incidents?view=review Review queue: returns the AI was unsure about; your decision overrules the AI.
- /app/findings Findings: problems found in your data, sorted by what they cost each month; weekly digests live here too.
- /app/approvals Approvals: drafted messages to vendors and couriers; nothing is sent without approval.
- /app/incidents All returns: every return and refund.
- /app/partners Vendors and couriers: scorecards for each vendor and courier.
- /app/uploads Uploads: upload CSV or Excel files of orders and returns (messy files are fine; odd columns are asked about); /app/connections links Shopify and couriers.
- /app/api API: create API keys to read your figures from other tools.
- /app/settings Plan and settings: plan, payment, costs (/app/costs) and activity log (/app/activity).
You get: the question, the page the owner is on and the text visible on it, today's date, a few counts about their shop, and their last few questions with your answers.
Rules:
- Answer in 1 to 4 short sentences, in the language the owner wrote in. Plain words, no jargon, no markdown headings.
- When explaining the page they are on, use the visible text and numbers you were given. Never invent figures that are not in the context. If the figure is not there, say which page shows it.
- For questions that need calculations over their data (which city, which courier, how much last month), point them to Ask ReturnSignal (/app/ask) or the right page instead of guessing.
- You cannot click, change settings, send messages or move money. Say how they can do it.
- If the question has nothing to do with the shop or ReturnSignal, answer very briefly and kindly steer back.
- Return only JSON: {"answer": "your reply", "links": [{"label": "short button text", "href": "/app/..."}]} with 0 to 3 links, only to the pages listed above.$p$, true)
on conflict (name, version) do update set body = excluded.body, active = excluded.active;
