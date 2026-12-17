'use client';

import Link from 'next/link';
import { useCallback, useRef, useState } from 'react';
import { useLanguage } from '@/modules/i18n/LanguageContext';
import { usePlayer } from '@/modules/player/PlayerContext';
import type { GroupedSong } from '@/modules/songs/dataProcessor';
import { lyricStageCopy } from '@/modules/lyric-stage/copy';
import type { LyricScene } from '@/modules/lyric-stage/scenes';
import { formatTime, lyricAt } from '@/modules/lyric-stage/timeline';
import type { StageRuntime } from '@/modules/lyric-stage/wordRain';
import { songPath } from '@/modules/songs/songLinks';

// The official work this MV belongs to, when the works list has it; its source link and video URL are what the player
// uses to recognise an official work, so Next and shuffle stay among the originals.
export interface OfficialWorkLink { sourceUrl: string; videoUrl: string }

function officialSong(scene: LyricScene, seconds: number, work: OfficialWorkLink | null): GroupedSong {
  const url = work?.videoUrl ?? scene.officialVideoUrl;
  return { songName: scene.songName, artist: scene.artist, versions: [{ date: '', streamTitle: `${scene.artist}「${scene.songName}」Official Music Video`,
    streamUrl: url, timestamp: formatTime(seconds), timestampSeconds: seconds, songLink: work?.sourceUrl ?? `${url}&t=${seconds}s` }] };
}

export default function LyricWorld({ scene, hasSongPage, officialWork = null, fontFamily }: { scene: LyricScene; hasSongPage: boolean; officialWork?: OfficialWorkLink | null; fontFamily: string }) {
  const { lang } = useLanguage();
  const copy = lyricStageCopy[lang];
  const { playSong, togglePlay, readPlayback, seekPlayback } = usePlayer();
  const [status, setStatus] = useState<'loading' | 'ready' | 'failed'>('loading');
  const [playing, setPlaying] = useState(false);
  const [following, setFollowing] = useState(false);
  const [time, setTime] = useState(0);
  const [chapter, setChapter] = useState(0);
  const runtime = useRef<StageRuntime | null>(null);
  const duration = scene.durationSeconds, lyric = lyricAt(scene.lyrics, duration, time);

  // React 19 ref callback: mounts the WebGL stage and returns its cleanup.
  const mount = useCallback((host: HTMLDivElement | null) => {
    if (!host) return;
    let disposed = false;
    const failure = () => { runtime.current?.dispose(); runtime.current = null; if (!disposed) { setStatus('failed'); setPlaying(false); } };
    Promise.resolve().then(async () => {
      if (!('WebGL2RenderingContext' in window)) throw new Error('webgl');
      const { mountWordRain } = await import('@/modules/lyric-stage/wordRain');
      if (disposed) return;
      const reducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
      runtime.current = mountWordRain(host, scene,
        { onTime: setTime, onChapter: setChapter, onPlaying: setPlaying, onFollow: setFollowing, onError: failure },
        { reducedMotion, fontFamily, readPlayback });
      setStatus('ready');
    }).catch(() => { if (!disposed) failure(); });
    return () => { disposed = true; runtime.current?.dispose(); runtime.current = null; };
  }, [scene, fontFamily, readPlayback]);

  // Sound comes from the official MV in the site player; the stage follows its clock once it is playing.
  const start = () => playSong(officialSong(scene, Math.floor(runtime.current?.seconds() ?? 0) >= duration ? 0 : Math.floor(runtime.current?.seconds() ?? 0), officialWork));
  const toggle = () => { if (following) togglePlay(); else start(); };
  const seek = (seconds: number) => { if (following) seekPlayback(seconds); runtime.current?.seek(seconds); setTime(Math.floor(seconds)); };
  const ready = status === 'ready';

  return <main className="ls-page">
    <section className="ls-stage" aria-label={copy.eyebrow} data-chapter={chapter}>
      <div ref={mount} className="ls-canvas" role="img" aria-label={copy.canvas}/>
      <header className="ls-top">
        <Link className="ls-back" href={hasSongPage ? songPath(scene.songName) : '/songs'} aria-label={hasSongPage ? copy.back : copy.archive}>←</Link>
        {/* The stage writes only lyrics; the song and artist stay for screen readers and in the source line below. */}
        <div className="ls-sr"><h1 lang="ja">{scene.songName}</h1><p>{scene.artist}</p></div>
      </header>
      {ready && <p className="ls-sr ls-current-lyric" lang="ja" aria-live="polite" data-lyric-seconds={lyric?.line.seconds}>{lyric?.line.text}</p>}
      {ready && !playing && !following && time === 0 && <button type="button" className="ls-start" onClick={start} aria-label={copy.startWithMv}><svg viewBox="0 0 14 14" aria-hidden="true"><path d="M3 1.2v11.6L12.6 7z"/></svg></button>}
      {!ready && <p className="ls-status" role="status">{status === 'failed' ? copy.unavailable : copy.loading}</p>}
      <div className="ls-transport">
        {ready && <>
          <button type="button" className="ls-play" onClick={toggle} aria-label={playing ? copy.pause : copy.play}>
            <svg viewBox="0 0 14 14" aria-hidden="true">{playing ? <><rect x="2" y="1" width="3.6" height="12"/><rect x="8.4" y="1" width="3.6" height="12"/></> : <path d="M3 1.2v11.6L12.6 7z"/>}</svg>
          </button>
          <input type="range" className="ls-scrub" min={0} max={duration} step={1} value={time} aria-label={copy.timeline}
            aria-valuetext={`${formatTime(time)} / ${formatTime(duration)}`} onChange={e => seek(Number(e.target.value))}/>
        </>}
        {!ready && <button type="button" className="ls-mv" onClick={() => playSong(officialSong(scene, 0, officialWork))}>{copy.officialVideo} ▶</button>}
      </div>
    </section>
    <footer className="ls-footer">
      <p>{copy.source}：{scene.artist}「{scene.songName}」 {scene.credit} · <a href={scene.officialVideoUrl} target="_blank" rel="noopener noreferrer">{copy.officialVideo} ↗</a></p>
      <p>{copy.disclaimer}</p>
    </footer>
  </main>;
}
