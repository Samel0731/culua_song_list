import { primary } from '@/config/site.mjs';
import type { GroupedSong } from '@/modules/songs/dataProcessor';
import { streamsFromSongs } from '@/data/songs/publicStreams';
import { packSongs, type PackedSongs } from '@/data/songs/packedSongs';
import { searchSongs } from '@/shared/searchText';
import { songsBy, versionTalent } from '@/modules/talents/talentScope';

export const firstPage = 20;
const latest = (song: GroupedSong) => song.versions[0]?.date || '';
export const songSorts = {
  // The name settles ties, so the preview and the whole list start with the same rows.
  count: (a: GroupedSong, b: GroupedSong) => b.versions.length - a.versions.length || (a.songName < b.songName ? -1 : 1),
  last: (a: GroupedSong, b: GroupedSong) => latest(b).localeCompare(latest(a)),
  name: (a: GroupedSong, b: GroupedSong) => a.songName.localeCompare(b.songName, 'ja'),
};
export const singersText = (songs: GroupedSong[], talent: string) => talent !== 'all' ? talent : [...new Set(songs.flatMap(s => s.versions.map(versionTalent)))].join('・') || primary.name;

/** The first rows of the song finder, rendered by the server while the whole list is still loading in the browser. */
export type SongPreview = { first: PackedSongs; total: number; found: number; singers: string };
export function songPreview(everySong: GroupedSong[], query: string, talent: string): SongPreview {
  const songs = songsBy(everySong, talent);
  const { items } = searchSongs([...songs].sort(songSorts.count), query);
  const first = items.slice(0, firstPage);
  return { first: packSongs(first, streamsFromSongs(first)), total: songs.length, found: items.length, singers: singersText(everySong, talent) };
}
