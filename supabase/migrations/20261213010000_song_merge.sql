-- song_save may give a song the name and artist of another one only with merge set to its id: that other song takes over
-- its performances, candidates and aliases. Returns the id to save: the remaining song after a merge, else source.
create function public.archive_merge_song(source uuid,song_name text,song_artist text,merge uuid) returns uuid
language plpgsql security definer set search_path='' as $$
declare target uuid; old public.archive_songs; p public.archive_performances; moved public.archive_performances;
begin
 select * into old from public.archive_songs where id=source;
 -- A merged song is gone; a stale save must not bring it back.
 if source is not null and old.id is null then raise exception 'Record missing'; end if;
 select id into target from public.archive_songs where name=song_name and artist=song_artist and id is distinct from source for update;
 if target is null and merge is null then return source; end if;
 -- merge names the song the person confirmed; another one may have taken or lost the name since.
 if source is null or merge is distinct from target then raise exception 'Song already exists'; end if;
 for p in select * from public.archive_performances where song_id=source for update loop
  update public.archive_performances set song_id=target,version=version+1 where id=p.id returning * into moved;
  insert into public.archive_revisions(entity,entity_id,action,actor,before_data,after_data) values('performances',p.id::text,'song_merge',auth.uid(),to_jsonb(p),to_jsonb(moved));
 end loop;
 update public.archive_candidates set song_id=target where song_id=source;
 update public.archive_aliases set song_id=target where song_id=source;
 -- An approved alias with the old name becomes its redirect.
 insert into public.archive_aliases(song_id,name,artist,route_alias) values(target,old.name,old.artist,true)
 on conflict(name,artist) do update set song_id=excluded.song_id,route_alias=true;
 delete from public.archive_songs where id=source;
 return target;
end $$;
revoke all on function public.archive_merge_song(uuid,text,text,uuid) from public,anon,authenticated,service_role;

do $$ declare definition text; before text; begin
 definition := pg_get_functiondef('public.archive_command_impl(text,jsonb)'::regprocedure);
 before := definition;
 -- One anchor per line: the stored function may have either line ending.
 definition := replace(definition,
 'insert into public.archive_songs(id,name,artist) values(coalesce(sid,gen_random_uuid()),',
 'sid := public.archive_merge_song(sid,trim(input->>''name''),trim(input->>''artist''),(input->>''merge'')::uuid);
  insert into public.archive_songs(id,name,artist) values(coalesce(sid,gen_random_uuid()),');
 if definition = before then raise exception 'Song save anchor missing'; end if;
 before := definition;
 -- The history of a merged song stays under its own id.
 definition := replace(definition,
 'entity := ''songs''; entity_id := result->>''id'';',
 'entity := ''songs''; entity_id := coalesce(s.id::text,result->>''id'');');
 if definition = before then raise exception 'Song history anchor missing'; end if;
 execute definition;
end $$;

notify pgrst,'reload schema';
