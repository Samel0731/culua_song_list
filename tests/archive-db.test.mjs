import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFile, readdir } from 'node:fs/promises';
import { PGlite } from '@electric-sql/pglite';
import { DESCRIPTION_ONLY_REASON, writtenSetlistCandidates } from '../modules/analytics/analysis.mjs';
import { collectBackup } from '../utils/archive/backup.mjs';

let db;
const owner='11111111-1111-4111-8111-111111111111',editor='22222222-2222-4222-8222-222222222222',stranger='33333333-3333-4333-8333-333333333333';
const video='GzB_HSosjw8';
async function login(id,role='authenticated') {
  await db.exec('reset role');
  await db.query("select set_config('request.jwt.claim.sub',$1,false),set_config('request.jwt.claim.role',$2,false)",[id,role]);
  await db.exec(`set role ${role}`);
}
async function command(command,input){return (await db.query('select public.archive_command($1,$2::jsonb) data',[command,JSON.stringify(input)])).rows[0].data;}
before(async()=>{
  db=new PGlite();
  await db.exec(`create role anon;create role authenticated;create role service_role bypassrls;
    create schema auth;create schema storage;
    create table auth.users(id uuid primary key,email_confirmed_at timestamptz);
    create table auth.identities(user_id uuid,provider text,identity_data jsonb);
    create function auth.uid() returns uuid language sql as $$ select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;
    create function auth.role() returns text language sql as $$ select current_setting('request.jwt.claim.role',true) $$;
    grant usage on schema auth,storage to anon,authenticated,service_role;
    create table storage.buckets(id text primary key,name text,public boolean,file_size_limit bigint,allowed_mime_types text[]);
    create table storage.objects(id uuid,bucket_id text,name text);alter table storage.objects enable row level security;
    insert into auth.users values('${owner}',now()),('${editor}',now()),('${stranger}',now());
    insert into auth.identities values('${editor}','google','{"email":"editor@example.com","email_verified":true}');`);
  for(const name of (await readdir(new URL('../supabase/migrations/',import.meta.url))).filter(name=>name.endsWith('.sql')).sort()){
    try{await db.exec(await readFile(new URL(`../supabase/migrations/${name}`,import.meta.url),'utf8'));}
    catch(error){error.message=`${name}: ${error.message}`;throw error;}
    if(name==='20261010060221_archive_restore_receipt.sql')await db.query(`insert into public.archive_requests(request_id,actor,command,payload,result)
      values($1,$2,'backup_restore','{"backup":{"format":1},"revision":7}','{"songs":3}')`,[stranger,owner]);
  }
  await db.exec(`insert into public.archive_members(email,role) values('owner@example.com','owner');`);
});
after(async()=>{await db?.close();});

test('pre-seeded owner claims verified Google identity once, retaining role and an audit record',async()=>{
  await login(owner);
  assert.equal((await db.query('select public.archive_claim_invitation() role')).rows[0].role,null);
  await db.exec('reset role');
  await db.exec(`insert into auth.identities values('${owner}','google','{"email":"OWNER@example.com","email_verified":false}');`);
  await login(owner);
  assert.equal((await db.query('select public.archive_claim_invitation() role')).rows[0].role,null);
  await db.exec('reset role');
  await db.exec(`update auth.identities set identity_data=jsonb_set(identity_data,'{email_verified}','true') where user_id='${owner}';
    update auth.users set email_confirmed_at=null where id='${owner}';`);
  await login(owner);
  assert.equal((await db.query('select public.archive_claim_invitation() role')).rows[0].role,null);
  await db.exec('reset role');
  await db.exec(`update auth.users set email_confirmed_at=now() where id='${owner}';
    update public.archive_members set active=false where role='owner';`);
  await login(owner);
  assert.equal((await db.query('select public.archive_claim_invitation() role')).rows[0].role,null);
  await db.exec('reset role');
  assert.equal((await db.query("select user_id from public.archive_members where role='owner'")).rows[0].user_id,null);
  await db.exec("update public.archive_members set active=true where role='owner'");
  await login(owner);
  assert.equal((await db.query('select public.archive_claim_invitation() role')).rows[0].role,'owner');
  assert.equal((await db.query('select public.archive_claim_invitation() role')).rows[0].role,'owner');
  const member=(await db.query("select * from public.archive_members where role='owner'")).rows[0];
  assert.equal(member.user_id,owner);
  const revisions=(await db.query("select * from public.archive_revisions where entity_id=$1 and action='invitation_claim'",[member.id])).rows;
  assert.equal(revisions.length,1);assert.equal(revisions[0].actor,owner);
  assert.equal(revisions[0].after_data.role,'owner');
});

test('different email, revoked invitation and already-bound owner cannot be claimed by another account',async()=>{
  await db.exec('reset role');
  await db.exec(`insert into auth.identities values('${stranger}','google','{"email":"stranger@example.com","email_verified":true}');`);
  await login(stranger);
  assert.equal((await db.query('select public.archive_claim_invitation() role')).rows[0].role,null);
  await db.exec('reset role');
  await db.exec("insert into public.archive_members(email,role,active) values('stranger@example.com','editor',false)");
  await login(stranger);
  assert.equal((await db.query('select public.archive_claim_invitation() role')).rows[0].role,null);
  await db.exec('reset role');
  await db.exec(`update auth.identities set identity_data=jsonb_set(identity_data,'{email}','"owner@example.com"') where user_id='${stranger}';`);
  await login(stranger);
  assert.equal((await db.query('select public.archive_claim_invitation() role')).rows[0].role,null);
  await db.exec('reset role');
  assert.equal((await db.query("select user_id from public.archive_members where role='owner'")).rows[0].user_id,owner);
  assert.equal((await db.query("select user_id from public.archive_members where email='stranger@example.com'")).rows[0].user_id,null);
  await db.exec(`delete from public.archive_members where email='stranger@example.com';delete from auth.identities where user_id='${stranger}';`);
});

test('invitation binds verified Google email, editor cannot invite; revocation immediately blocks writes',async()=>{
  await login(owner);await command('member_invite',{email:'Editor@example.com'});
  await login(editor);assert.equal((await db.query('select public.archive_claim_invitation() role')).rows[0].role,'editor');
  await assert.rejects(command('member_invite',{email:'other@example.com'}),/Forbidden/);
  await command('stream_save',{video_id:video,title:'歌枠',stream_date:'2026-09-08',duration:4414});
  await login(owner);const member=(await db.query("select id from public.archive_members where email='editor@example.com'")).rows[0];
  await command('member_revoke',{id:member.id});
  await login(editor);await assert.rejects(command('stream_retry',{video_id:video}),/Forbidden/);
  assert.equal((await db.query('select * from public.archive_streams')).rows.length,0);
  await login(owner);await command('member_invite',{email:'editor@example.com'});
});
test('only owners can read members and member history while editors retain other history',async()=>{
  const members=async()=>(await db.query('select email from public.archive_members order by email')).rows;
  const history=async()=>(await db.query('select id,entity from public.archive_revisions order by id')).rows;
  await login(owner);
  assert.deepEqual(await members(),[{email:'editor@example.com'},{email:'owner@example.com'}]);
  const all=await history(),other=all.filter(row=>row.entity!=='members');
  assert.ok(other.length>0&&other.length<all.length);
  await login(editor);
  assert.deepEqual(await members(),[]);
  assert.deepEqual(await history(),other);
});
test('uninvited accounts and anonymous users cannot mutate or read unpublished data',async()=>{
  await login(stranger);await assert.rejects(command('song_save',{name:'x',artist:'y'}),/Forbidden/);
  assert.equal((await db.query('select * from public.archive_candidates')).rows.length,0);
  await login('', 'anon');await assert.rejects(db.query('select * from public.archive_candidates'),/permission denied/);
  await assert.rejects(command('candidate_publish',{id:owner,version:1}),/permission denied/);
});
test('candidate publish is version checked, atomic, repeated songs get independent slots, edits preserve links',async()=>{
  await login(editor);
  const candidate=await command('candidate_save',{video_id:video,position:1,name:'深海少女',artist:'ゆうゆ',timestamp_seconds:754});
  const edited=await command('candidate_save',{...candidate,name:'深海少女',timestamp_seconds:753});
  await assert.rejects(command('candidate_publish',{id:candidate.id,version:candidate.version}),/Version conflict/);
  assert.equal((await db.query('select * from public.archive_performances')).rows.length,0);
  await command('candidate_publish',{id:edited.id,version:edited.version});
  const song=(await db.query('select * from public.archive_songs')).rows[0];
  const second=await command('candidate_save',{video_id:video,position:2,name: song.name,artist:song.artist,timestamp_seconds:900});
  await command('candidate_publish',{id:second.id,version:second.version});
  const snapshot=(await db.query('select public.archive_public_snapshot() data')).rows[0].data;
  assert.equal(snapshot.songs[0].versions.length,2);assert.equal(snapshot.songs[0].versions[0].timestampSeconds,753);
  await command('song_save',{...song,name:'深海少女（修正）'});
  const next=(await db.query('select public.archive_public_snapshot() data')).rows[0].data;
  assert.deepEqual(next.aliases,[{from:'深海少女',to:'深海少女（修正）'}]);
  await assert.rejects(command('song_save',{...song,name:'過期修正'}),/Version conflict/);
});
test('OCR missing time stays pending; image sources require matching existing video',async()=>{
  await login(editor);
  await assert.rejects(command('source_add',{video_id:'Yg2Iw8x-r5U',source_url:'https://x.com/culua0211/status/2091907669770834344'}),/foreign key/);
  const source=await command('source_add',{video_id:video,source_url:'https://x.com/culua0211/status/2096983824911790103'});
  assert.equal(source.status,'needs_image');
  await command('source_ocr',{id:source.id,songs:[{position:1,name:'夢追い人',artist:''}]});
  const candidate=(await db.query('select * from public.archive_candidates where source_id=$1',[source.id])).rows[0];
  assert.equal(candidate.timestamp_seconds,null);
  await assert.rejects(command('candidate_publish',{id:candidate.id,version:candidate.version}),/Artist and timestamp/);
});
test('worker honors dry run, human changes, idempotency and global lease',async()=>{
  await login(owner);await assert.rejects(command('enable_auto_publish',{enabled:true}),/Seven-day/);
  const song=(await db.query('select * from public.archive_songs limit 1')).rows[0];
  await login('', 'service_role');
  const votes=['comment-a','comment-b'].map(comment_id=>({comment_id,name:song.name,artist:song.artist,timestamp_seconds:1000}));
  const input=[{position:3,name:song.name,artist:song.artist,song_id:song.id,timestamp_seconds:1000,reasons:[],auto_publish:true,evidence:['comment-a','comment-b'],votes}];
  assert.equal((await db.query('select public.archive_apply_scan($1,$2::jsonb) n',[video,JSON.stringify(input)])).rows[0].n,0);
  await db.exec('reset role');await db.exec("update public.archive_settings set dry_run_started_at=now()-interval '8 days',auto_publish=true;update public.archive_streams set scan_complete=true;");
  await db.query("insert into public.archive_evidence(video_id,kind,comment_id,author_id,expires_at) values($1,'youtube','comment-a','author-a',now()+interval '30 days'),($1,'youtube','comment-b','author-b',now()+interval '30 days')",[video]);
  await login('', 'service_role');
  assert.equal((await db.query('select public.archive_apply_scan($1,$2::jsonb) n',[video,JSON.stringify(input)])).rows[0].n,1);
  assert.equal((await db.query('select public.archive_apply_scan($1,$2::jsonb) n',[video,JSON.stringify(input)])).rows[0].n,0);
  const changed=[{...input[0],votes:[votes[0],{...votes[1],timestamp_seconds:1031}],reasons:['時間差超過三秒'],auto_publish:false}];
  await db.query('select public.archive_apply_scan($1,$2::jsonb)',[video,JSON.stringify(changed)]);
  assert.equal((await db.query("select count(*)::integer n from public.archive_candidates where source_key like 'youtube-conflict:%'")).rows[0].n,1);
  assert.equal((await db.query('select timestamp_seconds from public.archive_performances where video_id=$1 and position=3',[video])).rows[0].timestamp_seconds,1000);
  await db.query('select public.archive_apply_scan($1,$2::jsonb)',[video,JSON.stringify(changed)]);
  assert.equal((await db.query("select count(*)::integer n from public.archive_candidates where source_key like 'youtube-conflict:%'")).rows[0].n,1);
  assert.ok((await db.query("select public.archive_job_claim('test1') id")).rows[0].id);
  assert.equal((await db.query("select public.archive_job_claim('test2') id")).rows[0].id,null);
  await login(editor);const alias=await command('alias_add',{song_id:song.id,name:'人工核准別名',artist:song.artist});
  const stale=[{...input[0],position:4,votes:votes.map(v=>({...v,name:alias.name}))}];
  await command('alias_revoke',{id:alias.id});
  await login('', 'service_role');
  assert.equal((await db.query('select public.archive_apply_scan($1,$2::jsonb) n',[video,JSON.stringify(stale)])).rows[0].n,0);
  await db.exec("update public.archive_evidence set expires_at=now()-interval '1 day' where kind='youtube'");
  await db.query('select public.archive_expire_evidence()');
  assert.equal((await db.query("select count(*)::integer n from public.archive_evidence where kind='youtube'")).rows[0].n,0);
  assert.equal((await db.query('select public.archive_apply_scan($1,$2::jsonb) n',[video,JSON.stringify([{...input[0],position:5}])])).rows[0].n,0);
});
test('backup restore is owner-only and preserves memberships; restores a consistent snapshot',async()=>{
  await login(owner);
  const backup=(await db.query('select public.archive_export_backup() data')).rows[0].data;
  const song=(await db.query('select * from public.archive_songs limit 1')).rows[0];
  await command('song_save',{...song,name:'暫時修改'});
  await login(editor);await assert.rejects(db.query('select public.archive_restore_backup($1::jsonb)',[JSON.stringify(backup)]),/Forbidden/);
  await login(owner);await db.query('select public.archive_restore_backup($1::jsonb)',[JSON.stringify(backup)]);
  assert.equal((await db.query('select name from public.archive_songs where id=$1',[song.id])).rows[0].name,song.name);
  assert.equal((await db.query("select count(*)::integer n from public.archive_members where active")).rows[0].n,2);
  assert.equal((await db.query('select auto_publish from public.archive_settings')).rows[0].auto_publish,false);
  const oldCount=(await db.query('select count(*)::integer n from public.archive_performances')).rows[0].n;
  await assert.rejects(db.query('select public.archive_restore_backup($1::jsonb)',[JSON.stringify({format:1,songs:backup.songs})]),/Missing backup table/);
  assert.equal((await db.query('select count(*)::integer n from public.archive_performances')).rows[0].n,oldCount);
  await assert.rejects(db.query('select public.archive_restore_backup($1::jsonb,$2)',[JSON.stringify(backup),0]),/Data changed since restore preview/);
});
test('restore receipts keep only a digest and revision and replay both old and new requests',async()=>{
  const restore=async(data,revision,id)=>(await db.query('select public.archive_restore_backup_request($1,$2,$3) data',[JSON.stringify(data),revision,id])).rows[0].data;
  const payload=async id=>(await db.query('select payload from public.archive_requests where request_id=$1',[id])).rows[0].payload;
  await login(owner);
  assert.deepEqual(await restore({format:1},7,stranger),{songs:3});
  const backup=(await db.query('select public.archive_export_backup() data')).rows[0].data;
  const revision=Number((await db.query('select max(id) id from public.archive_revisions')).rows[0].id),id=crypto.randomUUID();
  await login(editor);await assert.rejects(restore(backup,revision,id),/Forbidden/);
  await login(owner);
  const first=await restore(backup,revision,id);
  assert.deepEqual(await restore(backup,revision,id),first);
  await assert.rejects(restore({...backup,format:2},revision,id),/Request identity mismatch/);
  await assert.rejects(restore(backup,revision+1,id),/Request identity mismatch/);
  for(const [request,expected] of [[stranger,7],[id,revision]]){
    const {digest,...rest}=await payload(request);
    assert.match(digest,/^[a-f0-9]{64}$/);assert.deepEqual(rest,{revision:expected});
  }
});
test('initial migration preserves the actual baseline, private rows and all legacy routes; malformed rows roll back',async()=>{
  await login(editor);await assert.rejects(db.query('select public.archive_import_sheet($1::jsonb)',[JSON.stringify([{video_id:video}])]),/Forbidden/);
  await db.exec('reset role');await db.exec('truncate public.archive_candidates,public.archive_performances,public.archive_evidence,public.archive_aliases,public.archive_streams,public.archive_songs,public.archive_unavailable cascade');
  const snapshot=JSON.parse(await readFile(new URL('../utils/archive/legacy-snapshot.json',import.meta.url)));
  const rows=snapshot.songs.flatMap(s=>s.versions.map(v=>({video_id:new URL(v.streamUrl).searchParams.get('v'),date:v.date,stream_title:v.streamTitle,name:s.songName,artist:v.artist||s.artist,timestamp_seconds:v.timestampSeconds,song_link:v.songLink}))).sort((a,b)=>a.video_id.localeCompare(b.video_id)||a.timestamp_seconds-b.timestamp_seconds);
  const positions=new Map();for(const row of rows){row.position=(positions.get(row.video_id)||0)+1;positions.set(row.video_id,row.position);}
  await login(owner);
  await assert.rejects(db.query('select public.archive_import_sheet($1::jsonb)',[JSON.stringify([rows[0],{...rows[1],video_id:'invalid'}])]),/check constraint/);
  assert.equal((await db.query('select count(*)::integer n from public.archive_performances')).rows[0].n,0);
  const migrated=(await db.query(`select public.archive_import_sheet_request($1::jsonb,$2::jsonb,'77777777-7777-4777-8777-777777777777','aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa') data`,[JSON.stringify(rows),JSON.stringify([{曲名:'足りない',配信URL:'非公開',タイムスタンプ:'h:mm:ss'}])])).rows[0].data;
  assert.equal(migrated.performances,3131);assert.equal(migrated.songs,658);assert.equal(migrated.unavailable,1);
  const publicData=(await db.query('select public.archive_public_snapshot() data')).rows[0].data;
  assert.equal(publicData.songs.length,639);assert.equal(publicData.songs.reduce((sum,s)=>sum+s.versions.length,0),3131);
  await assert.rejects(db.query('select public.archive_import_sheet($1::jsonb)',[JSON.stringify(rows)]),/Archive is not empty/);
  const unavailable=(await db.query('select * from public.archive_unavailable')).rows[0];
  await command('unavailable_resolve',{id:unavailable.id,version:unavailable.version,video_id:rows[0].video_id});
  const fullBackup=(await db.query('select public.archive_export_backup() data')).rows[0].data;
  const restored=(await db.query('select public.archive_restore_backup($1::jsonb) data',[JSON.stringify(fullBackup)])).rows[0].data;
  assert.equal(restored.performances,3131);assert.equal((await db.query('select resolved_video_id from public.archive_unavailable')).rows[0].resolved_video_id,rows[0].video_id);
});


test('receipts are atomic, actor-bound and replays cannot resurrect a removed candidate',async()=>{
  await login(owner);
  const request_id='55555555-5555-4555-8555-555555555555';
  const id='66666666-6666-4666-8666-666666666666';
  const input={id,create:true,request_id,video_id:video,position:99,name:'Receipt test',artist:'Test',timestamp_seconds:60};
  const created=await command('candidate_save',input);
  assert.equal(created.id,id);
  assert.deepEqual(await command('candidate_save',input),created);
  await assert.rejects(command('candidate_save',{...input,name:'Changed'}),/Request identity mismatch/);
  await db.exec('reset role');
  await db.query('delete from public.archive_candidates where id=$1',[id]);
  await login(owner);
  await assert.rejects(command('candidate_save',{id,version:1,video_id:video,position:99,name:'Stale',timestamp_seconds:61}),error=>error.code==='PT409'&&/Candidate no longer exists/.test(error.message));
  assert.deepEqual(await command('candidate_save',input),created);
  assert.equal((await db.query('select count(*)::int n from public.archive_candidates where id=$1',[id])).rows[0].n,0);
  await login(editor);
  await assert.rejects(command('candidate_save',input),/Request identity mismatch|Forbidden/);
  await db.exec('reset role');
  await db.exec("update public.archive_members set active=false where role='owner'");
  await login(owner);
  await assert.rejects(command('candidate_save',input),/Forbidden/);
  await db.exec('reset role');
  await db.exec("update public.archive_members set active=true where role='owner'");
});
test('talents: owner-only activation starts dated collection; streams and snapshot carry the talent',async()=>{
  await login(editor);
  const talents=(await db.query('select id,activation_at,coverage_since,version from public.archive_talents order by id')).rows;
  assert.deepEqual(talents.map(t=>t.id),['culua','meda','neun']);
  const neun=talents.find(t=>t.id==='neun');assert.equal(neun.activation_at,null);
  await assert.rejects(command('talent_activate',{id:'neun',version:neun.version}),/Forbidden/);
  await assert.rejects(command('stream_save',{video_id:'NEUNstream1',title:'[ SINGING ] x',stream_date:'2026-12-02',duration:3600,talent_id:'nobody'}),/Unknown talent/);
  const stream=await command('stream_save',{video_id:'NEUNstream1',title:'[ SINGING ] x',stream_date:'2026-12-02',duration:3600,talent_id:'neun'});
  assert.equal(stream.talent_id,'neun');
  const kept=await command('stream_save',{...stream,title:'[ SINGING ] y'});
  assert.equal(kept.talent_id,'neun','editing without a talent keeps the stream talent');
  assert.equal((await command('stream_save',{video_id:'CULUAstrm01',title:'歌枠',stream_date:'2026-12-02',duration:3600})).talent_id,'culua');
  const candidate=await command('candidate_save',{video_id:'NEUNstream1',position:1,name:'深海少女',artist:'ゆうゆ',timestamp_seconds:60});
  await command('candidate_publish',{id:candidate.id,version:candidate.version});
  let snapshot=(await db.query('select public.archive_public_snapshot() data')).rows[0].data;
  const versions=snapshot.songs.flatMap(s=>s.versions);
  assert.equal(versions.find(v=>v.streamUrl.endsWith('NEUNstream1')).talent,'NEUN');
  assert.ok(versions.filter(v=>!v.streamUrl.endsWith('NEUNstream1')).every(v=>v.talent==='CULUA'));
  assert.deepEqual(snapshot.talents.map(t=>t.name),['CULUA'],'talents not yet collected are not listed');
  assert.equal(snapshot.talents[0].since,null,'CULUA history came from the imported sheet');
  await login(owner);
  const activated=await command('talent_activate',{id:'neun',version:neun.version});
  assert.ok(activated.activation_at);assert.match(activated.coverage_since,/^\d{4}-\d{2}-\d{2}$/);
  await assert.rejects(command('talent_activate',{id:'neun',version:activated.version}),error=>error.code==='PT409');
  snapshot=(await db.query('select public.archive_public_snapshot() data')).rows[0].data;
  assert.deepEqual(snapshot.talents.map(t=>[t.name,t.since]),[['CULUA',null],['NEUN',activated.coverage_since]]);
  const backup=(await db.query('select public.archive_export_backup() data')).rows[0].data;
  assert.equal(backup.talents.length,3);
  // A backup made before talents existed has no talent_id on streams.
  for(const row of backup.streams) delete row.talent_id;
  await db.query('select public.archive_restore_backup($1::jsonb)',[JSON.stringify(backup)]);
  const restored=(await db.query("select video_id,talent_id from public.archive_streams where video_id in ('NEUNstream1','CULUAstrm01') order by video_id")).rows;
  assert.deepEqual(restored.map(r=>r.talent_id),['culua','culua'],'rows without a channel default to CULUA');
  assert.ok((await db.query("select activation_at from public.archive_talents where id='neun'")).rows[0].activation_at,'restore keeps talent activation');
  await db.exec('reset role');
  await db.query("insert into public.archive_streams(video_id,title,stream_date,channel_id,talent_id) values('MEDAstream1','歌枠','2026-12-02','UC0HX1e5jJnhN5Xn0epV2wzA',null)");
  assert.equal((await db.query("select talent_id from public.archive_streams where video_id='MEDAstream1'")).rows[0].talent_id,'meda');
});
test('backfilled streams get comment candidates but never auto-publish; regular streams still do',async()=>{
  await db.exec('reset role');
  const song=(await db.query('select * from public.archive_songs limit 1')).rows[0];
  await db.exec(`update public.archive_settings set dry_run_started_at=now()-interval '8 days',auto_publish=true;
    insert into public.archive_streams(video_id,title,stream_date,duration,scan_complete,scan_generation,talent_id,listed) values
     ('BACKFILL001','歌枠','2025-01-01',3600,true,'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','meda',false),
     ('REGULAR0001','歌枠','2025-01-02',3600,true,'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb','meda',default);`);
  assert.equal((await db.query("select listed from public.archive_streams where video_id='REGULAR0001'")).rows[0].listed,true);
  for(const [vid,generation] of [['BACKFILL001','aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'],['REGULAR0001','bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb']])
    await db.query("insert into public.archive_evidence(video_id,kind,comment_id,author_id,expires_at,scan_generation) values($1,'youtube',$1||'a','author-a',now()+interval '30 days',$2),($1,'youtube',$1||'b','author-b',now()+interval '30 days',$2)",[vid,generation]);
  const input=vid=>[{position:1,name:song.name,artist:song.artist,song_id:song.id,timestamp_seconds:60,reasons:[],auto_publish:true,
    votes:[vid+'a',vid+'b'].map(comment_id=>({comment_id,name:song.name,artist:song.artist,timestamp_seconds:60}))}];
  await login('', 'service_role');
  assert.equal((await db.query('select public.archive_apply_scan($1,$2::jsonb) n',['BACKFILL001',JSON.stringify(input('BACKFILL001'))])).rows[0].n,0);
  assert.equal((await db.query('select public.archive_apply_scan($1,$2::jsonb) n',['REGULAR0001',JSON.stringify(input('REGULAR0001'))])).rows[0].n,1);
  await db.exec('reset role');
  assert.deepEqual((await db.query("select status from public.archive_candidates where video_id='BACKFILL001'")).rows.map(r=>r.status),['review']);
  assert.equal((await db.query("select count(*)::integer n from public.archive_performances where video_id='BACKFILL001'")).rows[0].n,0);
  await db.exec("update public.archive_settings set auto_publish=false");
});
test('a rescan flags a published song only when its name, artist or time differs, once per difference',async()=>{
  await login('','service_role');
  await db.query("insert into public.archive_streams(video_id,title,stream_date,duration,scan_complete) values('RESCANNED01','歌枠','2026-12-01',7200,true)");
  const scan=(songs,reasons=['需要兩位不同作者'])=>db.query('select public.archive_apply_scan($1,$2::jsonb)',['RESCANNED01',JSON.stringify(songs.map((s,i)=>({position:i+1,song_id:null,auto_publish:false,votes:[],reasons,...s})))]);
  const conflicts=async()=>(await db.query("select name,artist,timestamp_seconds from public.archive_candidates where source_key like 'youtube-conflict:RESCANNED01:%' order by source_key")).rows;
  const songs=[{name:'再掃曲一',artist:'歌手',timestamp_seconds:60},{name:'再掃曲二',artist:'歌手',timestamp_seconds:300}];
  await scan(songs);
  await login(editor);
  for(const c of (await db.query("select id,version from public.archive_candidates where video_id='RESCANNED01'")).rows)await command('candidate_publish',c);
  await login('','service_role');
  await scan(songs);
  await scan(songs,['需要兩位不同作者','曲目順序或數量不一致']);
  assert.deepEqual(await conflicts(),[]);

  const moved={...songs[0],timestamp_seconds:75};
  await scan([moved,songs[1]]);
  await scan([moved,songs[1]],['曲目順序或數量不一致']);
  assert.deepEqual(await conflicts(),[moved]);

  // A correction made after publishing is what viewers now have to match.
  await login(editor);
  const song=(await db.query("select id,name,artist,version from public.archive_songs where name='再掃曲二'")).rows[0];
  await command('song_save',{...song,artist:'正確歌手'});
  await login('','service_role');
  await scan([songs[0],{...songs[1],artist:'正確歌手'}]);
  assert.deepEqual(await conflicts(),[moved]);
  await scan([songs[0],{...songs[1],artist:'別的歌手'}]);
  assert.equal((await conflicts()).length,2);

  // Two viewers: the first agrees with the published song, the second may not.
  const before=(await conflicts()).length,vote=s=>({comment_id:'c',...s});
  const seen=other=>scan([{...songs[0],votes:[vote(songs[0]),vote(other)]}],['曲目存在衝突']);
  await seen({...songs[0],timestamp_seconds:62});
  await seen({...songs[1],artist:'正確歌手'});
  assert.equal((await conflicts()).length,before);
  const other={name:'完全不同的曲',artist:'歌手',timestamp_seconds:70};
  await seen(other);
  await seen(other);
  assert.deepEqual((await conflicts()).filter(c=>c.name===other.name),[other]);

  // Talk between songs carries no artist, as a vote or as the candidate itself.
  const raised=await conflicts();
  for(const artist of ['',' ']){
    await seen({name:'オープニングトーク',artist,timestamp_seconds:200});
    await scan([{name:'謝罪会見',artist,timestamp_seconds:220}]);
  }
  assert.deepEqual(await conflicts(),raised);
});
test('description-only candidates of a past stream are stored for review, with auto-publish on',async()=>{
  await db.exec(`reset role;update public.archive_settings set dry_run_started_at=now()-interval '8 days',auto_publish=true;
    insert into public.archive_streams(video_id,title,stream_date,duration,talent_id,listed) values('DESCRIBED01','歌枠','2025-01-03',3600,'meda',false);`);
  const songs=[{number:1,name:'概要欄の曲',artist:'誰か',timestamp_seconds:60},{number:2,name:'二曲目',artist:'誰か',timestamp_seconds:300}];
  const input=JSON.stringify(writtenSetlistCandidates(songs,[],[],3600,DESCRIPTION_ONLY_REASON));
  await login('', 'service_role');
  for(let run=0;run<2;run++)assert.equal((await db.query('select public.archive_apply_scan($1,$2::jsonb) n',['DESCRIBED01',input])).rows[0].n,0);
  await db.exec('reset role');
  assert.deepEqual((await db.query("select position,name,status from public.archive_candidates where video_id='DESCRIBED01' order by position")).rows,[{position:1,name:'概要欄の曲',status:'review'},{position:2,name:'二曲目',status:'review'}]);
  assert.equal((await db.query("select count(*)::integer n from public.archive_performances where video_id='DESCRIBED01'")).rows[0].n,0);
  await db.exec("update public.archive_settings set auto_publish=false");
});
test('restoring a backup made before listed existed leaves listed null (visible)',async()=>{
  await login(owner);
  const backup=(await db.query('select public.archive_export_backup() data')).rows[0].data;
  for(const row of backup.streams) delete row.listed;
  await db.query('select public.archive_restore_backup($1::jsonb)',[JSON.stringify(backup)]);
  await db.exec('reset role');
  assert.deepEqual((await db.query('select distinct listed from public.archive_streams')).rows.map(r=>r.listed),[null]);
});
test('candidate_save keeps end_seconds unless the key is sent, and validates it before writing',async()=>{
  await db.exec('reset role');
  await db.exec("insert into public.archive_streams(video_id,title,stream_date,duration,talent_id) values('ENDTIME0001','歌枠','2025-02-01',600,'meda')");
  await login(editor);
  const created=await command('candidate_save',{video_id:'ENDTIME0001',position:1,name:'深海少女',artist:'ゆうゆ',timestamp_seconds:60,end_seconds:300});
  assert.equal(created.end_seconds,300);
  const withoutEnd={...created};delete withoutEnd.end_seconds;
  const renamed=await command('candidate_save',{...withoutEnd,name:'深海少女 (edit)'});
  assert.equal(renamed.end_seconds,300,'a save without the key keeps the stored end time');
  const invalid=async(input,version)=>{
    const error=await command('candidate_save',{...input,version}).then(()=>null,e=>e);
    assert.ok(error,'expected a validation error');
    assert.match(error.message,/End time must be after the start and inside the video/);
    assert.equal(error.code,'P0001');
  };
  const renamedNoEnd={...renamed};delete renamedNoEnd.end_seconds;
  await invalid({...renamedNoEnd,end_seconds:60},renamed.version);
  await invalid({...renamedNoEnd,end_seconds:601},renamed.version);
  await invalid({...renamedNoEnd,timestamp_seconds:null,end_seconds:300},renamed.version);
  await invalid({...renamedNoEnd,timestamp_seconds:300},renamed.version);
  const cleared=await command('candidate_save',{...renamedNoEnd,end_seconds:null});
  assert.equal(cleared.end_seconds,null);
});
test('archive_comment_scan_finished: complete, capped or comments disabled, not retrying, older than 14 days',async()=>{
  await db.exec('reset role');
  const rows=[['FIN_COMPL01',true,0,'ready',false,'2025-01-01',true],['FIN_CAPPED1',false,1000,'incomplete',false,'2025-01-01',true],
    ['FIN_DISABL1',false,0,'comments_disabled',false,'2025-01-01',true],['FIN_RETRY01',true,0,'ready',true,'2025-01-01',false],
    ['FIN_RECENT1',true,0,'ready',false,null,false],['FIN_STOPPD1',false,10,'error',false,'2025-01-01',false]];
  for(const [vid,complete,count,status,retry,date] of rows)
    await db.query("insert into public.archive_streams(video_id,title,stream_date,duration,scan_complete,scan_count,scan_status,retry_requested,talent_id,listed) values($1,'歌枠',coalesce($6,to_char(now() at time zone 'Asia/Taipei','YYYY-MM-DD')),600,$2,$3,$4,$5,'meda',false)",[vid,complete,count,status,retry,date]);
  const result=(await db.query("select video_id,public.archive_comment_scan_finished(v) f from public.archive_streams v where video_id like 'FIN_%'")).rows;
  assert.deepEqual(Object.fromEntries(result.map(r=>[r.video_id,r.f])),Object.fromEntries(rows.map(r=>[r[0],r[6]])));
});
test('archive_apply_analysis: service role only, backfilled finished streams only, replaces untouched machine rows as a set',async()=>{
  await db.exec('reset role');
  const song=(await db.query('select * from public.archive_songs limit 1')).rows[0];
  const stream=(vid,over='')=>db.exec(`insert into public.archive_streams(video_id,title,stream_date,duration,scan_complete,scan_status,retry_requested,talent_id,listed) values('${vid}','歌枠','2025-03-01',1000,true,'ready',false,'meda',false)${over}`);
  for(const vid of ['ANALYSIS001','ANALYSIS002','ANALYSIS003'])await stream(vid);
  await db.exec("insert into public.archive_streams(video_id,title,stream_date,duration,scan_complete,scan_status,retry_requested,talent_id,listed) values('ANALYUNFIN1','歌枠','2025-03-01',1000,false,'incomplete',true,'meda',false),('ANALYREGUL1','歌枠','2025-03-01',1000,true,'ready',false,'meda',true)");
  const cand=(t,end,over={})=>({name:song.name,artist:song.artist,song_id:song.id,timestamp_seconds:t,end_seconds:end,reasons:['機器分析，未經留言確認'],...over});
  const analysis=(vid,candidates)=>({result:{schema:1,video_id:vid,segments:candidates.map(c=>({start:c.timestamp_seconds,end:c.end_seconds}))},candidates});
  const apply=(vid,input)=>db.query('select public.archive_apply_analysis($1,$2::jsonb) data',[vid,JSON.stringify(input)]).then(r=>r.rows[0].data);
  const count=async(sql,args=[])=>(await db.query(sql,args)).rows[0].n;
  await login(editor);
  await assert.rejects(apply('ANALYSIS001',analysis('ANALYSIS001',[cand(10,100)])),/Forbidden|permission denied/);
  await login('', 'service_role');
  for(const vid of ['ANALYUNFIN1','ANALYREGUL1'])await assert.rejects(apply(vid,analysis(vid,[cand(10,100)])),e=>e.code==='PT409');
  await assert.rejects(apply('ANALYSIS001',analysis('ANALYSIS002',[cand(10,100)])),/Invalid analysis input/);
  await assert.rejects(apply('ANALYSIS001',analysis('ANALYSIS001',[cand(10,10)])),/Invalid analysis input/);
  await assert.rejects(apply('ANALYSIS001',analysis('ANALYSIS001',[{...cand(10,100),extra:1}])),/Invalid analysis input/);
  assert.equal(await count("select count(*)::integer n from public.archive_evidence where kind='media'"),0,'refusals write nothing');
  // The analyzer rounds a last segment up past the whole-second duration; the RPC clamps it.
  let out=await apply('ANALYSIS001',analysis('ANALYSIS001',[cand(900,1001),cand(10,100,{song_id:null,name:'未辨識的歌曲',artist:'',reasons:['未能辨識歌名']})]));
  assert.equal(out.candidates,2);
  let rows=(await db.query("select source_key,position,timestamp_seconds,end_seconds,status from public.archive_candidates where video_id='ANALYSIS001' order by position")).rows;
  assert.deepEqual(rows.map(r=>[r.source_key,r.position,r.timestamp_seconds,r.end_seconds,r.status]),[['analysis:ANALYSIS001:1',1,10,100,'review'],['analysis:ANALYSIS001:2',2,900,1000,'review']]);
  assert.equal(await count("select count(*)::integer n from public.archive_performances where video_id='ANALYSIS001'"),0);
  out=await apply('ANALYSIS001',analysis('ANALYSIS001',[cand(20,120),cand(300,400),cand(600,700)]));
  assert.equal(out.candidates,3);
  assert.deepEqual((await db.query("select position,timestamp_seconds from public.archive_candidates where video_id='ANALYSIS001' order by position")).rows.map(r=>[r.position,r.timestamp_seconds]),[[1,20],[2,300],[3,600]]);
  assert.equal(await count("select count(*)::integer n from public.archive_evidence where kind='media' and video_id='ANALYSIS001'"),1,'a rerun replaces the evidence row');
  const evidence=(await db.query("select segments from public.archive_evidence where kind='media' and video_id='ANALYSIS001'")).rows[0].segments;
  assert.equal(evidence.segments.length,3);
  // Once a person handled one machine row, a rerun is refused and changes nothing.
  await db.exec("reset role;update public.archive_candidates set human_edited=true where source_key='analysis:ANALYSIS001:2'");
  await login('', 'service_role');
  await assert.rejects(apply('ANALYSIS001',analysis('ANALYSIS001',[cand(30,130)])),e=>e.code==='PT409'&&/already reviewed/.test(e.message));
  assert.equal(await count("select count(*)::integer n from public.archive_candidates where video_id='ANALYSIS001'"),3);
  assert.equal((await db.query("select jsonb_array_length(segments->'segments') n from public.archive_evidence where kind='media' and video_id='ANALYSIS001'")).rows[0].n,3);
  // A comment setlist appearing later does not reopen it: the reviewed row's evidence stays as it was.
  await db.exec("reset role;insert into public.archive_candidates(video_id,source_key,position,name) values('ANALYSIS001','youtube:ANALYSIS001:1',1,'x')");
  await login('', 'service_role');
  await assert.rejects(apply('ANALYSIS001',analysis('ANALYSIS001',[cand(40,140)])),e=>e.code==='PT409'&&/already reviewed/.test(e.message));
  assert.equal((await db.query("select jsonb_array_length(segments->'segments') n from public.archive_evidence where kind='media' and video_id='ANALYSIS001'")).rows[0].n,3);
  // An editor-made setlist also stops machine candidates (M7).
  await db.exec("reset role;insert into public.archive_candidates(video_id,source_key,position,name) values('ANALYSIS002','manual:x',1,'x')");
  await login('', 'service_role');
  out=await apply('ANALYSIS002',analysis('ANALYSIS002',[cand(40,140)]));
  assert.equal(out.reason,'setlist');
  assert.equal(await count("select count(*)::integer n from public.archive_candidates where video_id='ANALYSIS002' and source_key like 'analysis:%'"),0);
  assert.equal(await count("select count(*)::integer n from public.archive_evidence where kind='media' and video_id='ANALYSIS002'"),1);
  // A position already published gets a reason, never a performance.
  await db.exec(`reset role;insert into public.archive_performances(video_id,position,song_id,timestamp_seconds) values('ANALYSIS003',1,'${song.id}',5)`);
  await login('', 'service_role');
  await apply('ANALYSIS003',analysis('ANALYSIS003',[cand(40,140)]));
  assert.deepEqual((await db.query("select reasons from public.archive_candidates where source_key='analysis:ANALYSIS003:1'")).rows[0].reasons,['機器分析，未經留言確認','位置與已發布演唱重複']);
  await db.exec('reset role');
  await assert.rejects(db.exec("insert into public.archive_evidence(video_id,kind) values('ANALYSIS003','video')"),/archive_evidence_kind_check/);
  // Media evidence never expires.
  await db.exec("update public.archive_evidence set expires_at=now()-interval '1 day' where kind='media'");
  await login('', 'service_role');await db.query('select public.archive_expire_evidence()');
  await db.exec('reset role');
  assert.equal(await count("select count(*)::integer n from public.archive_evidence where kind='media' and segments is not null"),3);
});
test('owner-only receipts stay hidden from non-owners, including restore and talent activation',async()=>{
  await db.exec('reset role');
  const qual=(await db.query("select qual from pg_policies where tablename='archive_requests' and policyname='own_request_receipts'")).rows[0].qual;
  for(const command of ['member_invite','member_revoke','enable_auto_publish','sheet_import','backup_restore','talent_activate']) assert.match(qual,new RegExp(command));
});
test('candidate_publish_batch publishes in one transaction, skips conflicts by row and reuses known songs',async()=>{
  await db.exec(`reset role;insert into public.archive_streams(video_id,title,stream_date,duration,talent_id) values('BATCH000001','歌枠','2025-04-01',3600,'meda')`);
  const n=async sql=>(await db.query(sql)).rows[0].n,head=()=>n('select max(id)::integer n from public.archive_snapshots');
  await login(editor);
  const song=await command('song_save',{name:'Batch Song',artist:'Artist'});
  await command('alias_add',{song_id:song.id,name:'バッチの歌',artist:'Artist'});
  const add=(position,name,artist='Artist')=>command('candidate_save',{video_id:'BATCH000001',position,name,artist,timestamp_seconds:position*100});
  const rows=[await add(1,'Ｂａｔｃｈ Song'),await add(2,'バッチの歌\u3000'),await add(3,'Brand new'),await add(4,'Brand new'),await add(5,'No artist',''),await add(6,'Edited'),await add(9,'長'.repeat(301)),await add(10,'Rejected')];
  rows[7]=await command('candidate_reject',{id:rows[7].id,version:rows[7].version});
  await command('candidate_save',{...rows[5],name:'Edited again'});
  const songs=await n('select count(*)::integer n from public.archive_songs'),before=await head();
  const input={request_id:'aaaaaaaa-0000-4000-8000-000000000001',items:rows.map(({id,version})=>({id,version}))};
  const result=await command('candidate_publish_batch',input);
  assert.deepEqual(result.published,rows.slice(0,4).map(r=>r.id));
  assert.deepEqual(result.skipped,[{id:rows[4].id,reason:'Artist and timestamp required'},{id:rows[5].id,reason:'Version conflict'},{id:rows[6].id,reason:result.skipped[2].reason},{id:rows[7].id,reason:'Version conflict'}]);
  assert.equal(await head(),before+1,'one snapshot for the whole batch');
  assert.equal(await n('select count(*)::integer n from public.archive_songs'),songs+1,'width variants and aliases reuse the song; a repeated new song is created once');
  assert.deepEqual((await db.query("select position,song_id from public.archive_performances where video_id='BATCH000001' order by position")).rows.slice(0,2).map(r=>r.song_id),[song.id,song.id]);
  assert.equal(await n("select count(*)::integer n from public.archive_revisions where action='candidate_publish' and entity='performances' and after_data->>'video_id'='BATCH000001'"),4);
  const versions=(await db.query('select public.archive_public_snapshot() data')).rows[0].data.songs.find(s=>s.songName==='Brand new').versions;
  assert.equal(versions.length,2);
  assert.deepEqual(await command('candidate_publish_batch',input),result,'the same request returns its receipt');
  assert.equal(await head(),before+1);
  await assert.rejects(command('candidate_publish_batch',{...input,items:input.items.slice(1)}),/Request identity mismatch/);
  for(const items of [undefined,[],[input.items[0],input.items[0]],Array.from({length:51},(_,i)=>({id:`bbbbbbbb-0000-4000-8000-${String(i).padStart(12,'0')}`,version:1}))])
    await assert.rejects(command('candidate_publish_batch',{items}),/Invalid batch/);
  // A later single write refreshes the snapshot again.
  const last=await add(7,'Single');await command('candidate_publish',{id:last.id,version:last.version});
  assert.equal(await head(),before+2);
  await assert.rejects(db.query("select public.archive_publish_batch('{}')"),/permission denied/);
  await login(stranger);await assert.rejects(command('candidate_publish_batch',input),/Forbidden/);
});
test('publishing creates the song as written when two songs match after normalization',async()=>{
  await login(editor);
  for(const name of ['Ａmbiguous','Aｍbiguous'])await command('song_save',{name,artist:'Artist'});
  const c=await command('candidate_save',{video_id:'BATCH000001',position:8,name:'Ambiguous',artist:'Artist',timestamp_seconds:900});
  await command('candidate_publish',{id:c.id,version:c.version});
  assert.equal((await db.query("select s.name from public.archive_performances p join public.archive_songs s on s.id=p.song_id where video_id='BATCH000001' and position=8")).rows[0].name,'Ambiguous');
});
test('renaming a song to an existing one merges them only when asked, keeping history and old links',async()=>{
  await login(editor);
  const target=await command('song_save',{name:'Merge Me',artist:'Artist'}),source=await command('song_save',{name:'🎶Merge Me',artist:'Artist'});
  const c=await command('candidate_save',{video_id:'BATCH000001',position:20,name:source.name,artist:source.artist,timestamp_seconds:2000});
  await command('candidate_publish',{id:c.id,version:c.version});
  const input={id:source.id,version:source.version,name:'Merge Me',artist:'Artist'};
  const performance=async()=>(await db.query("select * from public.archive_performances where video_id='BATCH000001' and position=20")).rows[0];
  const before=await performance();assert.equal(before.song_id,source.id);
  await assert.rejects(command('song_save',input),/Song already exists/);
  await assert.rejects(command('song_save',{name:'Merge Me',artist:'Artist',merge:target.id}),/Song already exists/,'a new song never takes over another');
  await assert.rejects(command('song_save',{...input,version:99,merge:target.id}),/Version conflict/);
  await assert.rejects(command('song_save',{...input,name:'Free name',merge:target.id}),/Song already exists/,'the confirmed song lost the name');
  await command('alias_add',{song_id:source.id,name:source.name,artist:source.artist});
  assert.equal((await performance()).song_id,source.id,'refusals change nothing');
  assert.equal((await command('song_save',{...input,merge:target.id})).id,target.id);
  await assert.rejects(command('song_save',{...input,name:'Stale edit'}),/Record missing/,'a stale save does not bring the merged song back');
  const after=await performance();
  assert.equal(after.song_id,target.id);assert.equal(after.version,before.version+1);assert.equal(after.timestamp_seconds,2000);
  assert.equal((await db.query('select count(*)::integer n from public.archive_songs where id=$1',[source.id])).rows[0].n,0);
  const snapshot=(await db.query('select public.archive_public_snapshot() data')).rows[0].data;
  assert.equal(snapshot.songs.find(s=>s.songName==='Merge Me').versions.length,1);assert.ok(!snapshot.songs.some(s=>s.songName==='🎶Merge Me'));
  assert.ok(snapshot.aliases.some(a=>a.from==='🎶Merge Me'&&a.to==='Merge Me'));
  const history=(await db.query("select before_data,after_data from public.archive_revisions where action='song_merge' and entity_id=$1",[before.id])).rows;
  assert.deepEqual(history.map(r=>[r.before_data.song_id,r.after_data.song_id]),[[source.id,target.id]]);
  await assert.rejects(db.query("select public.archive_merge_song(null,'x','y',null)"),/permission denied/);
});
// The calls collectBackup makes on the Supabase client, answered by the test database with at most `cap` rows a page.
function pagedClient(cap,onPage=async()=>{}) {
  return {from(table){
    const where=[],values=[];let order='',size=cap;
    const compare=sign=>(key,value)=>{values.push(value);where.push(`${key}${sign}$${values.length}`);return query;};
    const read=async()=>{
      const filter=where.length?`where ${where.join(' and ')}`:'';
      const data=(await db.query(`select to_jsonb(r) row from (select * from public.${table} ${filter} ${order} limit ${size}) r`,values)).rows.map(r=>r.row);
      await onPage(table,size);
      return {data,error:null};
    };
    const query={select:()=>query,gt:compare('>'),lte:compare('<='),
      order:(key,options)=>{order=`order by ${key} ${options?.ascending===false?'desc':'asc'}`;return query;},
      limit:n=>{size=Math.min(n,cap);return query;},
      then:(resolve,reject)=>read().then(resolve,reject)};
    return query;
  },storage:{from:()=>({download:async()=>({data:new Blob(['image']),error:null})})}};
}
test('a backup read in pages equals the single export and can be restored',async()=>{
  await db.exec('reset role');
  await db.exec("insert into public.archive_songs(name,artist) select 'Page '||n,'Artist' from generate_series(1,1500) n");
  const line=row=>JSON.stringify(Object.entries(row).sort(([a],[b])=>a<b?-1:1));
  const contents=data=>Object.fromEntries(Object.entries(data).filter(([key])=>!['created_at','assets'].includes(key)).map(([key,rows])=>[key,Array.isArray(rows)?rows.map(line).sort():rows]));
  await login(owner);
  const whole=(await db.query('select public.archive_export_backup() data')).rows[0].data;
  await db.exec('reset role');
  const paged=await collectBackup(pagedClient(1000));
  assert.deepEqual(contents(paged),contents(whole));
  assert.deepEqual(contents(await collectBackup(pagedClient(700))),contents(whole));
  await login(owner);
  const restored=(await db.query('select public.archive_restore_backup($1::jsonb) data',[JSON.stringify(paged)])).rows[0].data;
  assert.equal(restored.songs,whole.songs.length);assert.equal(restored.performances,whole.performances.length);
});
test('a backup rereads after an edit, ends history where the data ends, and gives up under constant edits',async()=>{
  await db.exec('reset role');
  let edits=0;
  const edit=async()=>{
    await db.query("insert into public.archive_songs(name,artist) values($1,'Artist')",[`During backup ${++edits}`]);
    await db.exec("insert into public.archive_revisions(entity,entity_id,action) values('songs','test','song_save')");
  };
  const has=(data,n)=>data.songs.some(s=>s.name===`During backup ${n}`);
  const reread=await collectBackup(pagedClient(1000,async table=>{if(table==='archive_talents'&&edits===0)await edit();}));
  assert.ok(has(reread,1));
  const end=reread.revisions.at(-1).id;
  const later=await collectBackup(pagedClient(1000,async(table,size)=>{if(table==='archive_revisions'&&size>1&&edits===1)await edit();}));
  assert.equal(edits,2);assert.ok(!has(later,2));assert.equal(later.revisions.at(-1).id,end);
  await assert.rejects(collectBackup(pagedClient(1000,async table=>{if(table==='archive_talents')await edit();})),/kept changing/);
});
test('a backup rereads when writes without a revision leave rows that a restore would reject',async()=>{
  await db.exec('reset role');
  const song=(await db.query("insert into public.archive_songs(name,artist) values('Vanishing','Artist') returning id")).rows[0].id;
  await db.query("insert into public.archive_aliases(song_id,name,artist) values($1,'Vanishing alias','Artist')",[song]);
  let removed=false;
  const unreferenced=await collectBackup(pagedClient(1000,async table=>{
    if(table!=='archive_unavailable'||removed)return;
    removed=true;
    await db.query('delete from public.archive_aliases where song_id=$1',[song]);await db.query('delete from public.archive_songs where id=$1',[song]);
  }));
  assert.ok(removed&&!unreferenced.aliases.some(a=>a.song_id===song));
  // An analysis replaces its candidates: same key, new id, possibly on a page not read yet.
  const candidate=id=>db.query("insert into public.archive_candidates(id,video_id,source_key,position,name,artist) select $1,video_id,'replaced',1,'Name','Artist' from public.archive_streams limit 1",[id]);
  await candidate('00000000-0000-4000-8000-000000000000');
  let replaced=false;
  const single=await collectBackup(pagedClient(1000,async table=>{
    if(table!=='archive_candidates'||replaced)return;
    replaced=true;
    await db.exec("delete from public.archive_candidates where source_key='replaced'");await candidate('ffffffff-ffff-4fff-bfff-ffffffffffff');
  }));
  assert.equal(single.candidates.filter(c=>c.source_key==='replaced').length,1);
});
