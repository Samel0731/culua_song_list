'use client';

import { useMemo, useState } from 'react';
import { Play } from 'lucide-react';
import { useLanguage } from '@/context/LanguageContext';
import { usePlayer } from '@/context/PlayerContext';
import { browseCopy, fill } from '@/utils/archive/browseCopy';
import { searchSongs } from '@/utils/searchText';
import { songIndexKey, songIndexKeys } from '@/utils/songIndex';
import { songsBy, versionTalent } from '@/utils/talentScope';
import { stageCopy } from '@/utils/stageCopy';
import { jsonLd as serializeJsonLd } from '@/utils/seo';
import type { GroupedSong } from '@/utils/dataProcessor';
import SongVersions from './SongVersions';

const pageSize = 20;
const latest = (song: GroupedSong) => song.versions[0]?.date || '';
const sorts = {
  count: (a: GroupedSong, b: GroupedSong) => b.versions.length - a.versions.length,
  last: (a: GroupedSong, b: GroupedSong) => latest(b).localeCompare(latest(a)),
  name: (a: GroupedSong, b: GroupedSong) => a.songName.localeCompare(b.songName, 'ja'),
};

export default function SongsContent({ initialQuery = '', talent = 'all' }: { initialQuery?: string; talent?: string }) {
  const { t, lang } = useLanguage(); const c = browseCopy[lang];
  const { allSongs: everySong, playSong, currentSong, isPlaying } = usePlayer();
  const allSongs = useMemo(() => songsBy(everySong, talent), [everySong, talent]);
  const singers = talent !== 'all' ? talent : [...new Set(everySong.flatMap(s => s.versions.map(versionTalent)))].join('・') || 'CULUA';

  const [searchTerm, setSearchTerm] = useState(initialQuery);
  const [sortBy, setSortBy] = useState<keyof typeof sorts>('count');
  const [heading, setHeading] = useState<string | null>(null);
  const [visibleCount, setVisibleCount] = useState(pageSize);
  const [picked, setPicked] = useState<string | null>(null);
  const [open, setOpen] = useState(false);

  // The chosen sort orders songs within each match tier; the best matches stay on top.
  const { items, approximate } = useMemo(() => searchSongs([...allSongs].sort(sorts[sortBy]), searchTerm), [allSongs, searchTerm, sortBy]);
  const songs = heading ? items.filter(s => songIndexKey(s.songName) === heading) : items;
  const selected = allSongs.find(s => s.songName === picked) ?? songs[0];

  const changeSearch = (value: string) => {
    setSearchTerm(value); setHeading(null); setVisibleCount(pageSize);
    const next = new URLSearchParams(window.location.search);
    if (value.trim()) next.set('q', value); else next.delete('q');
    window.history.replaceState(null, '', `${window.location.pathname}${next.size ? `?${next}` : ''}`);
  };
  const pick = (name: string) => { setOpen(picked !== name || !open); setPicked(name); };
  const label = (key: string) => key === 'kanji' ? c.kanji : key === 'other' ? c.other : key;

  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "ItemList",
    "name": "CULUA・NEUN・MEDA 歌回演唱歌曲列表",
    "description": "粉絲整理的 YouTube 直播演唱紀錄；各藝人的收錄範圍不同，以頁面上的說明為準。",
    "numberOfItems": allSongs.length,
    "itemListElement": allSongs.slice(0, 100).map((song, index) => ({
      "@type": "ListItem",
      "position": index + 1,
      "item": {
        "@type": "MusicRecording",
        "name": song.songName,
        "byArtist": {
          "@type": "MusicGroup",
          "name": song.artist
        }
      }
    }))
  };

  return <section className="song-finder">
    <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: serializeJsonLd(jsonLd) }} />
    <h1><label htmlFor="song-query">{fill(c.find, { n: allSongs.length })}</label></h1>
    <input id="song-query" className="song-query" type="search" placeholder={c.ask} value={searchTerm} onChange={e => changeSearch(e.target.value)}/>
    <div className="song-index" role="group" aria-label={c.index}>
      <button aria-pressed={!heading} onClick={() => { setHeading(null); setVisibleCount(pageSize); }}>{c.every}</button>
      {songIndexKeys.map(key => <button key={key} aria-pressed={heading === key} onClick={() => { setHeading(key); setVisibleCount(pageSize); }}>{label(key)}</button>)}
    </div>
    <div className="song-browser">
      <div>
        <div className="song-bar"><p>{fill(c.found, { n: songs.length })}</p><div role="group" aria-label={c.order}>{(['count', 'last', 'name'] as const).map(key => <button key={key} aria-pressed={sortBy === key} onClick={() => { setSortBy(key); setVisibleCount(pageSize); }}>{c[key]}</button>)}</div></div>
        {approximate && songs.length > 0 && <p role="status" className="subtle">{t.search_approximate}</p>}
        {songs.length ? <ul className="song-rows">{songs.slice(0, visibleCount).map(song => {
          const playing = currentSong?.songName === song.songName, isPicked = picked === song.songName;
          return <li key={song.songName}>
            <div className={`song-row ${playing ? 'playing' : ''} ${selected === song ? 'picked' : ''}`}>
              <button aria-label={fill(c.play, { name: song.songName })} onClick={() => playSong(song)}>{playing ? <span className={`equalizer ${isPlaying ? 'playing' : ''}`} aria-hidden="true"><i/><i/><i/></span> : <Play size={16} fill="currentColor" aria-hidden="true"/>}</button>
              <button className="song-pick" aria-expanded={isPicked && open} onClick={() => pick(song.songName)}><strong lang="ja">{song.songName}</strong><span lang="ja">{song.artist}</span><time>{latest(song)}</time><b>{fill(c.times, { n: song.versions.length })}</b></button>
            </div>
            {isPicked && open && <div className="song-inline"><SongVersions song={song}/></div>}
          </li>;
        })}</ul> : <p className="hub-empty">{allSongs.length ? t.no_results : everySong.length ? t.songs_talent_empty : stageCopy[lang].empty}</p>}
        {visibleCount < songs.length && <button className="stage-button more-button" onClick={() => setVisibleCount(n => n + pageSize)}>{fill(c.more, { n: Math.min(pageSize, songs.length - visibleCount) })}</button>}
        {allSongs.length > 0 && <p className="subtle">{t.songs_authority_desc_prefix.replace('{talent}', singers)} {allSongs.length} {t.songs_authority_desc_suffix.replace('{talent}', singers)}</p>}
      </div>
      {selected && <aside className="song-panel" aria-label={c.picked}><div key={selected.songName}><h2 lang="ja">{selected.songName}</h2><SongVersions song={selected}/></div></aside>}
    </div>
  </section>;
}
