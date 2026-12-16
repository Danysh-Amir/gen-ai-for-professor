-- Review queue: "Save decision" writes the optional note for the team. Migration 0017 added the
-- review_note column but customers were only allowed to update category, needs_review and review_status,
-- so every save was refused. Allow the note column too; row level security still limits each shop to its own rows.
grant update (review_note) on public.incidents to authenticated;
