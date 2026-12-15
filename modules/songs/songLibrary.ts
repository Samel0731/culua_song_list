import type { GroupedSong } from '@/modules/songs/dataProcessor';
import { unpackSongs, type PackedSongs, type StreamSummary } from '@/utils/archive/packedSongs';

/** loaded stays true after the first success: a failed refresh keeps the last list and sets failed. */
export type SongLibraryState = { streams: StreamSummary[]; songs: GroupedSong[]; loaded: boolean; busy: boolean; failed: boolean };

const freshFor = 300_000;

/** The whole song list, fetched once when a page or the player first needs it and shared by all of them. */
export function createSongLibrary(songs?: GroupedSong[]) {
  const initial: SongLibraryState = { streams: [], songs: songs ?? [], loaded: !!songs, busy: false, failed: false };
  let state = initial, loadedAt = Date.now();
  let request: Promise<void> | null = null, current = false;
  const listeners = new Set<() => void>();
  const set = (next: Partial<SongLibraryState>) => { state = { ...state, ...next }; listeners.forEach(listener => listener()); };

  async function read() {
    set({ busy: true, failed: false });
    try {
      const response = await fetch('/api/archive/songs', { cache: 'no-store', signal: AbortSignal.timeout(20000) });
      if (!response.ok) throw new Error(`Song list unavailable (${response.status})`);
      const packed: PackedSongs & { stale: boolean } = await response.json();
      // The server answers with older fallback data when its source fails; that must not replace a current list.
      if (current && packed.stale) throw new Error('Only fallback data is available');
      const next = { streams: packed.streams, songs: unpackSongs(packed) };
      loadedAt = Date.now(); current = !packed.stale;
      set({ ...next, loaded: true, busy: false });
    } catch { set({ busy: false, failed: true }); }
  }
  const load = () => request ??= read().finally(() => { request = null; });
  const warm = () => {
    if (!state.loaded || Date.now() - loadedAt > freshFor) void load();
  };

  return {
    get: () => state,
    getInitial: () => initial,
    load,
    warm,
    /** For pages that show the list: subscribing loads it, or refreshes one older than five minutes. */
    open(listener: () => void) {
      listeners.add(listener);
      warm();
      return () => { listeners.delete(listener); };
    },
  };
}
export type SongLibrary = ReturnType<typeof createSongLibrary>;
