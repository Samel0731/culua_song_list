import type { GroupedSong, SongVersion } from '@/modules/songs/dataProcessor';
import { timestampText } from './packedSongs';
import { primary } from '../../config/site.mjs';
import { talentById } from './talentRules.mjs';
import { versionTalent } from '@/utils/talentScope';

export type PublicPerformance = { id: string; position: number; name: string; artist: string; version: SongVersion };
export type PublicStream = { videoId: string; title: string; date: string; talent: string; count: number; duration?: number | null; songs: PublicPerformance[] };
export type PublicArchive = { streams: PublicStream[]; songs: GroupedSong[]; stale: boolean; checkedAt: string | null };

// Explicit projection: never serialize database rows or private operational fields.
export function projectStreams(streams: { video_id: string; title: string; stream_date: string; talent_id?: string; listed?: boolean | null; duration?: number | null }[], performances: { id: string; video_id: string; position: number; song_id: string; timestamp_seconds: number; song_link: string; published: boolean }[], songs: { id: string; name: string; artist: string }[]): PublicStream[] {
  const bySong = new Map(songs.map(s => [s.id, s]));
  const byStream = new Map<string, typeof performances>();
  for (const p of performances) if (p.published) {
    const rows = byStream.get(p.video_id) || [];
    rows.push(p); byStream.set(p.video_id, rows);
  }
  return streams.flatMap(s => {
    const talent = talentById(s.talent_id || primary.id)?.name || primary.name;
    const starts = (byStream.get(s.video_id) || []).map(p => p.timestamp_seconds);
    const tied = (seconds: number) => starts.indexOf(seconds) !== starts.lastIndexOf(seconds);
    const published = (byStream.get(s.video_id) || []).sort((a, b) => a.position - b.position || a.id.localeCompare(b.id)).flatMap(p => {
      const song = bySong.get(p.song_id);
      if (!song) return [];
      return [{ id: p.id, position: p.position, name: song.name, artist: song.artist, version: { artist: song.artist, talent, date: s.stream_date, streamUrl: `https://www.youtube.com/watch?v=${s.video_id}`, streamTitle: s.title, timestamp: timestampText(p.timestamp_seconds), timestampSeconds: p.timestamp_seconds, songLink: p.song_link, ...(tied(p.timestamp_seconds) ? { position: p.position } : {}) } }];
    });
    // A backfilled stream appears only once it has a published song.
    if (s.listed === false && !published.length) return [];
    return [{ videoId: s.video_id, title: s.title, date: s.stream_date, talent, count: published.length, duration: s.duration ?? null, songs: published }];
  }).sort((a, b) => b.date.localeCompare(a.date) || a.videoId.localeCompare(b.videoId));
}

/** Video length in seconds; when it is unknown or ends before the last song, the last song is given five minutes. */
export const streamLength = (duration: number | null | undefined, lastSong: number) => duration && duration > lastSong ? duration : lastSong + 300;

/** Groups every performance by song name, in the same order as the database snapshot that the pages render. */
export function songsFromStreams(streams: PublicStream[]): GroupedSong[] {
  const grouped = new Map<string, { artists: Set<string>; versions: SongVersion[] }>();
  for (const stream of streams) for (const p of stream.songs) {
    const song = grouped.get(p.name) || { artists: new Set<string>(), versions: [] };
    song.artists.add(p.artist); song.versions.push(p.version); grouped.set(p.name, song);
  }
  return [...grouped].map(([songName, { artists, versions }]) => ({ songName, artist: [...artists].sort().join(' / '), versions })).sort((a, b) => a.songName < b.songName ? -1 : 1);
}

export function streamsFromSongs(songs: GroupedSong[]): PublicStream[] {
  const streams = new Map<string, PublicStream>();
  for (const song of songs) for (const v of song.versions) {
    let id: string | null = null;
    try { const u = new URL(v.streamUrl); id = u.searchParams.get('v') || u.pathname.split('/').at(-1) || null; } catch { continue; }
    if (!id) continue;
    const s = streams.get(id) || { videoId: id, title: v.streamTitle, date: v.date, talent: versionTalent(v), count: 0, songs: [] };
    s.songs.push({ id: `${id}:${s.count++}`, position: 0, name: song.songName, artist: v.artist || song.artist, version: v });
    streams.set(id, s);
  }
  return [...streams.values()].map(s => ({ ...s, songs: s.songs.sort((a, b) => a.version.timestampSeconds - b.version.timestampSeconds || (a.version.position ?? 0) - (b.version.position ?? 0)).map((p, i) => ({ ...p, position: i + 1 })) })).sort((a, b) => b.date.localeCompare(a.date) || a.videoId.localeCompare(b.videoId));
}
