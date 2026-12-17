'use client';
import { songKey } from '@/modules/songs/songIdentity';

import { useState } from 'react';
import { useLanguage } from '@/modules/i18n/LanguageContext';
import { useSongs } from '@/modules/player/PlayerContext';
import { browseCopy, fill } from '@/modules/i18n/browseCopy';
import { cohortCopy } from '@/modules/analytics/cohortCopy';
import { latestBy, monthsOf, songsDuring, songsPerStream } from '@/modules/analytics/cohortStats';
import { hubCopy } from '@/modules/i18n/hubCopy';
import { stageCopy } from '@/modules/i18n/stageCopy';
import { isTalent, singersOf, songsBy, withRange, type TalentCoverage } from '@/modules/talents/talentScope';
import { talents } from '@/modules/talents/talents';
import PlayVersion from './PlayVersion';
import SharedLights from './SharedLights';
import SongsStatus from './SongsStatus';

const listed = 8;
const barArea = 140;
const steps = [200, 100, 50, 20, 10, 5, 1];
/** On a narrow screen the chart scrolls; start at the latest month. */
const showLatest = (element: HTMLDivElement | null) => { if (element) element.scrollLeft = element.scrollWidth; };

export default function StatsPage({ talent = 'all', coverage: collected = null }: { talent?: string; coverage?: TalentCoverage[] | null }) {
  const { t, lang } = useLanguage(); const c = cohortCopy[lang], b = browseCopy[lang];
  const { songs: everySong, loaded } = useSongs();
  const [pickedYear, setYear] = useState('');
  const [pickedMonth, setMonth] = useState('');

  if (!loaded) return <div className="cohort-page"><h1 className="page-title">{hubCopy[lang].stats}</h1><SongsStatus/></div>;
  const coverage = withRange(collected, everySong);
  const allSongs = songsBy(everySong, talent);
  const everyMonth = monthsOf(allSongs);
  if (!everyMonth.length) return <div className="cohort-page"><p className="hub-empty">{everySong.length ? t.songs_talent_empty : stageCopy[lang].empty}</p></div>;

  const names = talents.map(x => x.name as string).filter(name => !isTalent(talent) || name === talent);
  // A period chosen for one talent may have no records for the next one.
  const years = [...new Set(everyMonth.map(m => m.slice(0, 4)))].reverse();
  const year = years.includes(pickedYear) ? pickedYear : '';
  const months = everyMonth.filter(m => m.startsWith(year));
  const month = months.includes(pickedMonth) ? pickedMonth : '';
  const songs = songsDuring(allSongs, year);
  const chosen = songsDuring(songs, month);

  const counts = names.map(name => { const byMonth = new Map<string, number>(); for (const song of songsBy(songs, name)) for (const v of song.versions) byMonth.set(v.date.slice(0, 7), (byMonth.get(v.date.slice(0, 7)) ?? 0) + 1); return months.map(m => byMonth.get(m) ?? 0); });
  const peak = Math.max(...counts.flat(), 1), guide = steps.find(step => step <= peak) ?? 1;
  const monthLabel = (m: string) => fill(c.month, { year: m.slice(0, 4), month: Number(m.slice(5)) });
  /** Months before the first collected stream; null coverage means the scope is unknown, so nothing is claimed. */
  const uncollected = (name: string, m: string) => { if (!coverage) return false; const found = coverage.find(x => x.name === name); return !found || !!found.since && m < found.since.slice(0, 7); };
  const cellText = (name: string, i: number, m: string) => uncollected(name, m) ? fill(c.missing, { name }) : fill(c.count, { name, n: counts[names.indexOf(name)][i] });

  const averages = names.map(name => ({ name, ...songsPerStream(songs, name) })), longest = Math.max(...averages.map(a => a.average), 1);
  const period = month ? monthLabel(month) : year ? fill(c.year, { year }) : c.all;

  return <div className="cohort-page">
    <div className="cohort-top"><div><h1 className="page-title">{hubCopy[lang].stats}</h1><p className="cohort-note">{c.lanes}</p></div>
      <div className="song-index" role="group" aria-label={c.period}>{['', ...years].map(y => <button key={y} aria-pressed={year === y} onClick={() => { setYear(y); setMonth(''); }}>{y ? fill(c.year, { year: y }) : c.all}</button>)}</div></div>

    <div className="lanes-scroll" key={months[months.length - 1] + months.length} ref={showLatest} role="group" aria-label={c.chart}><div className="lanes" style={{ '--months': months.length } as React.CSSProperties}>
      {names.map((name, row) => {
        const total = counts[row].reduce((x, y) => x + y, 0), dark = months.filter(m => uncollected(name, m)).length, top = Math.max(...counts[row]);
        return <div className="lane-row" key={name} data-talent={name} style={{ '--guide': `${guide / peak * barArea}px` } as React.CSSProperties}>
          <div className="lane-label"><b>{name}</b><p>{total ? fill(c.totals, { n: total.toLocaleString('en'), songs: songsBy(songs, name).length }) : c.nothing}</p><span className="lane-guide" aria-hidden="true">{guide}</span></div>
          <div className="lane">
            {dark > 0 && <div className="lane-dark" style={{ width: `${dark / months.length * 100}%` }}><span>{coverage?.some(x => x.name === name) ? fill(c.before, { date: coverage.find(x => x.name === name)?.since ?? '' }) : c.none}</span></div>}
            {counts[row].map((n, i) => <i key={months[i]} className={months[i] === month ? 'on' : undefined} style={{ height: n / peak * barArea }}>{n > 0 && (months[i] === month || n === top) && <em>{n}</em>}</i>)}
          </div>
        </div>;
      })}
      <div className="lane-row"><div className="lane-scale">{fill(c.line, { n: guide })}</div><div className="lane-axis" aria-hidden="true">{months.map((m, i) => <span key={m}>{Number(m.slice(5))}{(i === 0 || m.endsWith('-01')) && <b>{m.slice(0, 4)}</b>}</span>)}</div></div>
      <div className="lane-months">{months.map((m, i) => { const label = [monthLabel(m), ...names.map(name => cellText(name, i, m))].join('\n'); return <button key={m} title={label} aria-label={label} aria-pressed={m === month} onClick={() => setMonth(m === month ? '' : m)}/>; })}</div>
    </div></div>
    <details className="cohort-table"><summary>{c.table}</summary><div><table><thead><tr><th scope="col">{c.monthHead}</th>{names.map(name => <th scope="col" key={name}>{name}</th>)}</tr></thead><tbody>{months.map((m, i) => <tr key={m}><th scope="row">{m}</th>{names.map((name, row) => <td key={name}>{uncollected(name, m) ? c.uncollected : counts[row][i]}</td>)}</tr>)}</tbody></table></div></details>

    <section className="cohort-section"><div className="cohort-bar"><h2>{fill(c.most, { period })}</h2>{month && <button className="text-link" onClick={() => setMonth('')}>{c.clear}</button>}</div>
      <div className="cohort-lists">{names.map(name => {
        const sung = songsBy(chosen, name).sort((x, y) => y.versions.length - x.versions.length || latestBy(y, name).date.localeCompare(latestBy(x, name).date));
        return <section key={name} data-talent={name}><h3>{name}{sung.length > 0 && <span>{fill(b.songCount, { n: sung.length })}</span>}</h3>
          {sung.length ? <ol>{sung.slice(0, listed).map(song => <li key={songKey(song)}><div><strong lang="ja">{song.songName}</strong><small lang="ja">{song.artist}</small></div><PlayVersion song={song} talent={name}>{fill(b.times, { n: song.versions.length })}</PlayVersion></li>)}</ol> : <p className="cohort-note">{c.nothing}</p>}
          {sung.length > 0 && sung[0].versions.length === 1 && <p className="cohort-note">{c.once}</p>}
        </section>;
      })}</div></section>

    {new Set(songs.flatMap(singersOf)).size > 1 && <SharedLights songs={songs}/>}

    <section className="cohort-section"><h2>{c.average}</h2><p className="cohort-note">{c.averageNote}</p>
      <dl className="cohort-average">{averages.map(({ name, streams, average }) => <div key={name} data-talent={name}><dt>{name}</dt><dd>{streams > 0 && <i style={{ width: `${average / longest * 70}%` }}/>}{streams ? fill(c.averageValue, { n: average.toFixed(1), streams }) : c.averageNone}</dd></div>)}</dl></section>
  </div>;
}
