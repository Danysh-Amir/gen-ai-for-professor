-- 0017: faster review queue.
-- A note can be kept with each review decision, and every suggestion the AI made can be accepted
-- in one step (undoable from Activity). Records with no clear cause or with text that tried to
-- instruct the AI always stay for a person to decide. Safe to re-run.

alter table public.incidents add column if not exists review_note text;

create or replace function public.accept_review_suggestions() returns int
language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid(); ids jsonb; n int;
begin
  if uid is null then raise exception 'Sign in first'; end if;
  select coalesce(jsonb_agg(id), '[]') into ids from incidents
  where user_id = uid and needs_review and review_status = 'pending'
    and category is not null and category <> 'unknown' and not suspicious_input;
  update incidents set needs_review = false, review_status = 'confirmed'
  where user_id = uid and id in (select (jsonb_array_elements_text(ids))::uuid);
  get diagnostics n = row_count;
  if n > 0 then
    perform engine.log(uid, 'review_accepted', 'Accepted the AI''s cause for ' || engine.count_text(n, 'return', 'returns'), jsonb_build_object('ids', ids));
    perform refresh_insights();
  end if;
  return n;
end $$;
revoke all on function public.accept_review_suggestions() from public, anon;
grant execute on function public.accept_review_suggestions() to authenticated;

-- Undo learns to put accepted suggestions back in the queue.
create or replace function public.undo_review_accept(p_id uuid) returns void
language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid(); a activity_log;
begin
  select * into a from activity_log where id = p_id and user_id = uid and action = 'review_accepted' and undone_at is null;
  if not found then raise exception 'That change cannot be undone.'; end if;
  update incidents set needs_review = true, review_status = 'pending'
  where user_id = uid and review_status = 'confirmed' and id in (select (jsonb_array_elements_text(a.data->'ids'))::uuid);
  update activity_log set undone_at = now() where id = a.id;
  perform refresh_insights();
end $$;
revoke all on function public.undo_review_accept(uuid) from public, anon;
grant execute on function public.undo_review_accept(uuid) to authenticated;
