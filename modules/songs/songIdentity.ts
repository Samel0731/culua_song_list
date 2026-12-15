import { originalArchive } from '@/config/site.mjs';
import type { GroupedSong } from './dataProcessor';

import { songCredits } from './songCredits';

export const artistKey = (artist: string) => artist.normalize('NFKC').trim().replace(/\s+/g, ' ').toLowerCase();
const credits = new Map<string, Map<string, string>>();
for (const [title, canonical, ...aliases] of originalArchive ? songCredits : []) {
  const byArtist = credits.get(title) ?? new Map<string, string>();
  for (const credit of [canonical, ...aliases]) byArtist.set(artistKey(credit), canonical);
  credits.set(title, byArtist);
}

export function originalArtist(title: string, artist: string) {
  return credits.get(title)?.get(artistKey(artist)) ?? artist;
}

export const songKey = (song: GroupedSong) => JSON.stringify([song.songName, artistKey(originalArtist(song.songName, song.artist))]);

export function splitArtists(songs: GroupedSong[]): GroupedSong[] {
  return songs.flatMap(song => {
    const groups = new Map<string, GroupedSong>();
    for (const version of song.versions) {
      const artist = originalArtist(song.songName, version.artist?.trim() || song.artist);
      const key = artistKey(artist);
      const group: GroupedSong = groups.get(key) ?? { songName: song.songName, artist, versions: [] };
      group.versions.push(version);
      groups.set(key, group);
    }
    return [...groups.values()].sort((a, b) => a.artist.localeCompare(b.artist, 'ja'));
  });
}
