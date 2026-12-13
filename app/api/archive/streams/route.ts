import { NextResponse } from 'next/server';
import { readPublicArchive } from '@/utils/archive/publicArchiveServer';

/** One stream's setlist. The list of streams comes with the songs from /api/archive/songs. */
export async function GET(request: Request) {
  const video = new URL(request.url).searchParams.get('video') || '';
  if (!/^[\w-]{11}$/.test(video)) return NextResponse.json({ error: 'Invalid video' }, { status: 400 });
  try {
    const { streams, stale, checkedAt } = await readPublicArchive();
    return NextResponse.json({ stream: streams.find(s => s.videoId === video) || null, stale, checkedAt }, { headers: { 'Cache-Control': 'no-store' } });
  } catch { return NextResponse.json({ error: 'Archive unavailable' }, { status: 503 }); }
}
