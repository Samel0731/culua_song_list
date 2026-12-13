import { NextResponse } from 'next/server';
import { readPublicArchive } from '@/utils/archive/publicArchiveServer';
import { packSongs } from '@/utils/archive/packedSongs';

export const dynamic = 'force-dynamic';
export async function GET() {
  try {
    const { songs, streams, stale, checkedAt } = await readPublicArchive();
    return NextResponse.json({ ...packSongs(songs, streams), stale, checkedAt }, { headers: { 'Cache-Control': 'no-store' } });
  } catch { return NextResponse.json({ error: 'Archive unavailable' }, { status: 503, headers: { 'Cache-Control': 'no-store' } }); }
}
