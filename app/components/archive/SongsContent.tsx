'use client';
import { songKey } from '@/modules/songs/songIdentity';

import { useMemo, useState } from 'react';
import { Play } from 'lucide-react';
import { useLanguage } from '@/modules/i18n/LanguageContext';
import { usePlayer, useSongs } from '@/modules/player/PlayerContext';
import { browseCopy, fill } from '@/modules/i18n/browseCopy';
import { searchSongs } from '@/shared/searchText';
import { songIndexKey, songIndexKeys } from '@/modules/songs/songIndex';
import { songsBy } from '@/modules/talents/talentScope';
import { firstPage as pageSize, singersText, songSorts as sorts, type SongPreview } from '@/modules/songs/songPreview';
import { unpackSongs } from '@/data/songs/packedSongs';
import { stageCopy } from '@/modules/i18n/stageCopy';
import SongsStatus from './SongsStatus';
import SongVersions from './SongVersions';

export default function SongsContent({ initialQuery = '', talent = 'all', preview = null }: { initialQuery?: string; talent?: string; preview?: SongPreview | null }) {
  const { t, lang } = useLanguage(); const c = browseCopy[lang];
  const { playSong, currentSong, isPlaying } = usePlayer();
  const { songs: everySong, loaded } = useSongs();
  const allSongs = useMemo(() => loaded ? songsBy(everySong, talent) : preview ? unpackSongs(preview.first) : [], [loaded, everySong, talent, preview]);
  const total = loaded ? allSongs.length : preview?.total ?? 0;
  const singers = loaded || !preview ? singersText(everySong, talent) : preview.singers;

  const [searchTerm, setSearchTerm] = useState(initialQuery);
  const [sortBy, setSortBy] = useState<keyof typeof sorts>('count');
  const [heading, setHeading] = useState<string | null>(null);
  const [visibleCount, setVisibleCount] = useState(pageSize);
  const [picked, setPicked] = useState<string | null>(null);
  const [open, setOpen] = useState(false);

  // The chosen sort orders songs within each match tier; the best matches stay on top.
  const { items, approximate } = useMemo(() => searchSongs([...allSongs].sort(sorts[sortBy]), searchTerm), [allSongs, searchTerm, sortBy]);
  // The preview answers only the search the page was opened with; anything else has to wait for the whole list.
  const previewing = !loaded && !!preview && searchTerm === initialQuery && sortBy === 'count' && !heading;
  const songs = !loaded && !previewing ? [] : heading ? items.filter(s => songIndexKey(s.songName) === heading) : items;
  const found = previewing ? preview.found : songs.length;
  const selected = allSongs.find(s => songKey(s) === picked) ?? songs[0];

  const changeSearch = (value: string) => {
    setSearchTerm(value); setHeading(null); setVisibleCount(pageSize);
    const next = new URLSearchParams(window.location.search);
    if (value.trim()) next.set('q', value); else next.delete('q');
    window.history.replaceState(null, '', `${window.location.pathname}${next.size ? `?${next}` : ''}`);
  };
  const pick = (name: string) => { setOpen(picked !== name || !open); setPicked(name); };
  const label = (key: string) => key === 'kanji' ? c.kanji : key === 'other' ? c.other : key;

  return <section className="song-finder">
    <h1><label htmlFor="song-query">{fill(c.find, { n: total })}</label></h1>
    <input id="song-query" className="song-query" type="search" placeholder={c.ask} value={searchTerm} onChange={e => changeSearch(e.target.value)}/>
    <div className="song-index" role="group" aria-label={c.index}>
      <button aria-pressed={!heading} onClick={() => { setHeading(null); setVisibleCount(pageSize); }}>{c.every}</button>
      {songIndexKeys.map(key => <button key={key} aria-pressed={heading === key} onClick={() => { setHeading(key); setVisibleCount(pageSize); }}>{label(key)}</button>)}
    </div>
    <div className="song-browser">
      <div>
        <div className="song-bar"><p>{(loaded || previewing) && fill(c.found, { n: found })}</p><div role="group" aria-label={c.order}>{(['count', 'last', 'name'] as const).map(key => <button key={key} aria-pressed={sortBy === key} onClick={() => { setSortBy(key); setVisibleCount(pageSize); }}>{c[key]}</button>)}</div></div>
        {approximate && songs.length > 0 && <p role="status" className="subtle">{t.search_approximate}</p>}
        {songs.length ? <ul className="song-rows">{songs.slice(0, visibleCount).map(song => {
          const playing = currentSong && songKey(currentSong) === songKey(song), isPicked = picked === songKey(song);
          return <li key={songKey(song)}>
            <div className={`song-row ${playing ? 'playing' : ''} ${selected === song ? 'picked' : ''}`}>
              <button aria-label={fill(c.play, { name: song.songName })} onClick={() => playSong(song)}>{playing ? <span className={`equalizer ${isPlaying ? 'playing' : ''}`} aria-hidden="true"><i/><i/><i/></span> : <Play size={16} fill="currentColor" aria-hidden="true"/>}</button>
              <button className="song-pick" aria-expanded={isPicked && open} onClick={() => pick(songKey(song))}><strong lang="ja">{song.songName}</strong><span lang="ja">{song.artist}</span><time>{song.versions[0]?.date || ''}</time><b>{fill(c.times, { n: song.versions.length })}</b></button>
            </div>
            {isPicked && open && <div className="song-inline"><SongVersions song={song}/></div>}
          </li>;
        })}</ul> : loaded && <p className="hub-empty">{allSongs.length ? t.no_results : everySong.length ? t.songs_talent_empty : stageCopy[lang].empty}</p>}
        {!loaded && <SongsStatus/>}
        {visibleCount < songs.length && <button className="stage-button more-button" onClick={() => setVisibleCount(n => n + pageSize)}>{fill(c.more, { n: Math.min(pageSize, songs.length - visibleCount) })}</button>}
        {total > 0 && <p className="subtle">{t.songs_authority_desc_prefix.replace('{talent}', singers)} {total} {t.songs_authority_desc_suffix.replace('{talent}', singers)}</p>}
      </div>
      {selected && <aside className="song-panel" aria-label={c.picked}><div key={songKey(selected)}><h2 lang="ja">{selected.songName}</h2><SongVersions song={selected}/></div></aside>}
    </div>
  </section>;
}
