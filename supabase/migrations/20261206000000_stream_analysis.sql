-- Local stream analysis: one 'media' evidence row per stream holds the analyzer result, and
-- review candidates gain an end time. Machine evidence never publishes by itself.
alter table public.archive_evidence drop constraint archive_evidence_kind_check;
alter table public.archive_evidence add constraint archive_evidence_kind_check check(kind in ('youtube','image','sheet','media'));
alter table public.archive_evidence add column segments jsonb;
create unique index archive_evidence_media_video on public.archive_evidence(video_id) where kind='media';

-- Backstop for writers other than candidate_save, which validates first with a readable error.
alter table public.archive_candidates add column end_seconds integer
 check(end_seconds is null or (timestamp_seconds is not null and end_seconds > timestamp_seconds));

-- candidate_save changes end_seconds only when the input carries the key; a missing key keeps it.
do $$ declare definition text; begin
 definition := pg_get_functiondef('public.archive_command_impl(text,jsonb)'::regprocedure);
 definition := replace(definition,
 '  insert into public.archive_candidates(id,video_id,source_key,position,name,artist,timestamp_seconds,human_edited)',
 '  declare end_value integer := case when input ? ''end_seconds'' then (input->>''end_seconds'')::integer else c.end_seconds end; begin
   if end_value is not null and ((input->>''timestamp_seconds'')::integer is null or end_value<=(input->>''timestamp_seconds'')::integer
    or exists(select 1 from public.archive_streams where video_id=input->>''video_id'' and duration is not null and end_value>duration)) then
    raise exception ''End time must be after the start and inside the video'';
   end if;
  end;
  insert into public.archive_candidates(id,video_id,source_key,position,name,artist,timestamp_seconds,end_seconds,human_edited)');
 definition := replace(definition,
 'trim(input->>''name''),trim(coalesce(input->>''artist'','''')),(input->>''timestamp_seconds'')::integer,true)',
 'trim(input->>''name''),trim(coalesce(input->>''artist'','''')),(input->>''timestamp_seconds'')::integer,(input->>''end_seconds'')::integer,true)');
 definition := replace(definition,
 'on conflict(id) do update set name=excluded.name,artist=excluded.artist,timestamp_seconds=excluded.timestamp_seconds,',
 'on conflict(id) do update set name=excluded.name,artist=excluded.artist,timestamp_seconds=excluded.timestamp_seconds,
    end_seconds=case when input ? ''end_seconds'' then excluded.end_seconds else archive_candidates.end_seconds end,');
 if definition not like '%End time must be after the start and inside the video%'
  or definition not like '%timestamp_seconds,end_seconds,human_edited)%'
  or definition not like '%(input->>''timestamp_seconds'')::integer,(input->>''end_seconds'')::integer,true)%'
  or definition not like '%else archive_candidates.end_seconds end,%' then
  raise exception 'Candidate end time anchors missing';
 end if;
 execute definition;
end $$;

-- The only copy of "these comments will not change any more".
create function public.archive_comment_scan_finished(v public.archive_streams) returns boolean
language sql stable security invoker set search_path = '' as $$
 select (v.scan_complete or v.scan_count >= 1000 or v.scan_status = 'comments_disabled')
  and v.retry_requested = false
  and v.stream_date < to_char((now() at time zone 'Asia/Taipei') - interval '14 days','YYYY-MM-DD')
$$;
revoke all on function public.archive_comment_scan_finished(public.archive_streams) from public,anon,authenticated;
grant execute on function public.archive_comment_scan_finished(public.archive_streams) to service_role;

-- Stores one analysis result and, for a backfilled stream with no other setlist, replaces its
-- untouched machine candidates as a set. Never writes performances or reads auto_publish.
create function public.archive_apply_analysis(vid text, analysis jsonb) returns jsonb
language plpgsql security definer set search_path = '' set statement_timeout = '30s' set lock_timeout = '5s' as $$
declare v public.archive_streams; item jsonb; items jsonb := '[]'; eid uuid; n integer := 0; reasons jsonb;
begin
 if auth.role() is distinct from 'service_role' then raise exception 'Forbidden' using errcode='42501'; end if;
 perform pg_advisory_xact_lock(18731011);
 select * into v from public.archive_streams where video_id=vid for update;
 if v.video_id is null or v.duration is null then raise exception 'Valid stream duration required'; end if;
 if jsonb_typeof(analysis->'result') is distinct from 'object' or analysis->'result'->>'video_id' is distinct from vid
  or jsonb_typeof(analysis->'result'->'segments') is distinct from 'array' or jsonb_array_length(analysis->'result'->'segments')>200
  or jsonb_typeof(analysis->'candidates') is distinct from 'array' or jsonb_array_length(analysis->'candidates')>200 then
  raise exception 'Invalid analysis input';
 end if;
 for item in select value from jsonb_array_elements(analysis->'candidates') loop
  if jsonb_typeof(item) is distinct from 'object'
   or (select array_agg(k order by k) from jsonb_object_keys(item) k) is distinct from array['artist','end_seconds','name','reasons','song_id','timestamp_seconds']
   or jsonb_typeof(item->'name') is distinct from 'string' or length(item->>'name') not between 1 and 200
   or jsonb_typeof(item->'artist') is distinct from 'string' or length(item->>'artist')>200
   or not (jsonb_typeof(item->'song_id')='null' or (jsonb_typeof(item->'song_id')='string' and item->>'song_id' ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'))
   or jsonb_typeof(item->'timestamp_seconds') is distinct from 'number' or item->>'timestamp_seconds' !~ '^[0-9]{1,9}$'
   or jsonb_typeof(item->'end_seconds') is distinct from 'number' or item->>'end_seconds' !~ '^[0-9]{1,9}$'
   or jsonb_typeof(item->'reasons') is distinct from 'array' or jsonb_array_length(item->'reasons')>10
   or exists(select 1 from jsonb_array_elements(item->'reasons') r where jsonb_typeof(r) is distinct from 'string' or length(r#>>'{}')>300)
   or (item->>'song_id' is not null and not exists(select 1 from public.archive_songs where id=(item->>'song_id')::uuid)) then
   raise exception 'Invalid analysis input';
  end if;
  -- The analyzer measures fractions of a second; duration is whole seconds.
  item := item||jsonb_build_object('end_seconds',least((item->>'end_seconds')::integer,v.duration));
  if (item->>'timestamp_seconds')::integer>=v.duration or (item->>'end_seconds')::integer<=(item->>'timestamp_seconds')::integer then
   raise exception 'Invalid analysis input';
  end if;
  items := items||jsonb_build_array(item);
 end loop;
 if v.listed is not false then raise exception 'Only backfilled streams' using errcode='PT409'; end if;
 if not public.archive_comment_scan_finished(v) then raise exception 'Comment scan not finished' using errcode='PT409'; end if;

 -- Checked first: the media row is the evidence behind reviewed machine rows, so it must not change under them.
 if exists(select 1 from public.archive_candidates where video_id=vid and source_key like 'analysis:%' and (human_edited or status in ('published','rejected'))) then
  raise exception 'Machine candidates already reviewed' using errcode='PT409';
 end if;
 -- A comment, editor or image setlist exists: keep only the evidence, drop untouched machine rows.
 if exists(select 1 from public.archive_candidates where video_id=vid and source_key not like 'analysis:%') then
  insert into public.archive_evidence(video_id,kind,status,source_url,segments)
   values(vid,'media','ready','https://www.youtube.com/watch?v='||vid,analysis->'result')
   on conflict(video_id) where kind='media' do update set segments=excluded.segments returning id into eid;
  delete from public.archive_candidates where video_id=vid and source_key like 'analysis:%' and status='review' and not human_edited;
  return jsonb_build_object('evidence_id',eid,'candidates',0,'reason','setlist');
 end if;
 insert into public.archive_evidence(video_id,kind,status,source_url,segments)
  values(vid,'media','ready','https://www.youtube.com/watch?v='||vid,analysis->'result')
  on conflict(video_id) where kind='media' do update set segments=excluded.segments returning id into eid;
 delete from public.archive_candidates where video_id=vid and source_key like 'analysis:%';
 for item in select value from jsonb_array_elements(items) order by (value->>'timestamp_seconds')::integer loop
  n := n+1;
  reasons := item->'reasons';
  if exists(select 1 from public.archive_performances where video_id=vid and position=n) then reasons := reasons||'["位置與已發布演唱重複"]'; end if;
  insert into public.archive_candidates(video_id,source_id,source_key,position,name,artist,timestamp_seconds,end_seconds,song_id,reasons)
   values(vid,eid,'analysis:'||vid||':'||n,n,item->>'name',item->>'artist',(item->>'timestamp_seconds')::integer,
   (item->>'end_seconds')::integer,(item->>'song_id')::uuid,reasons);
 end loop;
 return jsonb_build_object('evidence_id',eid,'candidates',n);
end $$;
revoke all on function public.archive_apply_analysis(text,jsonb) from public,anon,authenticated;
grant execute on function public.archive_apply_analysis(text,jsonb) to service_role;

notify pgrst,'reload schema';
