-- Talents whose channels the worker collects. A talent with no activation_at is not collected.
-- coverage_since is the first date of a collection without backfill; null for CULUA, whose
-- earlier streams were imported from the fan-maintained sheet.
create table public.archive_talents (
 id text primary key check(id ~ '^[a-z0-9-]{1,32}$'), name text not null,
 channel_id text not null unique check(channel_id ~ '^UC[A-Za-z0-9_-]{22}$'),
 activation_at timestamptz, coverage_since text check(coverage_since ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$'), discovery_cursor text, discovery_complete boolean not null default false,
 version integer not null default 1
);
insert into public.archive_talents(id,name,channel_id,activation_at,discovery_cursor,discovery_complete)
 select 'culua','CULUA','UCn1Zf28m6WbhMDjMjdIjOIA',activation_at,discovery_cursor,discovery_complete from public.archive_settings;
insert into public.archive_talents(id,name,channel_id) values
 ('neun','NEUN','UCFWD2vvDJqjimIzhjEvogNQ'),('meda','MEDA','UC0HX1e5jJnhN5Xn0epV2wzA');
alter table public.archive_talents enable row level security;
create policy member_read on public.archive_talents for select to authenticated using (public.archive_role() is not null);
revoke all on public.archive_talents from anon, authenticated;
grant select on public.archive_talents to authenticated;
grant all on public.archive_talents to service_role;

alter table public.archive_streams add column talent_id text not null default 'culua' references public.archive_talents(id);
create index archive_streams_talent on public.archive_streams(talent_id,stream_date);
-- Older backups and imports carry no talent: jsonb_populate_recordset yields null, not the default.
create function public.archive_stream_talent() returns trigger language plpgsql set search_path = '' as $$
begin
 if new.talent_id is null then
  new.talent_id := coalesce((select id from public.archive_talents where channel_id=new.channel_id),'culua');
 end if;
 return new;
end $$;
create trigger archive_stream_talent before insert or update on public.archive_streams
 for each row execute function public.archive_stream_talent();

-- Extend the checked command implementation without replaying its schema migration.
do $$ declare definition text; before text; begin
 definition := pg_get_functiondef('public.archive_command_impl(text,jsonb)'::regprocedure);
 before := definition;
 definition := replace(definition,
 'command in (''member_invite'',''member_revoke'',''enable_auto_publish'')',
 'command in (''member_invite'',''member_revoke'',''enable_auto_publish'',''talent_activate'')');
 definition := replace(definition,
 '  if coalesce(trim(input->>''title''),'''')='''' or coalesce(input->>''stream_date'','''')='''' then raise exception ''Title and date required''; end if;',
 '  if coalesce(trim(input->>''title''),'''')='''' or coalesce(input->>''stream_date'','''')='''' then raise exception ''Title and date required''; end if;
  if input ? ''talent_id'' and not exists(select 1 from public.archive_talents where id=input->>''talent_id'') then raise exception ''Unknown talent''; end if;');
 definition := replace(definition,
 'insert into public.archive_streams(video_id,title,stream_date,duration) values(vid,trim(input->>''title''),input->>''stream_date'',(input->>''duration'')::integer)
   on conflict(video_id) do update set title=excluded.title,stream_date=excluded.stream_date,duration=excluded.duration,version=archive_streams.version+1',
 'insert into public.archive_streams(video_id,title,stream_date,duration,talent_id) values(vid,trim(input->>''title''),input->>''stream_date'',(input->>''duration'')::integer,coalesce(input->>''talent_id'',previous->>''talent_id'',''culua''))
   on conflict(video_id) do update set title=excluded.title,stream_date=excluded.stream_date,duration=excluded.duration,talent_id=excluded.talent_id,version=archive_streams.version+1');
 definition := replace(definition,
 ' when ''stream_retry'' then',
 ' when ''talent_activate'' then
  select to_jsonb(t) into previous from public.archive_talents t where id=input->>''id'' for update;
  if previous is null then raise exception ''Unknown talent''; end if;
  if previous->>''activation_at'' is not null or expected is distinct from (previous->>''version'')::integer then
   raise exception ''Version conflict'' using errcode=''PT409'',detail=previous::text;
  end if;
  update public.archive_talents set activation_at=now(),coverage_since=to_char(now() at time zone ''Asia/Taipei'',''YYYY-MM-DD''),
   discovery_cursor=null,discovery_complete=false,version=version+1
   where id=input->>''id'' returning to_jsonb(archive_talents.*) into result;
  entity := ''talents''; entity_id := input->>''id'';
 when ''stream_retry'' then');
 definition := replace(definition,
 'if command in (''candidate_publish'',''performance_save'',''song_save'',''stream_save'') then',
 'if command in (''candidate_publish'',''performance_save'',''song_save'',''stream_save'',''talent_activate'') then');
 if definition not like '%''enable_auto_publish'',''talent_activate''%' or definition not like '%Unknown talent''; end if;%'
  or definition not like '%coalesce(input->>''talent_id'',previous->>''talent_id'',''culua'')%'
  or definition not like '%when ''talent_activate'' then%' or definition not like '%''stream_save'',''talent_activate'') then%' then
  raise exception 'Talent command anchors missing';
 end if;
 execute definition;

 definition := pg_get_functiondef('public.archive_command(text,jsonb)'::regprocedure);
 before := definition;
 definition := replace(definition,
 'command in (''member_invite'',''member_revoke'',''enable_auto_publish'')',
 'command in (''member_invite'',''member_revoke'',''enable_auto_publish'',''talent_activate'')');
 if definition = before then raise exception 'Owner command anchor missing'; end if;
 execute definition;

 definition := pg_get_functiondef('public.archive_export_backup()'::regprocedure);
 before := definition;
 definition := replace(definition,
 'array[''songs'',''aliases'',''streams'',''evidence'',''candidates'',''performances'',''unavailable'',''revisions'']',
 'array[''songs'',''aliases'',''streams'',''evidence'',''candidates'',''performances'',''unavailable'',''revisions'',''talents'']');
 if definition = before then raise exception 'Backup table list anchor missing'; end if;
 execute definition;

 -- Talents are configuration, like memberships: restore keeps them and restarts discovery.
 definition := pg_get_functiondef('public.archive_restore_backup(jsonb,bigint)'::regprocedure);
 before := definition;
 definition := replace(definition,
 'discovery_cursor=null where id is not null;',
 'discovery_cursor=null where id is not null;
 update public.archive_talents set discovery_cursor=null,discovery_complete=false where id is not null;');
 if definition = before then raise exception 'Restore discovery anchor missing'; end if;
 execute definition;
end $$;

alter policy own_request_receipts on public.archive_requests
 using(actor=(select auth.uid()) and public.archive_role() is not null
 and (command not in ('member_invite','member_revoke','enable_auto_publish','sheet_import','backup_restore','talent_activate') or public.archive_role()='owner'));

-- Each version names the talent who sang it; talents lists collected talents and, without backfill, the first collected date.
create or replace function public.archive_refresh_snapshot() returns void language plpgsql security definer set search_path = '' as $$
declare songs jsonb; aliases jsonb; talents jsonb;
begin
 select coalesce(jsonb_agg(data order by data->>'songName'), '[]') into songs from (
  select jsonb_build_object('songName',s.name,'artist',string_agg(distinct s.artist,' / ' order by s.artist),'versions',
   jsonb_agg(jsonb_build_object('date',v.stream_date,'streamUrl','https://www.youtube.com/watch?v='||v.video_id,
   'streamTitle',v.title,'timestamp',floor(p.timestamp_seconds/3600)::text||':'||lpad((p.timestamp_seconds/60%60)::text,2,'0')||':'||lpad((p.timestamp_seconds%60)::text,2,'0'),
   'timestampSeconds',p.timestamp_seconds,'songLink',p.song_link,'artist',s.artist,'talent',t.name,'streamIncomplete',
   not v.scan_complete or exists(select 1 from public.archive_candidates c where c.video_id=v.video_id and c.status='review')) order by v.stream_date desc,p.position)) data
  from public.archive_songs s join public.archive_performances p on p.song_id=s.id and p.published
  join public.archive_streams v on v.video_id=p.video_id join public.archive_talents t on t.id=v.talent_id group by s.name
 ) grouped;
 select coalesce(jsonb_agg(jsonb_build_object('from',a.name,'to',s.name)), '[]') into aliases
 from public.archive_aliases a join public.archive_songs s on s.id=a.song_id where a.route_alias and a.name<>s.name;
 select coalesce(jsonb_agg(jsonb_build_object('name',name,'since',coverage_since) order by activation_at,name), '[]') into talents
 from public.archive_talents where activation_at is not null;
 insert into public.archive_snapshots(payload) values(jsonb_build_object('songs',songs,'aliases',aliases,'talents',talents));
 delete from public.archive_snapshots where id not in (select id from public.archive_snapshots order by id desc limit 2);
end $$;
revoke all on function public.archive_refresh_snapshot() from public,anon,authenticated;
grant execute on function public.archive_refresh_snapshot() to service_role;
select public.archive_refresh_snapshot();
