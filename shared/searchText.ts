import Fuse from 'fuse.js';

/**
 * Folds text so fans can type it the way they remember it:
 * full/half width (NFKC), case, katakana vs hiragana, spaces and punctuation.
 * Kanji readings are not inferred.
 */
export function foldText(text: string): string {
  return text
    .normalize('NFKC')
    .toLowerCase()
    .replace(/[ァ-ヶ]/g, ch => String.fromCharCode(ch.charCodeAt(0) - 0x60))
    .replace(/[\s\p{P}\p{S}]/gu, '');
}

/** Every whitespace-separated word of the query appears somewhere in the fields. */
export function matchesText(query: string, ...fields: (string | undefined)[]): boolean {
  const words = query.split(/\s+/).map(foldText).filter(Boolean);
  if (!words.length) return !query.trim() || fields.some(f => f?.toLowerCase().includes(query.trim().toLowerCase()));
  const haystack = fields.map(f => foldText(f || '')).join('\n');
  return words.every(word => haystack.includes(word));
}

type Searchable = { songName: string; artist: string; versions?: { artist?: string }[] };
/** The song's artist and every artist credited on its performances. */
const credits = (song: Searchable) => [...new Set([song.artist, ...(song.versions ?? []).map(v => v.artist || '')])];

export type SongSearch<T> = { items: T[]; approximate: boolean };

/**
 * Exact (folded) matches ranked whole title, whole artist, title prefix, artist prefix, then any
 * other hit; ties keep the
 * caller's order. Only when nothing matches exactly are typo-tolerant results returned, marked
 * approximate so the page can say so.
 */
export function searchSongs<T extends Searchable>(songs: T[], query: string): SongSearch<T> {
  if (!query.trim()) return { items: songs, approximate: false };
  const whole = foldText(query);
  const rank = (song: T) => {
    const name = foldText(song.songName), artist = foldText(song.artist);
    if (!whole) return 5;
    if (name === whole) return 0;
    if (artist === whole) return 1;
    if (name.startsWith(whole)) return 2;
    if (artist.startsWith(whole)) return 3;
    if (name.includes(whole)) return 4;
    return 5;
  };
  const exact = songs
    .map((song, index) => ({ song, index, tier: rank(song) }))
    .filter(({ song }) => matchesText(query, song.songName, ...credits(song)))
    .sort((a, b) => a.tier - b.tier || a.index - b.index)
    .map(({ song }) => song);
  if (exact.length || !whole) return { items: exact, approximate: false };
  const folded = songs.map(song => ({ song, name: foldText(song.songName), artist: credits(song).map(foldText) }));
  const fuse = new Fuse(folded, { keys: ['name', 'artist'], threshold: 0.3, ignoreLocation: true });
  return { items: fuse.search(whole).map(result => result.item.song), approximate: true };
}
