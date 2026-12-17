import { splitArtists } from '@/modules/songs/songIdentity';
import 'server-only';
import { serviceClient } from '../supabase/supabaseServer';
import { compressedCache } from '../cache/compressedCache';
import { readAll } from '../supabase/readAll';
import { projectStreams, songsFromStreams, streamsFromSongs, type PublicArchive } from './publicStreams';
import { fetchArchiveSnapshot } from '@/data/songs/fetchSongsServer';
import type { Stream, Performance, Song } from '../../modules/archive/types';
import { archiveSource } from '../source.mjs';

const source = archiveSource(process.env);
const readRows = compressedCache(async () => {
  const db = serviceClient();
  const [streams, performances, songs] = await Promise.all([
    readAll<Pick<Stream, 'video_id' | 'title' | 'stream_date' | 'talent_id' | 'listed' | 'duration'>>((a, b) => db.from('archive_streams').select('video_id,title,stream_date,talent_id,listed,duration').order('video_id').range(a, b)),
    readAll<Omit<Performance, 'version'>>((a, b) => db.from('archive_performances').select('id,video_id,position,song_id,timestamp_seconds,song_link,published').eq('published', true).order('id').range(a, b)),
    readAll<Pick<Song, 'id' | 'name' | 'artist'>>((a, b) => db.from('archive_songs').select('id,name,artist').order('id').range(a, b)),
  ]);
  return { streams, performances, songs, checkedAt: new Date().toISOString() };
}, 'public-stream-source-rows-v7:'+source.key);

async function read(): Promise<PublicArchive> {
  // A public-only deployment can read the snapshot but cannot query the service tables.
  if (source.kind !== 'supabase' || !process.env.SUPABASE_SERVICE_ROLE_KEY) {
    const snapshot = await fetchArchiveSnapshot();
    return { streams: streamsFromSongs(snapshot.songs), songs: snapshot.songs, stale: true, checkedAt: null };
  }
  const { streams, performances, songs, checkedAt } = await readRows();
  const result = projectStreams(streams, performances, songs);
  return { streams: result, songs: splitArtists(songsFromStreams(result)), stale: false, checkedAt };
}

export async function readPublicArchive(): Promise<PublicArchive> {
  try { return await read(); }
  catch (error) {
    console.error('Public archive read failed; serving the last saved list:', error);
    const snapshot = await fetchArchiveSnapshot();
    return { streams: streamsFromSongs(snapshot.songs), songs: snapshot.songs, stale: true, checkedAt: null };
  }
}
