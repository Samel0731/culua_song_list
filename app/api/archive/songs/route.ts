import { NextResponse } from 'next/server';
import { readPublicArchive } from '@/utils/archive/publicArchiveServer';
import { packSongs } from '@/utils/archive/packedSongs';

export const dynamic = 'force-dynamic';
export async function GET() {
  try {
    const { songs, streams, stale, checkedAt } = await readPublicArchive();
    const headers = new Headers({ 'Cache-Control': stale ? 'no-store' : 'public, max-age=0, must-revalidate' });
    if (!stale) { headers.set('Netlify-CDN-Cache-Control', 'public, s-maxage=60'); headers.set('Netlify-Cache-Tag', 'song-archive'); }
    return NextResponse.json({ ...packSongs(songs, streams), stale, checkedAt }, { headers });
  } catch { return NextResponse.json({ error: 'Archive unavailable' }, { status: 503, headers: { 'Cache-Control': 'no-store' } }); }
}
