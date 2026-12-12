// Hand-run: insert a talent's older singing streams as hidden rows (listed=false) for the daily
// worker to comment-scan with leftover quota. Usage: archive-backfill.mjs <talent-id> <from-date YYYY-MM-DD>
import { createClient } from '@supabase/supabase-js';
import { parseSetlist } from '../utils/archive/ingestion.mjs';
import { youtubeClient, isoDuration, BudgetExceeded } from '../utils/archive/youtube.mjs';
import { isSingingStream, streamDate, backfillPage } from '../utils/archive/worker.mjs';
import { talentById, minimumStreamSeconds } from '../utils/archive/talentRules.mjs';

const env=name=>{const value=process.env[name];if(!value){console.error(`Missing ${name}`);process.exit(1);}return value;};
const [talentId,fromDate]=process.argv.slice(2);
if(!talentById(talentId)||talentId==='culua'||!/^\d{4}-\d{2}-\d{2}$/.test(fromDate||'')){
  console.error('Usage: archive-backfill.mjs <talent-id other than culua, with a title rule> <from-date YYYY-MM-DD>');process.exit(1);
}
const db=createClient(env('NEXT_PUBLIC_SUPABASE_URL'),env('SUPABASE_SERVICE_ROLE_KEY'),{auth:{persistSession:false,autoRefreshToken:false}});
const yt=youtubeClient(env('YOUTUBE_API_KEY'),{maxUnits:200});
const result=async promise=>{const response=await promise;if(response.error)throw new Error(response.error.message);return response.data;};

const talent=(await result(db.from('archive_talents').select('id,channel_id,activation_at').eq('id',talentId)))[0];
if(!talent){console.error(`Unknown talent ${talentId}`);process.exit(1);}
const from=Date.parse(`${fromDate}T00:00:00+08:00`);
// Newer videos belong to the daily worker, which inserts them visible.
const until=talent.activation_at?Date.parse(talent.activation_at):Date.now();
const summary={inserted:0,skippedExisting:0,failedTitleRule:[],descriptionsWithSetlist:0,units:0};

try {
  const channels=await yt.get('channels',{part:'contentDetails',id:talent.channel_id});
  const uploads=channels.items?.[0]?.contentDetails?.relatedPlaylists?.uploads;
  if(!uploads)throw new Error(`${talentId} uploads playlist unavailable`);
  let cursor=null;
  do {
    const page=await yt.get('playlistItems',{part:'contentDetails',playlistId:uploads,maxResults:50,pageToken:cursor});
    const {keep:inWindow,done}=backfillPage(page.items,from,until);
    if(inWindow.length) {
      const videos=await yt.get('videos',{part:'snippet,contentDetails,liveStreamingDetails',id:inWindow.map(i=>i.contentDetails.videoId).join(',')});
      const kept=videos.items.filter(v=>isSingingStream(v,talent.id));
      for(const v of videos.items) if(!kept.includes(v)&&v.snippet?.channelId===talent.channel_id&&v.liveStreamingDetails?.actualEndTime&&isoDuration(v.contentDetails?.duration)>=minimumStreamSeconds)
        summary.failedTitleRule.push({video_id:v.id,date:streamDate(v.liveStreamingDetails.actualStartTime),title:v.snippet.title});
      const rows=kept.map(v=>({video_id:v.id,title:v.snippet.title,stream_date:streamDate(v.liveStreamingDetails.actualStartTime),duration:isoDuration(v.contentDetails.duration),
        channel_id:talent.channel_id,talent_id:talent.id,listed:false,retry_requested:true}));
      if(rows.length) {
        const inserted=await result(db.from('archive_streams').upsert(rows,{onConflict:'video_id',ignoreDuplicates:true}).select('video_id'));
        summary.inserted+=inserted.length;summary.skippedExisting+=rows.length-inserted.length;
        const insertedIds=new Set(inserted.map(r=>r.video_id));
        summary.descriptionsWithSetlist+=kept.filter(v=>insertedIds.has(v.id)&&parseSetlist(v.snippet.description||'').length>=2).length;
      }
    }
    cursor=done?null:page.nextPageToken||null;
  } while(cursor);
}catch(error){
  summary.units=yt.units;
  if(error instanceof BudgetExceeded){console.log(JSON.stringify({...summary,stopped:'budget; rerun is safe'}));process.exit(2);}
  console.log(JSON.stringify(summary));throw error;
}
summary.units=yt.units;
console.log(JSON.stringify(summary));
