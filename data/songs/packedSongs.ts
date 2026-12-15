import type { GroupedSong, SongVersion } from '@/modules/songs/dataProcessor';
import { videoId } from '@/modules/content/featuredWorks';

export type StreamSummary = { videoId: string; title: string; date: string; talent: string; count: number; duration?: number | null };
/** Stream index, start in seconds, song link when it is not the usual timestamped one, artist when it differs from the song's, position when another song starts at the same second. */
export type PackedVersion = [number, number, (string | null)?, (string | null)?, number?];
export type PackedSongs = { streams: StreamSummary[]; songs: [string, string, PackedVersion[]][] };

const watchUrl = (id: string) => `https://www.youtube.com/watch?v=${id}`;
const usualLink = (id: string, seconds: number) => watchUrl(id) + (seconds ? `&t=${seconds}s` : '');
const pad = (n: number) => String(n).padStart(2, '0');
export const timestampText = (seconds: number) => `${Math.floor(seconds / 3600)}:${pad(Math.floor(seconds / 60) % 60)}:${pad(seconds % 60)}`;

/** Each stream's title, date, URL and talent are sent once; performances of a stream missing from the list cannot be sent. */
export function packSongs(songs: GroupedSong[], streams: StreamSummary[]): PackedSongs {
  const position = new Map(streams.map((s, i) => [s.videoId, i]));
  return {
    streams: streams.map(({ videoId: id, title, date, talent, count, duration }) => ({ videoId: id, title, date, talent, count, ...(duration ? { duration } : {}) })),
    songs: songs.map(song => [song.songName, song.artist, song.versions.flatMap((v): PackedVersion[] => {
      const id = videoId(v.streamUrl), stream = position.get(id);
      if (stream === undefined) return [];
      const link = v.songLink === usualLink(id, v.timestampSeconds) ? null : v.songLink;
      const artist = v.artist && v.artist !== song.artist ? v.artist : undefined;
      if (v.position !== undefined) return [[stream, v.timestampSeconds, link, artist ?? null, v.position]];
      return [artist ? [stream, v.timestampSeconds, link, artist] : link === null ? [stream, v.timestampSeconds] : [stream, v.timestampSeconds, link]];
    })]),
  };
}

export function unpackSongs({ streams, songs }: PackedSongs): GroupedSong[] {
  return songs.map(([songName, artist, versions]) => ({ songName, artist, versions: versions.map(([index, seconds, link, versionArtist, position]): SongVersion => {
    const { videoId: id, title, date, talent } = streams[index];
    return {
      artist: versionArtist ?? artist, talent, date, streamUrl: watchUrl(id), streamTitle: title,
      timestamp: timestampText(seconds), timestampSeconds: seconds,
      songLink: link ?? usualLink(id, seconds),
      ...(position === undefined ? {} : { position }),
    };
  }) }));
}
