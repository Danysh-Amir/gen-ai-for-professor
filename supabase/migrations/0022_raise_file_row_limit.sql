-- Row limits from load tests on 16 Dec 2026 (live engine, Pro test account, deepseek-flash):
--   3,000 returns:  read 4 s,  analysed in 57 s,     120 AI calls, $0.15
--   30,000 returns: read 21 s, analysed in 5 min 24 s, 1,200 AI calls, $1.48
--   50,000 returns: read 109 s (near the 2-minute statement timeout), analysis over 15 min
-- So one file can hold up to 30,000 rows (combined files too). The website checks the same number first
-- (app/app/actions.ts MAX_ROWS); this rule is the engine's backstop.
-- Monthly return records per plan: Trial 5,000, Starter 20,000, Growth 50,000, Pro 1,000,000.
do $$
declare d text;
begin
  d := pg_get_functiondef('engine.intake_save_rows(jsonb)'::regprocedure);
  d := regexp_replace(d,
    'if n > \d+ then raise exception ''The file has % rows\. The limit is [0-9,]+ rows per file:[^'']*'', n; end if;',
    'if n > 30000 then raise exception ''The file has % rows. The limit is 30,000 rows per file: split it into smaller exports and upload them one after another.'', n; end if;');
  if position('n > 30000' in d) = 0 then raise exception 'intake_save_rows: limit line not found'; end if;
  execute d;

  d := pg_get_functiondef('public.combine_apply(uuid,jsonb)'::regprocedure);
  d := regexp_replace(d,
    'if \(plan->>''rows''\)::int > \d+ then raise exception ''The combined file would have % rows\. The limit is [0-9,]+\.'', plan->>''rows''; end if;',
    'if (plan->>''rows'')::int > 30000 then raise exception ''The combined file would have % rows. The limit is 30,000.'', plan->>''rows''; end if;');
  if position('> 30000' in d) = 0 then raise exception 'combine_apply: limit line not found'; end if;
  execute d;
end $$;

update public.plan_limits set monthly_records = case plan
  when 'trial' then 5000 when 'starter' then 20000 when 'growth' then 50000 when 'enterprise' then 1000000 end
where plan in ('trial', 'starter', 'growth', 'enterprise');
