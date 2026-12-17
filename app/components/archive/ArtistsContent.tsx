'use client';
import { songKey } from '@/modules/songs/songIdentity';

import { useState } from 'react';
import { useLanguage } from '@/modules/i18n/LanguageContext';
import { useSongs } from '@/modules/player/PlayerContext';
import { browseCopy, fill } from '@/modules/i18n/browseCopy';
import { cohortCopy } from '@/modules/analytics/cohortCopy';
import { artistRows, latestBy, timesSung } from '@/modules/analytics/cohortStats';
import { hubCopy } from '@/modules/i18n/hubCopy';
import { matchesText } from '@/shared/searchText';
import { stageCopy } from '@/modules/i18n/stageCopy';
import { isTalent, singersOf, songsBy } from '@/modules/talents/talentScope';
import { talents } from '@/modules/talents/talents';
import PlayVersion from './PlayVersion';
import SongsStatus from './SongsStatus';

const pageSize = 40;

export default function ArtistsPage({ talent = 'all' }: { talent?: string }) {
  const { t, lang } = useLanguage(); const c = cohortCopy[lang], b = browseCopy[lang];
  const { songs: everySong, loaded } = useSongs();
  const [query, setQuery] = useState('');
  const [sortBy, setSortBy] = useState('all');
  const [sharedOnly, setSharedOnly] = useState(false);
  const [open, setOpen] = useState<string | null>(null);
  const [visible, setVisible] = useState(pageSize);

  if (!loaded) return <div className="cohort-page"><h1 className="page-title">{hubCopy[lang].artists}</h1><SongsStatus/></div>;
  const songs = songsBy(everySong, talent);
  if (!songs.length) return <div className="cohort-page"><p className="hub-empty">{everySong.length ? t.songs_talent_empty : stageCopy[lang].empty}</p></div>;

  const names = talents.map(x => x.name as string).filter(name => !isTalent(talent) || name === talent);
  const all = artistRows(songs, names), shared = all.filter(row => row.counts.filter(Boolean).length > 1);
  const most = Math.max(...all.flatMap(row => row.counts));
  const column = names.indexOf(sortBy);
  const found = (sharedOnly && names.length > 1 ? shared : all).filter(row => matchesText(query, row.name));
  const rows = column < 0 ? found : [...found].sort((x, y) => y.counts[column] - x.counts[column]);
  const reset = (change: () => void) => { change(); setVisible(pageSize); };

  return <div className="cohort-page">
    <h1 className="page-title">{hubCopy[lang].artists}</h1>
    <input className="song-query" type="search" aria-label={c.findLabel} placeholder={fill(c.find, { n: all.length })} value={query} onChange={e => reset(() => setQuery(e.target.value))}/>
    <div className="cohort-bar">{names.length > 1 && <div className="song-index" role="group" aria-label={c.scope}><button aria-pressed={!sharedOnly} onClick={() => reset(() => setSharedOnly(false))}>{fill(c.artistsAll, { n: all.length })}</button><button aria-pressed={sharedOnly} onClick={() => reset(() => setSharedOnly(true))}>{fill(c.shared, { n: shared.length })}</button></div>}<p className="cohort-note">{c.artistsNote}</p></div>
    <div className="artist-table" style={{ '--talents': names.length } as React.CSSProperties}>
      <div className="artist-head">
        <button aria-pressed={column < 0} onClick={() => reset(() => setSortBy('all'))}>{c.sortAll}</button>
        {names.map((name, i) => <button key={name} data-talent={name} aria-pressed={sortBy === name} aria-label={fill(c.sortBy, { name })} onClick={() => reset(() => setSortBy(name))}>{name}<small>{fill(c.groups, { n: all.filter(row => row.counts[i]).length })}</small></button>)}
      </div>
      {!rows.length && <p className="hub-empty">{fill(c.noArtist, { q: query })}</p>}
      <ul>{rows.slice(0, visible).map(row => <li key={row.name}>
        <button className="artist-row" aria-expanded={open === row.name} aria-label={[row.name, ...names.map((name, i) => fill(c.sang, { name, n: row.counts[i] }))].join(' / ')} onClick={() => setOpen(open === row.name ? null : row.name)}><strong lang="ja">{row.name}</strong>{names.map((name, i) => <span key={name} data-talent={name} className={row.counts[i] ? undefined : 'none'}><b>{row.counts[i]}</b>{row.counts[i] > 0 && <i style={{ width: `calc((100% - 40px) * ${row.counts[i] / most})` }}/>}</span>)}</button>
        {open === row.name && <ul className="artist-songs">{[...row.songs].sort((x, y) => singersOf(y).length - singersOf(x).length || y.versions.length - x.versions.length).map(song => <li key={songKey(song)}><strong lang="ja">{song.songName}</strong>{names.map(name => { const n = timesSung(song, name); return <div key={name}>{n > 0 && <PlayVersion song={song} talent={name}>{fill(b.times, { n })}<small>{latestBy(song, name).date}</small></PlayVersion>}</div>; })}</li>)}</ul>}
      </li>)}</ul>
      {rows.length > visible && <button className="stage-button more-button" onClick={() => setVisible(n => n + pageSize)}>{fill(c.more, { n: Math.min(pageSize, rows.length - visible) })}</button>}
    </div>
  </div>;
}
