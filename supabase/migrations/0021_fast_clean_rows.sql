-- Faster engine.clean_rows: one jsonb_agg per step instead of appending to a jsonb array row by row.
-- The old loop copied the whole array on every row, so 20,000 rows ran past the 2-minute statement
-- timeout (16 Dec 2026) before the 3,000-row rule could even answer. Output is unchanged.
create or replace function engine.clean_rows(p_headers jsonb, p_rows jsonb) returns jsonb
language plpgsql immutable as $$
declare
  hdr text[]; generic int := 0; real_named int; best_idx int := 0; best_score int := 0; score int;
  i int; k text; v text; names text[]; seen text[] := '{}'; name text; n int;
  rows jsonb := coalesce(p_rows, '[]'); notes jsonb := '[]';
  dropped_empty int := 0; dropped_total int := 0; total int;
  keep text[] := '{}';
begin
  select array_agg(x) into hdr from jsonb_array_elements_text(coalesce(p_headers, '[]')) x;
  if hdr is null then return jsonb_build_object('headers', '[]'::jsonb, 'rows', rows, 'notes', notes); end if;
  total := jsonb_array_length(rows);

  -- Rows are rebuilt with one jsonb_agg per step. Appending to a jsonb array in a loop copies the
  -- whole array each time, which made 20,000 rows run past the statement timeout.

  -- 1. A title row on top: the real column names sit a few rows down.
  foreach k in array hdr loop
    if btrim(k) = '' or k ~* '^(__empty(_\d+)?|_\d+|field\d+|column\s*\d+|unnamed.*|col\d+)$' then generic := generic + 1; end if;
  end loop;
  real_named := array_length(hdr, 1) - generic;
  if generic * 2 >= array_length(hdr, 1) then
    for i in 0 .. least(total, 10) - 1 loop
      select count(distinct btrim(e.value)) into score
      from jsonb_each_text(rows->i) e
      where btrim(e.value) <> '' and length(btrim(e.value)) <= 60 and engine.try_numeric(e.value) is null and engine.try_date(e.value) is null;
      if score > best_score then best_score := score; best_idx := i; end if;
    end loop;
    if best_score >= 2 and best_score > real_named then
      names := '{}';
      foreach k in array hdr loop
        v := btrim(coalesce(rows->best_idx->>k, ''));
        names := names || case when v = '' then k else v end;
      end loop;
      select coalesce(jsonb_agg((select jsonb_object_agg(names[s], coalesce(x.r->>hdr[s], '')) from generate_subscripts(hdr, 1) s) order by x.ord), '[]')
        into rows from jsonb_array_elements(rows) with ordinality x(r, ord) where x.ord >= best_idx + 2;
      notes := notes || jsonb_build_object('level', 'info', 'message',
        format('The column names were on row %s, under a title. Everything above them was left out.', best_idx + 2));
      hdr := names;
    end if;
  end if;

  -- 2. Trim names, make duplicates unique.
  names := '{}';
  foreach k in array hdr loop
    name := coalesce(nullif(btrim(regexp_replace(k, '\s+', ' ', 'g')), ''), 'Column');
    n := 1;
    while lower(name) = any(seen) loop n := n + 1; name := btrim(regexp_replace(k, '\s+', ' ', 'g')) || ' ' || n; end loop;
    seen := seen || lower(name); names := names || name;
  end loop;
  if names is distinct from hdr then
    select coalesce(jsonb_agg((select jsonb_object_agg(names[s], coalesce(x.r->>hdr[s], '')) from generate_subscripts(hdr, 1) s) order by x.ord), '[]')
      into rows from jsonb_array_elements(rows) with ordinality x(r, ord);
    hdr := names;
  end if;

  -- 3. Empty rows and total lines go.
  with t as (
    select x.r, x.ord, (select count(*) from jsonb_each_text(x.r) e where btrim(e.value) <> '') as filled
    from jsonb_array_elements(rows) with ordinality x(r, ord)
  ), c as (
    select r, ord, filled,
      filled between 1 and 3 and exists (select 1 from jsonb_each_text(r) e where e.value ~* '^\s*(grand\s+)?(sub)?totals?\y|^\s*sum\s*$') as is_total
    from t
  )
  select coalesce(jsonb_agg(r order by ord) filter (where filled > 0 and not is_total), '[]'),
         count(*) filter (where filled = 0), count(*) filter (where is_total)
    into rows, dropped_empty, dropped_total from c;
  if dropped_empty > 0 then notes := notes || jsonb_build_object('level', 'info', 'message', dropped_empty || case when dropped_empty = 1 then ' empty row was' else ' empty rows were' end || ' left out.'); end if;
  if dropped_total > 0 then notes := notes || jsonb_build_object('level', 'info', 'message', dropped_total || case when dropped_total = 1 then ' total line was' else ' total lines were' end || ' left out so totals are not counted as orders.'); end if;

  -- 4. Columns with nothing in them go.
  foreach k in array hdr loop
    if exists (select 1 from jsonb_array_elements(rows) x where btrim(coalesce(x->>k, '')) <> '') then keep := keep || k; end if;
  end loop;
  if array_length(keep, 1) is distinct from array_length(hdr, 1) and coalesce(array_length(keep, 1), 0) > 0 then
    notes := notes || jsonb_build_object('level', 'info', 'message',
      (array_length(hdr, 1) - array_length(keep, 1)) || case when array_length(hdr, 1) - array_length(keep, 1) = 1 then ' empty column was' else ' empty columns were' end || ' ignored.');
    select coalesce(jsonb_agg((select jsonb_object_agg(kk, coalesce(x.r->>kk, '')) from unnest(keep) kk) order by x.ord), '[]')
      into rows from jsonb_array_elements(rows) with ordinality x(r, ord);
    hdr := keep;
  end if;

  return jsonb_build_object('headers', to_jsonb(hdr), 'rows', rows, 'notes', notes);
end $$;
