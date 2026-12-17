import type { GroupedSong } from '@/modules/songs/dataProcessor';
import { videoId } from '@/modules/content/featuredWorks';
import { versionTalent } from '@/modules/talents/talentScope';

/** Songs with only the versions dated in the period, an ISO prefix such as 2026 or 2026-12; '' keeps everything. */
export function songsDuring(songs: GroupedSong[], period: string): GroupedSong[] {
  if (!period) return songs;
  return songs.flatMap(song => {
    const versions = song.versions.filter(v => v.date.startsWith(period));
    return versions.length ? [{ ...song, versions }] : [];
  });
}

export const timesSung = (song: GroupedSong, talent: string) => song.versions.filter(v => versionTalent(v) === talent).length;
export const latestBy = (song: GroupedSong, talent: string) => song.versions.filter(v => versionTalent(v) === talent).reduce((a, b) => b.date > a.date ? b : a);

/** Every month from the first to the last recorded performance, including months without any. */
export function monthsOf(songs: GroupedSong[]): string[] {
  const recorded = songs.flatMap(s => s.versions.map(v => v.date.slice(0, 7))).filter(m => /^\d{4}-\d{2}$/.test(m)).sort();
  const months: string[] = [];
  for (let month = recorded[0]; month && month <= recorded[recorded.length - 1];) {
    months.push(month);
    const [y, m] = month.split('-').map(Number);
    month = m === 12 ? `${y + 1}-01` : `${y}-${String(m + 1).padStart(2, '0')}`;
  }
  return months;
}

/** Mean songs per stream; videos with one or two songs are left out because they are mostly MVs and Shorts. */
export function songsPerStream(songs: GroupedSong[], talent: string): { streams: number; average: number } {
  const counts = new Map<string, number>();
  for (const v of songs.flatMap(s => s.versions)) {
    if (versionTalent(v) !== talent) continue;
    const key = videoId(v.streamUrl) || v.streamUrl;
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  const sizes = [...counts.values()].filter(n => n > 2);
  return { streams: sizes.length, average: sizes.length ? sizes.reduce((a, b) => a + b) / sizes.length : 0 };
}

export type ArtistRow = { name: string; songs: GroupedSong[]; counts: number[] };

/** Original artists with the number of different songs each of the given talents sang, most songs first. */
export function artistRows(songs: GroupedSong[], names: string[]): ArtistRow[] {
  const rows = new Map<string, ArtistRow>();
  for (const song of songs) {
    const row = rows.get(song.artist) ?? { name: song.artist, songs: [], counts: names.map(() => 0) };
    row.songs.push(song);
    names.forEach((name, i) => { if (timesSung(song, name)) row.counts[i]++; });
    rows.set(song.artist, row);
  }
  return [...rows.values()].sort((a, b) => b.songs.length - a.songs.length || a.name.localeCompare(b.name, 'ja'));
}
