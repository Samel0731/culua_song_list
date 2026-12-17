import test from 'node:test';
import assert from 'node:assert/strict';
import {bestCommentSetlist,collectSetlist,needsBackfill,readVideos} from '../modules/archive/backfill.mjs';
import {YouTubeError} from '../integrations/youtube/youtube.mjs';

const now=new Date('2026-12-13T00:00:00Z');
const catalog=[{id:'lemon',name:'Lemon',artist:'米津玄師'}],options={catalog,aliases:[],generation:'gen',now};
const video=description=>({id:'PASTstream1',snippet:{description},contentDetails:{duration:'PT1H'}});
const comment=(id,author,text)=>({snippet:{topLevelComment:{id,snippet:{authorChannelId:{value:author},textOriginal:text}}}});
const client=pages=>{const calls=[];return {calls,get:async(resource,params)=>{calls.push([resource,params.pageToken]);const page=pages[calls.length-1];if(page instanceof Error)throw page;return page;}};};

test('a numbered description setlist is used without reading comments, and stays in review',async()=>{
  const yt=client([]);
  const {source,candidates,evidence,state}=await collectSetlist(yt,video('00:01:00 01. Lemon／米津玄師\n00:05:00 トーク\n00:09:00 02. 新しい曲／誰か\n01:00:00 03. 後の曲／誰か'),options);
  assert.equal(source,'description');assert.equal(yt.calls.length,0);assert.deepEqual(evidence,[]);
  const D='曲目與開始時間取自影片說明欄，未經確認',U='曲名或歌手尚未核准';
  assert.deepEqual(candidates,[
    {position:1,name:'Lemon',artist:'米津玄師',song_id:'lemon',timestamp_seconds:60,auto_publish:false,votes:[],reasons:[D]},
    {position:2,name:'新しい曲',artist:'誰か',song_id:null,timestamp_seconds:540,auto_publish:false,votes:[],reasons:[D,U]},
    {position:3,name:'後の曲',artist:'誰か',song_id:null,timestamp_seconds:3600,auto_publish:false,votes:[],reasons:[D,U,'時間超出影片或長度未知']}]);
  assert.equal(state.scan_status,'ready');assert.equal(state.scan_complete,false,'no comment was read');assert.equal(state.retry_requested,false);
});
test('comments are the fallback; two agreeing authors still never auto-publish a past stream',async()=>{
  const C='曲目與開始時間取自一則觀眾留言，未經確認',list='1:00 Lemon / 米津玄師\n10:00 Lemon / 米津玄師';
  const yt=client([{items:[comment('a','A',list),comment('x','X','nice')],nextPageToken:'p2'},{items:[comment('a','A',list),comment('b','B',list)]}]);
  const {source,candidates,evidence,state}=await collectSetlist(yt,video('ありがとう'),options);
  assert.equal(source,'comments');assert.deepEqual(yt.calls.map(c=>c[1]),[null,'p2']);
  assert.deepEqual(evidence.map(e=>e.comment_id),['a','b']);
  assert.deepEqual(candidates.map(c=>[c.song_id,c.reasons,c.auto_publish]),[['lemon',[C],false],['lemon',[C],false]]);
  assert.deepEqual([state.scan_count,state.scan_complete,state.scan_status,state.scan_cursor],[4,true,'ready',null]);
});
test('one comment is used: talk lines, decorations and other viewers rows do not become songs',()=>{
  const full='6:49 💖紅蓮華 / LiSA\n11:39 オープニングトーク\n15:52 2曲目:ロキ / みきとP\n15:52 重複 / だれか\n26:32 疲労の色が';
  assert.deepEqual(bestCommentSetlist(['11:40 開始】\n50:00 ロキ / みきとP',full]).map(s=>[s.number,s.timestamp_seconds,s.name,s.artist]),[[1,409,'紅蓮華','LiSA'],[2,952,'ロキ','みきとP']]);
  assert.deepEqual(bestCommentSetlist(['8:48 EMOVER FLOW\n18:50 CHEMISTREAM']).map(s=>s.name),['EMOVER FLOW','CHEMISTREAM'],'a list that names no artist at all is kept for review');
  assert.deepEqual(bestCommentSetlist(['0:06:17 0:02:33  01. ヘッドフォンアクター / じん feat.IA        |    [84.122]\n10:00 001. 閃光 / [Alexandros]\n20:00 よくばり / Ayase       [0:11:24 87.429]\n30:00 IRIS OUT / 米津玄師 33:16']).map(s=>[s.name,s.artist]),
    [['ヘッドフォンアクター','じん feat.IA'],['閃光','[Alexandros]'],['よくばり','Ayase'],['IRIS OUT','米津玄師']]);
  assert.deepEqual(bestCommentSetlist(['1:00 一言\n2:00 曲 / 歌手']),[],'a single song is not a setlist');
  assert.equal(bestCommentSetlist(['1:00 曲 / 歌手\n2:00 トーク','1:00 A\n2:00 B\n3:00 C']).length,3,'one named song does not beat a full list');
  assert.deepEqual(bestCommentSetlist(['1:00 1/3の純情な感情 / SIAM SHADE\n2:00 猫 / DISH//']).map(s=>[s.name,s.artist]),[['1/3の純情な感情','SIAM SHADE'],['猫','DISH//']]);
  assert.deepEqual(bestCommentSetlist([]),[]);
});
test('no setlist leaves the stream empty; comments switched off is recorded on that stream only',async()=>{
  const none=await collectSetlist(client([{items:[comment('a','A','great stream')]}]),video(''),options);
  assert.equal(none.source,'none');assert.deepEqual(none.candidates,[]);assert.equal(none.state.scan_status,'no_setlist');
  const off=await collectSetlist(client([new YouTubeError('YouTube 403: commentsDisabled','commentsDisabled',403)]),video(''),options);
  assert.equal(off.source,'comments_disabled');assert.equal(off.state.scan_status,'comments_disabled');assert.deepEqual(off.candidates,[]);
});
test('comment reading stops at 1,000 and a capped scan is not reported as having no setlist',async()=>{
  const page={items:Array.from({length:100},(_,i)=>comment(`c${i}`,'A','hi')),nextPageToken:'more'};
  const yt=client(Array(20).fill(page)),{state}=await collectSetlist(yt,video(''),options);
  assert.equal(yt.calls.length,10);assert.deepEqual([state.scan_count,state.scan_complete,state.scan_status,state.scan_cursor],[1000,false,'incomplete',null]);
});
test('quota and rate limits throw so the run stops instead of trying the next stream',async()=>{
  for(const [reason,status] of [['quotaExceeded',403],['rateLimitExceeded',403],['rateLimitExceeded',429]])
    await assert.rejects(collectSetlist(client([new YouTubeError(reason,reason,status)]),video(''),options),e=>e.reason===reason);
});
test('videos YouTube silently leaves out are asked for again, then reported',async()=>{
  const item=id=>({id}),yt=client([{items:[item('a')]},{items:[item('b')]},{items:[]}]);
  const {videos,missing}=await readVideos(yt,['a','b','gone']);
  assert.deepEqual(videos.map(v=>v.id),['a','b']);assert.deepEqual(missing,['gone']);assert.equal(yt.calls.length,3);
});
test('a rerun continues unfinished backfill rows and leaves every other stream alone',()=>{
  assert.equal(needsBackfill(undefined),true);
  assert.equal(needsBackfill({listed:false,last_checked_at:null}),true);
  assert.equal(needsBackfill({listed:false,last_checked_at:'2026-12-13'}),false);
  for(const listed of [true,null])assert.equal(needsBackfill({listed,last_checked_at:null}),false);
});
