import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {parseSetlist,parseDescriptionSetlist,parseTimestamp,reconcileSetlists,videoIdFromUrl,validateImageUrl,validateXPost,imageMime,normalizeDate} from '../modules/archive/ingestion.mjs';
import {parseSheet,groupSheetRows} from '../data/sheet/sheet.mjs';
import {encryptBackup,decryptBackup} from '../data/supabase/backup.mjs';
import {youtubeClient,YouTubeError,BudgetExceeded,isoDuration} from '../integrations/youtube/youtube.mjs';
import {checkStreamVideo,isSingingStream,scanFailure,refusesProject,StreamProblem,streamDate,freshScanState,pageScanState,failureState,backfillPage} from '../modules/archive/worker.mjs';
const fixtures=JSON.parse(await readFile(new URL('./fixtures/culua-comments.json',import.meta.url)));
const catalogFor=comments=>parseSetlist(comments[0].text).map((s,i)=>({...s,id:`song-${i}`}));

test('live OP/ED titles in Japanese quotes are markers; numeric song titles stay intact',()=>{
  const comment=fixtures['Yg2Iw8x-r5U'][0].text.replace('0:00:00 OP','0:00:00 OP『眩々』').replace('0:32:04 ED','0:32:04 ED『少しの自信があったら、』');
  const songs=parseSetlist(comment);
  assert.equal(songs.length,7);
  assert.equal(songs[0].name,'サターン');
  assert.equal(songs[0].timestamp_seconds,140);
  assert.deepEqual(parseSetlist('01:00 10月無口な君を忘れる / あたらよ\n02:00 05 曲名 / 歌手').map(s=>s.name),['10月無口な君を忘れる','曲名']);
});

test('real fixtures parse nine and seven songs each; OP, ED and start excluded',()=>{
  for(const comment of fixtures.GzB_HSosjw8)assert.equal(parseSetlist(comment.text).length,9);
  for(const comment of fixtures['Yg2Iw8x-r5U'])assert.equal(parseSetlist(comment.text).length,7);
  assert.deepEqual(parseSetlist('１２：３４ ０１． 曲名／歌手')[0],{position:1,name:'曲名',artist:'歌手',timestamp_seconds:754});
  assert.equal(parseTimestamp('12:60'),null);assert.equal(parseTimestamp('h:mm:ss'),null);
  assert.equal(normalizeDate('2024/08/31'),'2024-08-31');assert.equal(normalizeDate('2025/6/9'),'2025-06-09');assert.equal(normalizeDate('2026-02-30'),null);
});
test('glued track numbers are stripped after decorations without removing decimal titles',()=>{
  assert.deepEqual(parseSetlist('0:12 🎵01.君が… / X\n0:12 ~ 0:04:34 01.君が… / X\n0:12 🎵01.8.32 / X\n0:12 3.39みゅーじっく! / X').map(s=>s.name),['君が...','君が...','8.32','39みゅーじっく!']);
  assert.deepEqual(parseDescriptionSetlist('00:02:51 01. 8.32／X\n00:03:51 02. 1.2.3／X').map(s=>s.name),['8.32','1.2.3']);
});
test('date slashes stay in titles and announcement prefixes are excluded',()=>{
  const rows=text=>parseSetlist(text).map(s=>[s.name,s.artist]);
  assert.deepEqual(rows('1:00 NEUN初主催の歌枠リレー 9/29 18:00 START\n2:00 「Sing-ularity」JOYSOUNDカラオケ7 / 27 配信!\n3:00 8 / 1(木)20時 ホラゲ'),
    [['NEUN初主催の歌枠リレー 9/29 18:00 START',''],['「Sing-ularity」JOYSOUNDカラオケ7 / 27 配信!',''],['8 / 1(木)20時 ホラゲ','']]);
  assert.deepEqual(rows('1:00 何もしてあげられない / 22/7\n2:00 青 / 164\n3:00 1925 / 40mP\n4:00 1/3の純情な感情 / SIAM SHADE\n5:00 12 / 31 / X\n6:00 曲19/29\n7:00 曲9/129\n8:00 VackON vol.5 2024/12/16 (月)\n9:00 恋2 / 3L\n10:00 No.1 / 22/7'),
    [['何もしてあげられない','22/7'],['青','164'],['1925','40mP'],['1/3の純情な感情','SIAM SHADE'],['12 / 31','X'],['曲19','29'],['曲9','129'],['VackON vol.5 2024/12/16 (月)',''],['恋2','3L'],['No.1','22/7']]);
  assert.deepEqual(rows('1:00 重大告知 6/1\n2:00 🎵重大発表です / Announcement\n3:00 のお知らせ / Announcement\n4:00 君へのお知らせ / X'),[['君へのお知らせ','X']]);
  assert.deepEqual(rows('1:00 Track 1 / 19'),[['Track 1','19']]);
});
test('typos and 31-second disagreement stay pending, approved exact matches publish separately',()=>{
  const comments=fixtures.GzB_HSosjw8,catalog=catalogFor(comments);
  const result=reconcileSetlists(comments,catalog,[],4414,true);
  assert.deepEqual(result.filter(r=>r.auto_publish).map(r=>r.position),[1,2,6]);
  assert.equal(result[0].timestamp_seconds,753);
  assert.equal(result[2].auto_publish,false);assert.ok(result[7].reasons.includes('時間差超過三秒'));
  assert.ok(reconcileSetlists(comments,catalog,[],4414,false).every(r=>!r.auto_publish));
});
test('approved artist aliases allow consensus but 19-second last-song conflict remains',()=>{
  const comments=fixtures['Yg2Iw8x-r5U'],catalog=catalogFor(comments);
  const aliases=[1,2,3,6].map(i=>({song_id:catalog[i].id,name:catalog[i].name,artist:'CULUA'}));
  aliases.push({song_id:catalog[6].id,name:'夢追人',artist:'CULUA'});
  const result=reconcileSetlists(comments,catalog,aliases,1936,true);
  assert.equal(result.filter(r=>r.auto_publish).length,6);assert.equal(result[6].auto_publish,false);
});
test('one author cannot create consensus, third-source conflict and invalid duration block publishing',()=>{
  const comments=fixtures.GzB_HSosjw8,catalog=catalogFor(comments);
  assert.ok(reconcileSetlists([comments[0],{...comments[0],id:'different'}],catalog,[],4414,true).every(r=>!r.auto_publish));
  const conflict={...comments[0],id:'third',author_id:'third',text:comments[0].text.replace('深海少女','別の曲')};
  assert.equal(reconcileSetlists([...comments,conflict],catalog,[],4414,true)[0].auto_publish,false);
  assert.ok(reconcileSetlists(comments,catalog,[],50,true).every(r=>!r.auto_publish));
});
test('video and image URLs bind exact hosts; SSRF and invalid bytes are rejected',()=>{
  assert.equal(videoIdFromUrl('https://www.youtube.com/watch?v=GzB_HSosjw8&t=1472s'),'GzB_HSosjw8');
  assert.equal(videoIdFromUrl('https://youtube.com.evil.test/watch?v=GzB_HSosjw8'),null);
  for(const url of ['http://pbs.twimg.com/a','https://pbs.twimg.com.evil/a','https://user@pbs.twimg.com/a','https://127.0.0.1/a'])assert.throws(()=>validateImageUrl(url));
  assert.equal(validateXPost('https://x.com/culua0211/status/2091907669770834344/photo/1?s=20'),'https://x.com/culua0211/status/2091907669770834344');
  assert.throws(()=>imageMime(Buffer.from('<svg/>')));
});
test('legacy import preserves private rows, deduplicates replay and reports malformed records',()=>{
  const csv='日付,配信URL,配信タイトル,タイムスタンプ,曲名,アーティスト\n2026-09-08,https://youtu.be/GzB_HSosjw8,歌枠,12:33,深海少女,ゆうゆ\n2026-09-08,https://youtu.be/GzB_HSosjw8,歌枠,12:33,深海少女,ゆうゆ\n2026-08-13,非公開,歌枠,h:mm:ss,足りない,DUSTCELL';
  const result=parseSheet(csv);assert.equal(result.rows.length,1);assert.equal(result.unavailable.length,1);assert.deepEqual(result.errors,[]);
  assert.equal(parseSheet(csv.replace('12:33','bad')).errors.length,1);
});
test('the published Sheet template parses empty and accepts a row in its column order',async()=>{
  const template=await readFile(new URL('../templates/sheet-template.csv',import.meta.url),'utf8');
  assert.deepEqual(parseSheet(template).counts,{songs:0,performances:0,streams:0,unavailable:0});
  const filled=parseSheet(`${template}2026/9/8,歌枠,https://www.youtube.com/watch?v=GzB_HSosjw8,1:02:03,深海少女,ゆうゆ,https://example.com/song\n`);
  assert.deepEqual(filled.errors,[]);
  assert.deepEqual(filled.rows,[{video_id:'GzB_HSosjw8',name:'深海少女',artist:'ゆうゆ',timestamp_seconds:3723,date:'2026-09-08',stream_title:'歌枠',song_link:'https://example.com/song',position:1}]);
});
test('same-title artist variants preserve one legacy route and all performances',()=>{
  const grouped=groupSheetRows([{name:'曲',artist:'A',video_id:'GzB_HSosjw8',date:'2026-09-08',stream_title:'歌枠',timestamp_seconds:12,song_link:''},{name:'曲',artist:'B',video_id:'Yg2Iw8x-r5U',date:'2026-09-09',stream_title:'歌枠',timestamp_seconds:30,song_link:''}]);
  assert.equal(grouped.length,1);assert.equal(grouped[0].versions.length,2);assert.equal(grouped[0].artist,'A / B');
  assert.equal(parseSetlist('12:34 曲 / 和田たけあき(くらげP)')[0].artist,'和田たけあき(くらげP)');
});
test('encrypted backup round trip detects tampering and wrong key',()=>{
  const key='01'.repeat(32),data={format:1,songs:[{name:'深海少女'}],assets:[]};
  const encrypted=encryptBackup(data,key);assert.deepEqual(decryptBackup(encrypted,key),data);
  assert.throws(()=>decryptBackup(encrypted,'02'.repeat(32)));
  encrypted[encrypted.length-1]^=1;assert.throws(()=>decryptBackup(encrypted,key));
});
test('YouTube client distinguishes commentsDisabled, enforces quota and retries transient errors twice',async()=>{
  const disabled=youtubeClient('test',{fetcher:async()=>new Response(JSON.stringify({error:{errors:[{reason:'commentsDisabled'}]}}),{status:403})});
  await assert.rejects(disabled.get('commentThreads',{}),e=>e instanceof YouTubeError&&e.reason==='commentsDisabled');assert.equal(disabled.units,1);
  let attempts=0;const client=youtubeClient('test',{maxUnits:3,fetcher:async()=>{attempts++;return new Response('{}',{status:attempts<3?503:200});}});
  await client.get('videos',{});assert.equal(attempts,3);await assert.rejects(client.get('videos',{}),BudgetExceeded);
  const timeout=youtubeClient('test',{fetcher:async()=>{throw new DOMException('timeout','TimeoutError');}});await assert.rejects(timeout.get('videos',{}),/timeout/);assert.equal(timeout.units,3);
  assert.equal(isoDuration('PT1H13M34S'),4414);
});

test('a stream that cannot be scanned stops its own retry instead of failing every daily run',()=>{
  const channel='UCn1Zf28m6WbhMDjMjdIjOIA';
  const live=(over={})=>({snippet:{channelId:channel},liveStreamingDetails:{actualEndTime:'2026-11-23T15:00:00Z'},...over});
  assert.doesNotThrow(()=>checkStreamVideo(live(),channel));
  const problem=video=>{try{checkStreamVideo(video,channel);}catch(error){return {error,outcome:scanFailure(error)};}assert.fail('expected a stream problem');};
  // Another channel (e.g. a group collab added by hand), a deleted video or a non-live upload: stop, warn, keep the run successful.
  for(const video of [live({snippet:{channelId:'UCother'}}),null,live({liveStreamingDetails:undefined})]) {
    const {error,outcome}=problem(video);
    assert.ok(error instanceof StreamProblem);
    assert.deepEqual(outcome,{status:'error',retry:false,fails:false,warn:true});
  }
  // A stream that has not ended yet keeps its retry for a later run.
  assert.deepEqual(problem(live({liveStreamingDetails:{}})).outcome,{status:'error',retry:true,fails:false,warn:true});
  // YouTube refusals tied to one video stop that stream only; comments switched off stays a quiet status.
  assert.deepEqual(scanFailure(new YouTubeError('YouTube 404: videoNotFound','videoNotFound',404)),{status:'error',retry:false,fails:false,warn:true});
  assert.deepEqual(scanFailure(new YouTubeError('YouTube 403: commentsDisabled','commentsDisabled',403)),{status:'comments_disabled',retry:false,fails:false,warn:false});
  // Quota, network and server failures still fail the run.
  for(const error of [new YouTubeError('YouTube 403: quotaExceeded','quotaExceeded',403),new YouTubeError('YouTube 503: backendError','backendError',503),new Error('fetch failed')])
    assert.deepEqual(scanFailure(error),{status:'error',retry:null,fails:true,warn:false});
});
test('scan state: a budget stop keeps the retry request, the first page or an unexpected failure clears it',()=>{
  assert.equal(streamDate('2026-12-04T16:00:01Z'),'2026-12-05');
  assert.equal(streamDate('2026-12-04T15:59:59Z'),'2026-12-04');
  // BudgetExceeded writes nothing after the fresh-scan reset, so retry_requested stays true.
  assert.deepEqual(freshScanState(3600,'gen'),{duration:3600,scan_generation:'gen',scan_count:0,scan_complete:false,scan_status:'incomplete',last_error:null});
  const now=new Date('2026-12-05T00:17:00Z');
  assert.deepEqual(pageScanState('next',100,true,now),{scan_cursor:'next',scan_count:100,scan_complete:false,scan_status:'incomplete',last_checked_at:now.toISOString(),retry_requested:false});
  assert.deepEqual(pageScanState(null,150,false,now),{scan_cursor:null,scan_count:150,scan_complete:true,scan_status:'ready',last_checked_at:now.toISOString()});
  // An unexpected first-page error stops the flag so a backfilled stream without a cursor is not failed again every day.
  const unexpected=failureState({status:'error',retry:null},'fetch failed',now);
  assert.equal(unexpected.retry_requested,false);assert.equal('scan_cursor' in unexpected,false);
  assert.deepEqual(failureState({status:'comments_disabled',retry:false},'off',now),{scan_status:'comments_disabled',last_error:'off',last_checked_at:now.toISOString(),scan_complete:false,retry_requested:false,scan_cursor:null});
});
test('a rejected comment cursor warns and queues an old stream for a fresh scan',()=>{
  const error=new YouTubeError('YouTube 400: invalidPageToken','invalidPageToken',400),now=new Date('2026-12-05T00:17:00Z');
  const stream={stream_date:'2025-01-01',scan_cursor:'expired',scan_count:1000,scan_generation:'old',scan_complete:false,retry_requested:false};
  const failure=scanFailure(error,stream.scan_cursor);
  assert.deepEqual(failure,{status:'error',retry:true,fails:false,warn:true});
  const queued={...stream,...failureState(failure,error.message,now)};
  assert.equal(queued.scan_cursor,null);assert.equal(queued.retry_requested,true);
  const restarted={...queued,...freshScanState(3600,'new')};
  assert.equal(restarted.scan_count,0);assert.equal(restarted.scan_generation,'new');assert.equal(restarted.retry_requested,true);
  assert.equal(pageScanState(null,50,true,now).retry_requested,false);
  assert.deepEqual(scanFailure(error,queued.scan_cursor),{status:'error',retry:null,fails:true,warn:false});
});
test('backfill keeps uploads from from-date up to, not including, activation and stops past from-date',()=>{
  const item=(videoId,at)=>({contentDetails:{videoId,videoPublishedAt:at}});
  const from=Date.parse('2025-01-01T00:00:00+08:00'),until=Date.parse('2026-12-02T03:00:00Z');
  const newer=[item('atActivate','2026-12-02T03:00:00Z'),item('inside0001','2026-06-01T12:00:00Z'),item('atFrom0001','2024-12-31T16:00:00Z')];
  assert.deepEqual(backfillPage(newer,from,until),{keep:[newer[1],newer[2]],done:false});
  const older=[item('inside0002','2025-03-01T12:00:00Z'),item('beforeFrom','2024-12-31T15:59:59Z')];
  assert.deepEqual(backfillPage(older,from,until),{keep:[older[0]],done:true});
  // Items without a publish time (scheduled streams) are neither kept nor end the walk.
  assert.deepEqual(backfillPage([item('scheduled1',undefined)],from,until),{keep:[],done:false});
});
test('each talent has its own singing-stream title rule; Shorts and premieres are excluded by length',()=>{
  const video=(channelId,title,{duration='PT1H30M',ended=true}={})=>({snippet:{channelId,title},contentDetails:{duration},liveStreamingDetails:ended?{actualEndTime:'2026-12-01T15:00:00Z'}:{}});
  const neun='UCFWD2vvDJqjimIzhjEvogNQ',meda='UC0HX1e5jJnhN5Xn0epV2wzA',culua='UCn1Zf28m6WbhMDjMjdIjOIA';
  assert.equal(isSingingStream(video(neun,'[ SINGING ] 神にちわ～ [ NEUN ]'),'neun'),true);
  assert.equal(isSingingStream(video(neun,'[SINGING] レツゴー'),'neun'),true);
  for(const title of ['LIVE999 ( piano ) = SINGING =','【 歌枠 / #karaoke 】残暑【 NEUN 】','【 #MELUNE1周年記念 】THX ≀ SINGING STREAM【 NEUN 】'])assert.equal(isSingingStream(video(neun,title),'neun'),true,title);
  assert.equal(isSingingStream(video(neun,'LIVE999 ( リズム天国 ) = GAMING ='),'neun'),false);
  assert.equal(isSingingStream(video(neun,'此処 / のあ - Cover【NEUN / RK Music】'),'neun'),false,'covers are not streams');
  assert.equal(isSingingStream(video(meda,'【#歌枠】れべるあ～っぷ！！！【MEDA / RK Music】'),'meda'),true);
  assert.equal(isSingingStream(video(meda,'【#色づく夜の歌枠リレー】染脳！【MEDA / RK Music】'),'meda'),true);
  assert.equal(isSingingStream(video(meda,'【生歌】#歌枠 切り抜き #Shorts',{duration:'PT58S'}),'meda'),false,'a Short is too short');
  assert.equal(isSingingStream(video(meda,'【#歌枠】予定',{ended:false}),'meda'),false,'not ended yet');
  assert.equal(isSingingStream(video(meda,'【#歌枠】ちょうど20分',{duration:'PT20M'}),'meda'),true);
  assert.equal(isSingingStream(video(meda,'【#歌枠】19分59秒',{duration:'PT19M59S'}),'meda'),false);
  assert.equal(isSingingStream(video(neun,'【#歌枠】'),'meda'),false,'another talent channel');
  assert.equal(isSingingStream(video(culua,'【歌枠】新曲出ました｜Culua′s PlayList 31【CULUA】'),'culua'),true);
  assert.equal(isSingingStream(video(culua,'[ SINGING ] x'),'culua'),false);
  assert.equal(isSingingStream(video(culua,'【歌枠】'),'unknown'),false);
});
test('viewer decorations around a title or artist do not become part of the song',()=>{
  const rows=text=>parseSetlist(text).map(s=>[s.name,s.artist]);
  assert.deepEqual(rows('0:00:56 ~ 0:04:34 飛翔 / V.W.P\n01:43 ~ 04:50 いらないもの / なとり\n0:21:46 #03  カタオモイ / Aimer\n0:01:41 ├01🎶  クイーンオブハート / 奏音69\n0:32:17 🎶God knows... / 涼宮ハルヒ(平野綾)'),
    [['飛翔','V.W.P'],['いらないもの','なとり'],['カタオモイ','Aimer'],['クイーンオブハート','奏音69'],['God knows...','涼宮ハルヒ(平野綾)']]);
  assert.deepEqual(rows('1:17:46 ダーリンダンス / かいりきベア   ( 1:17:17 )\n0:08:53 ローリンガール / wowaka  ( →09:47 )'),[['ダーリンダンス','かいりきベア'],['ローリンガール','wowaka']]);
  assert.deepEqual(rows('1:00 -ERROR / niki\n3:00 1/3の純情な感情 / SIAM SHADE\n4:00 #1 / X\n5:00 🎶 / Y'),
    [['-ERROR','niki'],['1/3の純情な感情','SIAM SHADE'],['#1','X'],['🎶','Y']]);
  assert.deepEqual(rows('2:00 #03 MC\n3:00 🎤 ED\n4:00 曲 / 歌手'),[['曲','歌手']],'a decorated talk line is still not a song');
  assert.deepEqual(rows('0:15 4:00 A.M. / 大貫妙子'),[['4:00 A.M.','大貫妙子']]);
  assert.deepEqual(parseDescriptionSetlist('0:15 01. 4:00 A.M. / 大貫妙子').map(s=>s.name),['4:00 A.M.'],'a title may start with a time');
  assert.deepEqual(parseDescriptionSetlist('00:32:17 01. 🎶God knows...／涼宮ハルヒ').map(s=>s.name),['God knows...']);
});
test('a refused YouTube project stops the run; a refusal tied to one video does not',()=>{
  for(const [reason,status] of [['quotaExceeded',403],['rateLimitExceeded',403],['rateLimitExceeded',429]])assert.equal(refusesProject(new YouTubeError(reason,reason,status)),true);
  for(const error of [new YouTubeError('x','commentsDisabled',403),new YouTubeError('x','forbidden',403),new YouTubeError('x','backendError',503),new Error('fetch failed')])assert.equal(refusesProject(error),false);
});
test('a key or tempo note in brackets is not part of the song; other brackets are',()=>{
  const rows=text=>parseSetlist(text).map(s=>[s.name,s.artist]);
  assert.deepEqual(rows('1:00 Engelslied (+6) / NEUN\n2:00 Engelslied (原キー) / NEUN\n3:00 Engelslied (BPM175) / NEUN\n4:00 糸 / 中島みゆき(−2key)\n5:00 天城越え / 石川さゆり(+1キー)'),
    [['Engelslied','NEUN'],['Engelslied','NEUN'],['Engelslied','NEUN'],['糸','中島みゆき'],['天城越え','石川さゆり']]);
  assert.deepEqual(rows('1:00 二息歩行(Reloaded) / DECO*27\n2:00 灰色と青( + 菅田将暉) / 米津玄師\n3:00 点描の唄(feat.井上苑子) / Mrs. GREEN APPLE').map(r=>r[0]),['二息歩行(Reloaded)','灰色と青( + 菅田将暉)','点描の唄(feat.井上苑子)']);
  assert.deepEqual(rows('1:00 Engelslied (+6) (BPM175) / NEUN'),[['Engelslied','NEUN']]);
  assert.deepEqual(parseDescriptionSetlist('00:01:00 01. Engelslied (-5)／NEUN\n00:02:00 02. 糸／中島みゆき(-3key)').map(s=>[s.name,s.artist]),[['Engelslied','NEUN'],['糸','中島みゆき']]);
});
