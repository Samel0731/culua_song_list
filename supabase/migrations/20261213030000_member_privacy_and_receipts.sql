alter policy member_read on public.archive_members using (public.archive_role()='owner');
alter policy member_read on public.archive_revisions
 using (public.archive_role()='owner' or (entity<>'members' and public.archive_role() is not null));

update public.archive_requests
 set payload=jsonb_build_object('digest',encode(sha256(convert_to((payload->'backup')::text,'UTF8')),'hex'),'revision',payload->'revision')
 where command='backup_restore' and payload ? 'backup';

create or replace function public.archive_restore_backup_request(backup jsonb,expected_revision bigint,request_id uuid) returns jsonb
language plpgsql security definer set search_path='' set statement_timeout='50s' set lock_timeout='5s' as $$
declare receipt public.archive_requests; output jsonb; identity_payload jsonb;
begin
 perform public.archive_require_member(true);
 if request_id is null then raise exception 'Request ID required'; end if;
 perform pg_advisory_xact_lock(18731011);
 identity_payload:=jsonb_build_object('digest',encode(sha256(convert_to(backup::text,'UTF8')),'hex'),'revision',expected_revision);
 select * into receipt from public.archive_requests where archive_requests.request_id=archive_restore_backup_request.request_id;
 if found then
  if receipt.actor is distinct from auth.uid() or receipt.command<>'backup_restore'
   or receipt.payload<>identity_payload then raise exception 'Request identity mismatch'; end if;
  return receipt.result;
 end if;
 output:=public.archive_restore_backup(backup,expected_revision);
 insert into public.archive_requests values(request_id,auth.uid(),'backup_restore',identity_payload,output,now());
 return output;
end $$;
revoke all on function public.archive_restore_backup_request(jsonb,bigint,uuid) from public,anon,service_role;
grant execute on function public.archive_restore_backup_request(jsonb,bigint,uuid) to authenticated;
notify pgrst,'reload schema';
