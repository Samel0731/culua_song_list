import { NextResponse } from 'next/server';
import { requireMember } from '@/data/supabase/supabaseServer';
import { apiError } from '@/modules/archive/api';
import { inspectQuality, packQuality, type QualityData } from '@/modules/archive/quality';
import { readAll } from '@/data/supabase/readAll';

export const dynamic = 'force-dynamic';
export async function GET() {
  try {
    const { db } = await requireMember();
    const columns = {
      streams: 'video_id,title,stream_date,talent_id,duration,scan_status,last_error,listed',
      candidates: 'id,video_id,position,name,artist,timestamp_seconds,end_seconds,status,reasons,version',
      performances: 'id,video_id,position,published,song_id,timestamp_seconds',
      songs: 'id,name,artist',
      aliases: 'id,song_id,name,artist',
      unavailable: 'id,raw_data,resolved_video_id',
    };
    const entries = await Promise.all(Object.entries(columns).map(async ([table, fields]) => [table, await readAll((start, end) => db.from(`archive_${table}`).select(fields).order(table === 'streams' ? 'video_id' : 'id').range(start, end))]));
    return NextResponse.json(packQuality(inspectQuality(Object.fromEntries(entries) as QualityData)), { headers: { 'Cache-Control': 'private, no-store' } });
  } catch (error) { return apiError(error); }
}
