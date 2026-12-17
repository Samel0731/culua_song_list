-- Viewers also write down talk between songs. A line without an artist is no evidence against a published song.
do $$ declare definition text; before text; begin
 definition := pg_get_functiondef('public.archive_apply_scan(text,jsonb)'::regprocedure);
 before := definition;
 definition := replace(definition,'where not exists(select 1 from (','where btrim(coalesce(seen->>''artist'',''''))<>'''' and not exists(select 1 from (');
 if definition = before then raise exception 'Scan conflict anchor missing'; end if;
 execute definition;
end $$;

notify pgrst,'reload schema';
