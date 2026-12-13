-- The song a published candidate belongs to: the exact name, else the only song or approved alias that is the
-- same after NFKC and trimming (normalizeName in utils/archive/ingestion.mjs), else a new song as written.
create function public.archive_resolve_song(song_name text,song_artist text) returns uuid
language plpgsql security definer set search_path='' as $$
declare sid uuid; matches uuid[]; blank constant text := E' \t\n\r\f\v';
begin
 select id into sid from public.archive_songs where name=song_name and artist=song_artist;
 if sid is not null then return sid; end if;
 select array_agg(distinct m.id) into matches from (
  select s.id,s.name,s.artist from public.archive_songs s union all select a.song_id,a.name,a.artist from public.archive_aliases a
 ) m where btrim(normalize(m.name,NFKC),blank)=btrim(normalize(song_name,NFKC),blank) and btrim(normalize(m.artist,NFKC),blank)=btrim(normalize(song_artist,NFKC),blank);
 if cardinality(matches)=1 then return matches[1]; end if;
 insert into public.archive_songs(name,artist) values(song_name,song_artist) returning id into sid;
 return sid;
end $$;
revoke all on function public.archive_resolve_song(text,text) from public,anon,authenticated,service_role;

-- Publishes up to 50 review candidates in one transaction with one snapshot. A candidate that changed, lost its
-- slot or cannot be published is skipped with its reason; any other failure rolls the whole batch back.
-- Called only by archive_command, which checks membership, takes the write lock and stores the receipt.
create function public.archive_publish_batch(input jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare item jsonb; published jsonb := '[]'; skipped jsonb := '[]';
begin
 if jsonb_typeof(input->'items') is distinct from 'array' or jsonb_array_length(input->'items') not between 1 and 50
  or (select count(distinct value->>'id') from jsonb_array_elements(input->'items'))<>jsonb_array_length(input->'items') then
  raise exception 'Invalid batch' using errcode='22023';
 end if;
 perform set_config('archive.defer_snapshot','on',true);
 for item in select value from jsonb_array_elements(input->'items') with ordinality order by ordinality loop
  begin
   if not exists(select 1 from public.archive_candidates where id=(item->>'id')::uuid and status='review') then
    raise exception 'Version conflict' using errcode='PT409';
   end if;
   perform public.archive_command_impl('candidate_publish',jsonb_build_object('id',item->'id','version',item->'version'));
   published := published||jsonb_build_array(item->'id');
  exception when sqlstate 'PT409' or raise_exception or check_violation then
   skipped := skipped||jsonb_build_array(jsonb_build_object('id',item->'id','reason',sqlerrm));
  end;
 end loop;
 perform set_config('archive.defer_snapshot','',true);
 if jsonb_array_length(published)>0 then perform public.archive_refresh_snapshot(); end if;
 return jsonb_build_object('published',published,'skipped',skipped);
end $$;
revoke all on function public.archive_publish_batch(jsonb) from public,anon,authenticated,service_role;

do $$ declare definition text; before text; begin
 definition := pg_get_functiondef('public.archive_command_impl(text,jsonb)'::regprocedure);
 before := definition;
 -- One anchor per line: the stored function may have either line ending.
 definition := replace(definition,
 'insert into public.archive_songs(name,artist) values(c.name,c.artist) on conflict(name,artist) do nothing;',
 'sid := public.archive_resolve_song(c.name,c.artist);');
 if definition = before then raise exception 'Candidate song anchor missing'; end if;
 before := definition;
 definition := replace(definition,'select id into sid from public.archive_songs where name=c.name and artist=c.artist;','');
 if definition = before then raise exception 'Candidate song lookup anchor missing'; end if;
 before := definition;
 definition := replace(definition,
 '''stream_save'',''talent_activate'') then perform public.archive_refresh_snapshot();',
 '''stream_save'',''talent_activate'') and coalesce(current_setting(''archive.defer_snapshot'',true),'''')<>''on'' then perform public.archive_refresh_snapshot();');
 if definition = before then raise exception 'Snapshot anchor missing'; end if;
 execute definition;

 definition := pg_get_functiondef('public.archive_command(text,jsonb)'::regprocedure);
 before := definition;
 definition := replace(definition,
 'output := public.archive_command_impl(command,clean);',
 'output := case when command=''candidate_publish_batch'' then public.archive_publish_batch(clean) else public.archive_command_impl(command,clean) end;');
 if definition = before then raise exception 'Batch command anchor missing'; end if;
 execute definition;
end $$;

notify pgrst,'reload schema';
