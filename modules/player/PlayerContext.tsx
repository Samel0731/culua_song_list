'use client';

import { songKey } from '@/modules/songs/songIdentity';
import React, { createContext, useContext, useState, useCallback, useRef, useSyncExternalStore } from 'react';
import { GroupedSong, SongVersion } from '@/modules/songs/dataProcessor';
import { createSongLibrary, type SongLibrary } from '@/modules/songs/songLibrary';

export type PlayMode = 'list-loop' | 'version-loop' | 'shuffle';
// What the embedded YouTube player is doing right now, read on demand without re-rendering.
export interface PlaybackSample { seconds: number; playing: boolean; videoUrl: string }
export interface PlaybackClock { sample: () => PlaybackSample; seek: (seconds: number) => void }

interface PlayerContextType {
  isBuffering: boolean;
  setBuffering: (buffering: boolean) => void;
  library: SongLibrary;
  /** The requested next, previous or random song is waiting for the song list, or that list failed to load. */
  queueStatus: 'ready' | 'loading' | 'failed';
  retryQueue: () => void;
  currentSong: GroupedSong | null;
  currentVersion: SongVersion | null;
  isPlaying: boolean;
  playMode: PlayMode;
  toggleMode: () => void;
  playSong: (song: GroupedSong, version?: SongVersion) => void;
  playRandom: () => void;
  playNext: () => void;
  playPrev: () => void;
  closePlayer: () => void;
  togglePlay: () => void;
  setPlaying: (playing: boolean) => void;
  playbackRequest: number;
  isExpanded: boolean;
  toggleExpand: () => void;
  setPlaybackClock: (clock: PlaybackClock | null) => void;
  readPlayback: () => PlaybackSample | null;
  seekPlayback: (seconds: number) => void;
}

const PlayerContext = createContext<PlayerContextType | undefined>(undefined);

interface PlayerProviderProps {
  children: React.ReactNode;
  /** Only for a list that is already at hand; otherwise it loads when first needed. */
  initialSongs?: GroupedSong[];
  initialOriginals?: GroupedSong[];
}

// An official work queues the works of its own credited artists, so a NEUN MV is followed by NEUN releases.
function originalsQueue(originals: GroupedSong[], current: GroupedSong | null) {
  const credited = current ? current.artist.split(' / ') : [];
  const related = originals.filter(song => song.artist.split(' / ').some(artist => credited.includes(artist)));
  return related.length ? related : originals;
}

export function PlayerProvider({ children, initialSongs, initialOriginals = [] }: PlayerProviderProps) {
  const [library] = useState(() => createSongLibrary(initialSongs));
  // Counts every change of song and every waiting step, so only the latest request acts once the list arrives.
  const turn = useRef(0);
  const [waiting, setWaiting] = useState<{ failed: boolean; retry: () => void } | null>(null);

  const [currentSong, setCurrentSong] = useState<GroupedSong | null>(null);
  const [currentVersion, setCurrentVersion] = useState<SongVersion | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [playbackRequest, setPlaybackRequest] = useState(0);
  const [isExpanded, setIsExpanded] = useState(false);
  const [playMode, setPlayMode] = useState<PlayMode>('list-loop');
  const [isBuffering, setBuffering] = useState(false);

  const playSong = useCallback((song: GroupedSong, version?: SongVersion) => {
    const targetVersion = version || song.versions[0];
    if (!targetVersion?.streamUrl) return;
    turn.current++;
    setWaiting(null);
    setBuffering(true);
    setCurrentSong(song);
    setCurrentVersion(targetVersion);
    setPlaybackRequest(request => request + 1);
    setIsPlaying(true);
  }, []);

  const closePlayer = useCallback(() => {
    turn.current++;
    setWaiting(null);
    setBuffering(false);
    setCurrentSong(null);
    setCurrentVersion(null);
    setIsPlaying(false);
    setIsExpanded(false);
  }, []);

  // The panel registers the live YouTube player here; a destroyed player throws, which reads as nothing playing.
  const clock = useRef<PlaybackClock | null>(null);
  const setPlaybackClock = useCallback((next: PlaybackClock | null) => { clock.current = next; }, []);
  const readPlayback = useCallback(() => { try { return clock.current?.sample() ?? null; } catch { return null; } }, []);
  const seekPlayback = useCallback((seconds: number) => { try { clock.current?.seek(seconds); } catch { /* the player is gone */ } }, []);

  const togglePlay = useCallback(() => {
    if (currentSong) {
      setIsPlaying(prev => !prev);
    }
  }, [currentSong]);

  const toggleMode = useCallback(() => {
    setPlayMode(prev => {
      if (prev === 'list-loop') return 'version-loop';
      if (prev === 'version-loop') return 'shuffle';
      return 'list-loop';
    });
  }, []);

  const originalActive = (currentSong !== null && initialOriginals.includes(currentSong)) || initialOriginals.some(s => s.versions.some(v => v.songLink && v.songLink === currentVersion?.songLink && v.streamUrl === currentVersion?.streamUrl));
  /** Runs the step with the songs to choose from, loading the list first when an archive song is playing. */
  const withQueue = useCallback(async function run(step: (queue: GroupedSong[]) => void): Promise<void> {
    if (originalActive) return step(originalsQueue(initialOriginals, currentSong));
    if (!library.get().loaded) {
      const asked = ++turn.current, retry = () => { void run(step); };
      setWaiting({ failed: false, retry });
      await library.load();
      if (turn.current !== asked) return;
      if (!library.get().loaded) { setWaiting({ failed: true, retry }); return; }
      setWaiting(null);
    }
    const { songs } = library.get();
    step(songs.length ? songs : initialOriginals);
  }, [originalActive, initialOriginals, currentSong, library]);
  // Match by title and artist, or by video for an official work: the stage and archive refreshes hand the player new song objects.
  const isCurrent = useCallback((song: GroupedSong) => currentSong !== null && (song === currentSong || songKey(song) === songKey(currentSong)
    || (originalActive && song.versions.some(v => v.streamUrl === currentVersion?.streamUrl))), [currentSong, currentVersion, originalActive]);
  const playRandom = useCallback(() => {
    void withQueue(queue => {
      const choices = queue.filter(song => !isCurrent(song));
      const pool = choices.length ? choices : queue;
      if (pool.length) playSong(pool[Math.floor(Math.random() * pool.length)]);
    });
  }, [withQueue, isCurrent, playSong]);

  const playNext = useCallback(() => {
    if (!currentSong) return;
    if (playMode === 'version-loop') {
      const index = currentSong.versions.findIndex(version => version.streamUrl === currentVersion?.streamUrl && version.timestampSeconds === currentVersion?.timestampSeconds);
      playSong(currentSong, currentSong.versions[(index + 1) % currentSong.versions.length]);
    } else if (playMode === 'shuffle') {
      playRandom();
    } else {
      // Featured originals retain their own sequence even when absent from the archive.
      void withQueue(list => {
        const index = list.findIndex(isCurrent);
        if (list.length) playSong(list[(index + 1) % list.length]);
      });
    }
  }, [withQueue, currentSong, currentVersion, playMode, playSong, playRandom, isCurrent]);

  const playPrev = useCallback(() => {
    if (!currentSong) return;
    if (playMode === 'version-loop') {
      const index = currentSong.versions.findIndex(version => version.streamUrl === currentVersion?.streamUrl && version.timestampSeconds === currentVersion?.timestampSeconds);
      playSong(currentSong, currentSong.versions[(index - 1 + currentSong.versions.length) % currentSong.versions.length]);
    } else {
      void withQueue(list => {
        const index = list.findIndex(isCurrent);
        if (list.length) playSong(list[(index - 1 + list.length) % list.length]);
      });
    }
  }, [withQueue, currentSong, currentVersion, playMode, playSong, isCurrent]);

  const toggleExpand = useCallback(() => setIsExpanded(prev => !prev), []);

  return (
    <PlayerContext.Provider value={{ isBuffering, setBuffering,
      library,
      queueStatus: !waiting ? 'ready' : waiting.failed ? 'failed' : 'loading',
      retryQueue: () => waiting?.retry(),
      currentSong,
      currentVersion,
      isPlaying,
      playMode,
      toggleMode,
      playSong,
      playRandom,
      playNext,
      playPrev,
      closePlayer,
      togglePlay,
      setPlaying: setIsPlaying,
      playbackRequest,
      isExpanded,
      toggleExpand,
      setPlaybackClock,
      readPlayback,
      seekPlayback
    }}>
      {children}
    </PlayerContext.Provider>
  );
}

export function usePlayer() {
  const context = useContext(PlayerContext);
  if (context === undefined) {
    throw new Error('usePlayer must be used within a PlayerProvider');
  }
  return context;
}

/** The shared song list. Using it loads the list; pages that only play a song they already have do not need it. */
export function useSongs() {
  const { library } = usePlayer();
  const state = useSyncExternalStore(library.open, library.get, library.getInitial);
  return { ...state, reload: library.load };
}
