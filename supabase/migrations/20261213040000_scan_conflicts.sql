-- A rescan raises a conflict for what a viewer wrote only when no song published in the stream has that name and artist
-- (or an approved alias) within three seconds. The published candidate also counts, for songs corrected since.
-- Each different name, artist and time is raised once.
do $$ declare definition text; before text; begin
 definition := pg_get_functiondef('public.archive_apply_scan(text,jsonb)'::regprocedure);
 before := definition;
 -- From the conflict condition to its end if. The stored function may have either line ending.
 definition := regexp_replace(definition,'if c\.status=''published'' and .*?end if;',$new$if c.status='published' then
    insert into public.archive_candidates(video_id,source_key,position,name,artist,timestamp_seconds,reasons)
     select vid,'youtube-conflict:'||vid||':'||(item->>'position')||':'||md5(jsonb_build_array(seen->'name',seen->'artist',seen->'timestamp_seconds')::text),
      (item->>'position')::integer,seen->>'name',seen->>'artist',(seen->>'timestamp_seconds')::integer,(item->'reasons')||'["已發布資料出現新衝突，需人工處理"]'
     from jsonb_array_elements(case when jsonb_array_length(coalesce(item->'votes','[]'))>0 then item->'votes' else jsonb_build_array(item) end) seen
     where not exists(select 1 from (
       select c.name,c.artist,c.timestamp_seconds
       union all select s.name,s.artist,l.timestamp_seconds from public.archive_performances l join public.archive_songs s on s.id=l.song_id where l.video_id=vid
       union all select a.name,a.artist,l.timestamp_seconds from public.archive_performances l join public.archive_aliases a on a.song_id=l.song_id where l.video_id=vid
      ) known(name,artist,seconds)
      where btrim(normalize(known.name,NFKC))=btrim(normalize(seen->>'name',NFKC)) and btrim(normalize(known.artist,NFKC))=btrim(normalize(seen->>'artist',NFKC))
       and abs(known.seconds-(seen->>'timestamp_seconds')::integer)<=3)
     on conflict(source_key) do nothing;
   end if;$new$);
 if definition = before then raise exception 'Scan conflict anchor missing'; end if;
 execute definition;
end $$;

notify pgrst,'reload schema';
