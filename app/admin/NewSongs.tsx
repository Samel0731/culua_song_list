'use client';
import { useState } from 'react';
import { useLanguage } from '@/modules/i18n/LanguageContext';
import { normalizeName } from '@/modules/archive/ingestion.mjs';
import type { Publishing } from '@/modules/archive/quality';
import { timestamp } from './ui';

const newSongsCopy = {
  zh: {
    title: (kinds: number, n: number) => `歌曲庫沒有的新歌：${kinds} 種，共 ${n} 首`, intro: '相同的曲名和歌手只列一次，勾選後會選取目前清單中所有場次的這首歌。請確認它是歌曲、寫法正確；發布後會加入歌曲庫。出現越多場的排越前面。',
    count: (n: number) => `${n} 首`, select: (name: string) => `選取所有「${name}」`, page: (n: number) => `選取列出的 ${n} 種`, more: (n: number) => `再列出 ${n} 種`, listen: (name: string) => `到 YouTube 聽「${name}」`,
  },
  ja: {
    title: (kinds: number, n: number) => `曲一覧にない新しい曲：${kinds} 種類、計 ${n} 曲`, intro: '同じ曲名とアーティストは1行にまとめています。選ぶと、現在の一覧にあるすべての配信の同じ曲を選択します。曲であることと表記を確認してください。公開すると曲一覧に追加されます。登場回数の多い順です。',
    count: (n: number) => `${n} 曲`, select: (name: string) => `「${name}」をすべて選択`, page: (n: number) => `表示中の ${n} 種類を選択`, more: (n: number) => `さらに ${n} 種類を表示`, listen: (name: string) => `YouTube で「${name}」を聴く`,
  },
  en: {
    title: (kinds: number, n: number) => `New to the catalog: ${kinds} ${kinds === 1 ? 'title' : 'titles'}, ${n} ${n === 1 ? 'performance' : 'performances'}`, intro: 'Each title and artist is listed once; selecting it selects that song in every listed stream. Check that it is a song and spelled correctly. Publishing adds it to the catalog. Most frequent first.',
    count: (n: number) => `${n}×`, select: (name: string) => `Select every “${name}”`, page: (n: number) => `Select the ${n} listed`, more: (n: number) => `List ${n} more`, listen: (name: string) => `Listen to “${name}” on YouTube`,
  },
};
const pageSize = 30;

/** Songs not in the catalog, one row per title and artist, so each is judged once instead of once per stream. */
export default function NewSongs({ songs, picked, pick, full, demo }: { songs: Publishing[]; picked: Set<string>; pick: (songs: Publishing['song'][], on: boolean) => void; full: boolean; demo: boolean }) {
  const { lang } = useLanguage(); const n = newSongsCopy[lang];
  const [limit, setLimit] = useState(pageSize);
  if (!songs.length) return null;
  const groups = new Map<string, Publishing[]>();
  for (const entry of songs) {
    const c = entry.song.candidate!, key = `${normalizeName(c.name)}\0${normalizeName(c.artist)}`;
    const group = groups.get(key); if (group) group.push(entry); else groups.set(key, [entry]);
  }
  const sorted = [...groups].sort((a, b) => b[1].length - a[1].length), listed = sorted.slice(0, limit);
  return <details className="overview-new"><summary>{n.title(groups.size, songs.length)}</summary><p className="admin-muted">{n.intro}</p>
    <ul>{listed.map(([key, group]) => {
      const { song: { candidate }, stream } = group[0], c = candidate!, on = group.filter(entry => picked.has(entry.song.id)).length, time = timestamp(c.timestamp_seconds);
      return <li key={key}><label className="overview-pick"><input type="checkbox" aria-label={n.select(c.name)} checked={on === group.length} ref={element => { if (element) element.indeterminate = on > 0 && on < group.length; }} onChange={e => pick(group.map(entry => entry.song), e.target.checked)}/></label>
        <span className="overview-name">{c.name}<small>{c.artist}</small></span><span>{n.count(group.length)}</span>
        {demo ? <span>{time}</span> : <a href={`https://www.youtube.com/watch?v=${stream.video}&t=${c.timestamp_seconds}s`} target="_blank" rel="noreferrer" aria-label={`${time} ${n.listen(c.name)}`}>{time}</a>}</li>;
    })}</ul>
    <button type="button" disabled={full} onClick={() => pick(listed.flatMap(([, group]) => group.map(entry => entry.song)), true)}>{n.page(listed.length)}</button>
    {sorted.length > limit && <button type="button" onClick={() => setLimit(limit + pageSize)}>{n.more(Math.min(pageSize, sorted.length - limit))}</button>}</details>;
}
