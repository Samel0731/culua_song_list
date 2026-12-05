-- Backfilled streams (listed=false) stay off the public list until a song is published.
-- Nullable on purpose: a restore of an older backup fills NULL, which counts as visible.
alter table public.archive_streams add column listed boolean default true;

-- Comment candidates on backfilled streams are still created, but never auto-published.
do $$ declare definition text; begin
 definition := pg_get_functiondef('public.archive_apply_scan(text,jsonb)'::regprocedure);
 definition := replace(definition,
 'and exists(select 1 from public.archive_streams where video_id=vid and scan_complete and c.timestamp_seconds<duration)',
 'and exists(select 1 from public.archive_streams where video_id=vid and scan_complete and c.timestamp_seconds<duration and listed is not false)');
 if definition not like '%c.timestamp_seconds<duration and listed is not false)%' then
  raise exception 'Auto-publish stream anchor missing';
 end if;
 execute definition;
end $$;

notify pgrst,'reload schema';
