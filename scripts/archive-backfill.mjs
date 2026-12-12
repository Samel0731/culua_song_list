// Hand-run: collect a talent's past singing streams as hidden rows (listed=false) with review-only songs, from YouTube
// descriptions and comments through the official API. Usage: archive-backfill.mjs <talent-id> <from-date YYYY-MM-DD> [--preview]
// --preview needs only YOUTUBE_API_KEY, never opens the database and writes artifacts/backfill/<talent>.json.
// Exit code 2: the request budget or YouTube's quota ran out; run it again later to continue.
import { randomUUID } from 'node:crypto';
import fs from 'node:fs';
import { createClient } from '@supabase/supabase-js';
import { collectSetlist, needsBackfill, readVideos } from '../utils/archive/backfill.mjs';
import { youtubeClient, isoDuration, BudgetExceeded, YouTubeError } from '../utils/archive/youtube.mjs';
import { isSingingStream, streamDate, backfillPage } from '../utils/archive/worker.mjs';
import { talentById, minimumStreamSeconds } from '../utils/archive/talentRules.mjs';

const env=name=>{const value=process.env[name];if(!value){console.error(`Missing ${name}`);process.exit(1);}return value;};
const preview=process.argv.includes('--preview');
const [talentId,fromDate,...unknown]=process.argv.slice(2).filter(a=>a!=='--preview');
const rule=talentById(talentId);
if(unknown.length||!rule||talentId==='culua'||!/^\d{4}-\d{2}-\d{2}$/.test(fromDate||'')){
  console.error('Usage: archive-backfill.mjs <talent-id other than culua, with a title rule> <from-date YYYY-MM-DD> [--preview]');process.exit(1);
}
const yt=youtubeClient(env('YOUTUBE_API_KEY'));
const db=preview?null:createClient(env('NEXT_PUBLIC_SUPABASE_URL'),env('SUPABASE_SERVICE_ROLE_KEY'),{auth:{persistSession:false,autoRefreshToken:false},
  global:{fetch:(url,init)=>fetch(url,{...init,signal:AbortSignal.timeout(30000)})}});
const result=async promise=>{const response=await promise;if(response.error)throw new Error(response.error.message);return response.data;};
async function all(table) {
  const rows=[];
  for(let offset=0;;offset+=1000) {const page=await result(db.from(table).select('*').order('id').range(offset,offset+999));rows.push(...page);if(page.length<1000)return rows;}
}

const talent=preview?{id:talentId,channel_id:rule.channelId}:(await result(db.from('archive_talents').select('id,channel_id,activation_at').eq('id',talentId)))[0];
if(!talent){console.error(`Unknown talent ${talentId}`);process.exit(1);}
const [catalog,aliases]=preview?[[],[]]:await Promise.all([all('archive_songs'),all('archive_aliases')]);
const from=Date.parse(`${fromDate}T00:00:00+08:00`);
// Newer videos belong to the daily worker, which inserts them visible.
const until=talent.activation_at?Date.parse(talent.activation_at):Date.now();
const summary={talent:talent.id,preview,streams:0,skippedExisting:0,songs:0,sources:{description:0,comments:0,none:0,comments_disabled:0,error:0},units:0},failedTitleRule=[],missingVideos=[],details=[];

async function save(video,{evidence,candidates,state}) {
  await result(db.from('archive_streams').upsert({video_id:video.id,title:video.snippet.title,stream_date:streamDate(video.liveStreamingDetails.actualStartTime),duration:state.duration,
    channel_id:talent.channel_id,talent_id:talent.id,listed:false,retry_requested:false},{onConflict:'video_id',ignoreDuplicates:true}));
  // Someone may have added this stream since the list was read; their row is not ours to fill.
  const [row]=await result(db.from('archive_streams').select('listed,last_checked_at').eq('video_id',video.id));
  if(!needsBackfill(row))return false;
  if(evidence.length)await result(db.from('archive_evidence').upsert(evidence,{onConflict:'video_id,comment_id'}));
  if(candidates.length)await result(db.rpc('archive_apply_scan',{vid:video.id,candidates}));
  // last_checked_at marks the stream finished, so it is written last: needsBackfill picks up anything before it.
  await result(db.from('archive_streams').update(state).eq('video_id',video.id).eq('listed',false).eq('retry_requested',false).is('last_checked_at',null));
  return true;
}

let stopped=null;
const problems=[];
try {
  const channels=await yt.get('channels',{part:'contentDetails',id:talent.channel_id});
  const uploads=channels.items?.[0]?.contentDetails?.relatedPlaylists?.uploads;
  if(!uploads)throw new Error(`${talentId} uploads playlist unavailable`);
  let cursor=null,walked=0;
  do {
    const page=await yt.get('playlistItems',{part:'contentDetails',playlistId:uploads,maxResults:50,pageToken:cursor});
    walked+=page.items.length;
    const {keep:inWindow,done}=backfillPage(page.items,from,until);
    if(inWindow.length) {
      const {videos,missing}=await readVideos(yt,inWindow.map(i=>i.contentDetails.videoId));
      missingVideos.push(...missing);
      const kept=videos.filter(v=>isSingingStream(v,talent.id));
      for(const v of videos) if(!kept.includes(v)&&v.snippet?.channelId===talent.channel_id&&v.liveStreamingDetails?.actualEndTime&&isoDuration(v.contentDetails?.duration)>=minimumStreamSeconds)
        failedTitleRule.push({video_id:v.id,date:streamDate(v.liveStreamingDetails.actualStartTime),title:v.snippet.title});
      const existing=new Map(preview||!kept.length?[]:(await result(db.from('archive_streams').select('video_id,listed,last_checked_at').in('video_id',kept.map(v=>v.id)))).map(s=>[s.video_id,s]));
      for(const video of kept) {
        if(!needsBackfill(existing.get(video.id))){summary.skippedExisting++;continue;}
        const collected=await collectSetlist(yt,video,{catalog,aliases,generation:randomUUID(),now:new Date()});
        if(!preview&&!await save(video,collected)){summary.skippedExisting++;continue;}
        summary.streams++;summary.songs+=collected.candidates.length;summary.sources[collected.source]++;
        details.push({video_id:video.id,date:streamDate(video.liveStreamingDetails.actualStartTime),title:video.snippet.title,source:collected.source,
          songs:collected.candidates.map(c=>[c.position,c.timestamp_seconds,c.name,c.artist]),
          ...(collected.source==='description'?{}:{description:(video.snippet.description||'').slice(0,1500)})});
      }
    }
    if(!done&&!page.nextPageToken&&walked<page.pageInfo.totalResults)problems.push(`playlist returned ${walked} of ${page.pageInfo.totalResults} uploads`);
    cursor=done?null:page.nextPageToken||null;
  } while(cursor);
  if(missingVideos.length)problems.push(`${missingVideos.length} videos were not returned`);
  // Incomplete lists must not look like a finished run; the same command fills the gap.
  if(problems.length)process.exitCode=1;
}catch(error){
  // YouTube refused the whole project, not one video: stop at once instead of asking for the next stream.
  if(!(error instanceof BudgetExceeded)&&!(error instanceof YouTubeError&&[403,429].includes(error.status)))throw error;
  stopped=error.message;process.exitCode=2;
}finally{
  summary.units=yt.units;
  fs.mkdirSync('artifacts/backfill',{recursive:true});
  fs.writeFileSync(`artifacts/backfill/${talent.id}.json`,JSON.stringify({...summary,stopped,problems,missingVideos,failedTitleRule,details},null,1));
  console.log(JSON.stringify({...summary,failedTitleRule:failedTitleRule.length,problems,stopped}));
}
