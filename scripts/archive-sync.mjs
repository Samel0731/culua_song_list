import { randomUUID } from 'node:crypto';
import { createClient } from '@supabase/supabase-js';
import { reconcileSetlists } from '../modules/archive/ingestion.mjs';
import { youtubeClient, isoDuration, BudgetExceeded, YouTubeError } from '../integrations/youtube/youtube.mjs';
import { cleanupUploads } from '../data/supabase/storage.mjs';
import { checkStreamVideo, commentEvidence, isSingingStream, refusesProject, scanFailure, streamDate, freshScanState, pageScanState, failureState } from '../modules/archive/worker.mjs';
import { talentById } from '../modules/talents/talentRules.mjs';

const env=name=>{const value=process.env[name];if(!value)throw new Error(`Missing ${name}`);return value;};
const db=createClient(env('NEXT_PUBLIC_SUPABASE_URL'),env('SUPABASE_SERVICE_ROLE_KEY'),{auth:{persistSession:false,autoRefreshToken:false},
  // Supabase retries a read that fails with TimeoutError three more times; AbortError ends it at the first limit.
  global:{fetch:(url,init)=>fetch(url,{...init,signal:AbortSignal.timeout(30000)}).catch(error=>{throw error.name==='TimeoutError'?new DOMException(error.message,'AbortError'):error;})}});
const yt=youtubeClient(env('YOUTUBE_API_KEY'),{maxMs:570000});
const result=async promise=>{const response=await promise;if(response.error)throw new Error(response.error.message);return response.data;};
// Pages need a stable unique order, or rows can be skipped between them.
async function all(table,configure=q=>q.order('id')) {
  const rows=[];
  for(let offset=0;;offset+=1000) {const page=await result(configure(db.from(table).select('*')).range(offset,offset+999));rows.push(...page);if(page.length<1000)return rows;}
}
const jobKey=process.env.ARCHIVE_JOB_KEY||`daily:${new Date().toISOString().slice(0,10)}`;
const job=await result(db.rpc('archive_job_claim',{key:jobKey}));
if(!job){console.log('Already completed or another worker holds the lease');process.exit(0);}
const errors=[], warnings=[], stats={discovered:0,scanned:0,published:0,deferred:0}, discoveredBy={};

// Each collected talent keeps its own channel, cursor and activation time in archive_talents.
async function discover(talent) {
  const channels=await yt.get('channels',{part:'contentDetails',id:talent.channel_id});
  const uploads=channels.items?.[0]?.contentDetails?.relatedPlaylists?.uploads;
  if(!uploads)throw new Error(`${talent.name} uploads playlist unavailable`);
  let cursor=talent.discovery_cursor,done=false;
  while(!done) {
    let page;
    try{page=await yt.get('playlistItems',{part:'contentDetails',playlistId:uploads,maxResults:50,pageToken:cursor});}
    catch(error){
      // YouTube would reject the same saved marker every day; without it the next run starts from the top.
      if(cursor&&error instanceof YouTubeError&&error.status===400)await result(db.from('archive_talents').update({discovery_cursor:null}).eq('id',talent.id));
      throw error;
    }
    const recent=page.items.filter(i=>Date.parse(i.contentDetails.videoPublishedAt)>=Date.parse(talent.activation_at));
    if(recent.length) {
      const videos=await yt.get('videos',{part:'snippet,contentDetails,liveStreamingDetails',id:recent.map(i=>i.contentDetails.videoId).join(',')});
      const rows=videos.items.filter(v=>isSingingStream(v,talent.id))
        .map(v=>({video_id:v.id,title:v.snippet.title,stream_date:streamDate(v.liveStreamingDetails.actualStartTime),duration:isoDuration(v.contentDetails.duration),channel_id:talent.channel_id,talent_id:talent.id}));
      if(rows.length){await result(db.from('archive_streams').upsert(rows,{onConflict:'video_id',ignoreDuplicates:true}));stats.discovered+=rows.length;discoveredBy[talent.id]=(discoveredBy[talent.id]||0)+rows.length;}
    }
    done=!page.nextPageToken || recent.length<page.items.length;
    cursor=done?null:page.nextPageToken;
    await result(db.from('archive_talents').update({discovery_cursor:cursor,discovery_complete:done}).eq('id',talent.id));
  }
}

async function scan(stream,catalog,aliases,channels) {
  let cursor=stream.scan_cursor,count=stream.scan_count,generation=stream.scan_generation,clearRetry=false;
  if(!cursor) {
    clearRetry=true;
    const videos=await yt.get('videos',{part:'snippet,contentDetails,liveStreamingDetails',id:stream.video_id});
    const video=videos.items?.[0];
    checkStreamVideo(video,stream.channel_id||channels.get(stream.talent_id));
    stream.duration=isoDuration(video.contentDetails.duration);count=0;generation=randomUUID();
    await result(db.from('archive_streams').update(freshScanState(stream.duration,generation)).eq('video_id',stream.video_id));
  }
  while(count<1000) {
    const page=await yt.get('commentThreads',{part:'snippet',videoId:stream.video_id,maxResults:100,textFormat:'plainText',order:'time',pageToken:cursor});
    const evidence=commentEvidence(page.items,stream.video_id,generation,new Date());
    if(evidence.length)await result(db.from('archive_evidence').upsert(evidence,{onConflict:'video_id,comment_id'}));
    count+=page.items.length;cursor=stream.scan_cursor=page.nextPageToken||null;
    const complete=!cursor;
    await result(db.from('archive_streams').update(pageScanState(cursor,count,clearRetry,new Date())).eq('video_id',stream.video_id));
    clearRetry=false;
    if(complete||count>=1000) {
      const stored=await all('archive_evidence',q=>q.eq('video_id',stream.video_id).eq('kind','youtube').eq('scan_generation',generation).order('id'));
      const candidates=reconcileSetlists(stored.filter(c=>c.raw_text&&c.author_id).map(c=>({id:c.comment_id,author_id:c.author_id,text:c.raw_text})),catalog,aliases,stream.duration,complete);
      stats.published+=await result(db.rpc('archive_apply_scan',{vid:stream.video_id,candidates}));
      await result(db.from('archive_streams').update({scan_status:complete?(candidates.length?'ready':'no_setlist'):'incomplete',retry_requested:false}).eq('video_id',stream.video_id));
      stats.scanned++;return;
    }
  }
}

try {
  await result(db.rpc('archive_expire_evidence'));
  const [talents,catalog,aliases]=await Promise.all([all('archive_talents'),all('archive_songs'),all('archive_aliases')]);
  const channels=new Map(talents.map(t=>[t.id,t.channel_id]));
  let refused=false;
  for(const talent of talents.filter(t=>t.activation_at)) {
    if(!talentById(talent.id)){warnings.push(`${talent.id}: no title rule for this talent`);continue;}
    try{await discover(talent);}
    catch(error){if(error instanceof BudgetExceeded){stats.deferred++;break;}errors.push(`discovery ${talent.id}: ${error.message}`);refused=refusesProject(error);if(refused)break;}
  }
  const cutoff=new Date(Date.now()-14*86400000).toISOString().slice(0,10);
  const streams=await all('archive_streams',q=>q.or(`retry_requested.eq.true,stream_date.gte.${cutoff},scan_cursor.not.is.null`).order('listed',{ascending:false,nullsFirst:true}).order('last_checked_at',{ascending:true,nullsFirst:true}).order('video_id'));
  for(const stream of streams) {
    if(refused){stats.deferred++;break;}
    // A capped 1,000-comment scan remains review-only until a fresh scan is requested.
    if(stream.scan_count>=1000 && !stream.retry_requested && !stream.scan_complete)continue;
    try{yt.check();await scan(stream,catalog,aliases,channels);}
    catch(error){
      if(error instanceof BudgetExceeded){stats.deferred++;break;}
      if(refusesProject(error)){stats.deferred++;errors.push(`${stream.video_id}: ${error.message}`);break;}
      const failure=scanFailure(error,stream.scan_cursor);
      await result(db.from('archive_streams').update(failureState(failure,error.message,new Date())).eq('video_id',stream.video_id));
      if(failure.fails)errors.push(`${stream.video_id}: ${error.message}`);
      else if(failure.warn)warnings.push(`${stream.video_id}: ${error.message}`);
    }
  }
  try{await cleanupUploads(db,yt.check);}catch(error){if(error instanceof BudgetExceeded)stats.deferred++;else errors.push(`storage cleanup: ${error.message}`);}
  // The data is already saved, so a website that does not answer is a warning on the job, not a failed import.
  if(stats.scanned && process.env.ARCHIVE_SITE_URL && process.env.ARCHIVE_REVALIDATE_SECRET) {
    try {
      const url=new URL('/api/archive/revalidate',process.env.ARCHIVE_SITE_URL);
      const response=await fetch(url,{method:'POST',headers:{Authorization:`Bearer ${process.env.ARCHIVE_REVALIDATE_SECRET}`},signal:AbortSignal.timeout(15000)});
      if(!response.ok)throw new Error(`HTTP ${response.status}`);
    }catch(error){warnings.push(`${error.message}: 資料已儲存，但網站沒有回應更新通知；約 1 小時內會自行更新`);}
  }
  await result(db.from('archive_jobs').update({status:errors.length?'error':'success',finished_at:new Date().toISOString(),details:{...stats,discoveredBy,units:yt.units,errors,warnings}}).eq('id',job));
  console.log(JSON.stringify({...stats,discoveredBy,units:yt.units,errors,warnings}));
  if(errors.length)process.exitCode=1;
}catch(error){
  await result(db.from('archive_jobs').update({status:'error',finished_at:new Date().toISOString(),details:{error:error.message,units:yt.units}}).eq('id',job));
  throw error;
}
