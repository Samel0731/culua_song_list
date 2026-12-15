'use client';
import { songKey } from '@/modules/songs/songIdentity';
import { useState } from 'react';
import { useLanguage } from '@/modules/i18n/LanguageContext';
import { browseCopy, fill } from '@/utils/archive/browseCopy';
import { cohortCopy } from '@/modules/analytics/cohortCopy';
import { timesSung, latestBy } from '@/modules/analytics/cohortStats';
import { singersOf } from '@/modules/talents/talentScope';
import { talents } from '@/modules/talents/talents';
import type { GroupedSong } from '@/modules/songs/dataProcessor';
import PlayVersion from './PlayVersion';

// shortcut: three fixed circles, needs a new drawing when a fourth talent joins modules/talents/talents.ts
const circles = [[286, 178], [178, 363], [394, 363]], radius = 178, width = 572, height = 541;
const beams = [286, 56, 516];
// A region is a bitmask over talents in cohort order; the value is where its number sits.
const regions: Record<number, [number, number]> = { 1: [286, 91], 2: [104, 415], 4: [468, 415], 3: [188, 253], 5: [384, 253], 6: [286, 433], 7: [286, 305] };
const names = talents.map(t => t.name);
const pageSize = 8;

/** Three overlapping lights; each lit area holds the songs sung by exactly those talents. */
export default function SharedLights({ songs }: { songs: GroupedSong[] }) {
  const { lang } = useLanguage(); const c = cohortCopy[lang];
  const [picked, setPicked] = useState<number | null>(null);
  const [shown, setShown] = useState(pageSize);

  const groups = new Map<number, GroupedSong[]>();
  for (const song of songs) {
    const region = singersOf(song).reduce((mask, name) => mask | 1 << names.indexOf(name as typeof names[number]), 0);
    const group = groups.get(region);
    if (group) group.push(song);
    else groups.set(region, [song]);
  }
  const count = (region: number) => groups.get(region)?.length ?? 0;
  const region = picked ?? [7, 5, 3, 6, 1, 4, 2].find(count) ?? 7;
  const members = (value: number) => names.filter((_, i) => value >> i & 1);
  const title = (value: number) => { const [a, b, rest] = members(value); return rest ? c.everyone : b ? fill(c.both, { a, b }) : fill(c.only, { a }); };
  const choose = (value: number) => { setPicked(value); setShown(pageSize); };
  const found = [...groups.get(region) ?? []].sort((a, b) => b.versions.length - a.versions.length);

  const pickAt = (e: React.MouseEvent<SVGSVGElement>) => {
    const box = e.currentTarget.getBoundingClientRect();
    const x = (e.clientX - box.left) * width / box.width, y = (e.clientY - box.top) * height / box.height;
    const value = circles.reduce((mask, [cx, cy], i) => Math.hypot(x - cx, y - cy) < radius ? mask | 1 << i : mask, 0);
    if (value) choose(value);
  };
  const circle = (i: number, fillWith?: string) => <circle cx={circles[i][0]} cy={circles[i][1]} r={radius} fill={fillWith}/>;
  const glow = circles.reduce((inner, _, i) => region >> i & 1 ? <g clipPath={`url(#light-in-${i})`}>{inner}</g> : <g mask={`url(#light-out-${i})`}>{inner}</g>, <rect width={width} height={height} fill="#fff" opacity=".45"/>);
  const label = (i: number) => <p><b>{names[i]}</b><span>{fill(c.songTotal, { n: songs.filter(s => timesSung(s, names[i])).length })}</span></p>;

  return <section className="cohort-section">
    <h2>{c.lights}</h2><p className="cohort-note">{c.lightsNote}</p>
    <div className="lights">
      <div className="lights-stage">
        <div className="lights-names">{label(0)}</div>
        <div className="lights-pool">
          <svg viewBox={`0 0 ${width} ${height}`} aria-hidden="true" onClick={pickAt}>
            <defs>{circles.map((_, i) => <g key={i}><clipPath id={`light-in-${i}`}>{circle(i)}</clipPath><mask id={`light-out-${i}`} maskUnits="userSpaceOnUse" x="0" y="0" width={width} height={height}><rect width={width} height={height} fill="#fff"/>{circle(i, '#000')}</mask></g>)}</defs>
            {beams.map((x, i) => <polygon key={x} data-talent={names[i]} points={`${x - 7},-61 ${x + 7},-61 ${circles[i][0] + radius},${circles[i][1]} ${circles[i][0] - radius},${circles[i][1]}`} fill="var(--c)" opacity=".13" pointerEvents="none"/>)}
            <g className="lights-mix">{circles.map((_, i) => <g key={i} data-talent={names[i]}>{circle(i, 'var(--c)')}</g>)}{glow}</g>
          </svg>
          {Object.entries(regions).map(([key, [x, y]]) => { const value = Number(key); return <button key={key} style={{ left: `${x / width * 100}%`, top: `${y / height * 100}%` }} aria-pressed={region === value} aria-label={fill(c.region, { title: title(value), n: count(value) })} onClick={() => choose(value)}>{count(value)}</button>; })}
        </div>
        <div className="lights-names">{label(1)}{label(2)}</div>
      </div>
      <div className="lights-songs">
        <h3 aria-live="polite">{title(region)}<span>{fill(browseCopy[lang].songCount, { n: found.length })}</span></h3>
        {members(region).length === 1 && <p className="cohort-note">{c.onlyNote}</p>}
        {found.length ? <ul>{found.slice(0, shown).map(song => <li key={songKey(song)}><strong lang="ja">{song.songName}</strong><small lang="ja">{song.artist}</small><div>{singersOf(song).map(name => <PlayVersion key={name} song={song} talent={name}><b>{name}</b> {fill(c.each, { n: timesSung(song, name), date: latestBy(song, name).date })}</PlayVersion>)}</div></li>)}</ul> : <p className="hub-empty">{c.dark}</p>}
        {found.length > shown && <button className="stage-button more-button" onClick={() => setShown(n => n + 20)}>{fill(browseCopy[lang].more, { n: Math.min(20, found.length - shown) })}</button>}
      </div>
    </div>
  </section>;
}
