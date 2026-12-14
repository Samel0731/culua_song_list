'use client';
import { useState } from 'react';
import Link from 'next/link';
import { Play } from 'lucide-react';
import { useLanguage } from '@/modules/i18n/LanguageContext';
import { usePlayer } from '@/modules/player/PlayerContext';
import { browseCopy, fill } from '@/utils/archive/browseCopy';
import { songPath } from '@/modules/songs/songLinks';
import type { GroupedSong } from '@/modules/songs/dataProcessor';

const firstShown = 6;

/** Every recorded performance of one song, newest first; each starts playback at its timestamp. */
export default function SongVersions({ song }: { song: GroupedSong }) {
  const { lang } = useLanguage(); const c = browseCopy[lang];
  const { playSong, currentVersion } = usePlayer();
  const [all, setAll] = useState(false);
  const total = song.versions.length;
  return <div className="song-versions">
    <p>{fill(c.sung, { artist: song.artist, n: total })}</p>
    <button className="stage-button primary" onClick={() => playSong(song)}><Play size={16} fill="currentColor" aria-hidden="true"/>{c.playLatest}</button>
    <ol>{(all ? song.versions : song.versions.slice(0, firstShown)).map((v, i) => <li key={`${v.streamUrl}-${v.timestampSeconds}-${i}`}><button aria-pressed={v.streamUrl === currentVersion?.streamUrl && v.timestampSeconds === currentVersion.timestampSeconds} onClick={() => playSong(song, v)}><span>{v.date}</span><span lang="ja">{v.streamTitle}</span><span>{v.timestamp || '0:00'}</span></button></li>)}</ol>
    {!all && total > firstShown && <button className="text-link" onClick={() => setAll(true)}>{fill(c.all, { n: total })}</button>} <Link className="text-link" href={songPath(song.songName, undefined, song.artist)}>{c.page}</Link>
  </div>;
}
