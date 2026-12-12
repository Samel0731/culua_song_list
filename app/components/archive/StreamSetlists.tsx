'use client';
import { useEffect, useMemo, useRef, useState } from 'react';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { useLanguage } from '@/context/LanguageContext';
import { usePlayer } from '@/context/PlayerContext';
import { experienceCopy } from '@/utils/archive/experienceCopy';
import type { PublicArchive, PublicArchiveIndex, PublicPerformance, PublicStream } from '@/utils/archive/publicStreams';
import { matchesText } from '@/utils/searchText';
import { browseCopy, fill } from '@/utils/archive/browseCopy';
import { streamsFromSongs } from '@/utils/archive/publicStreams';

const clipTitle = /#shorts|music video|\bMV\b|歌ってみた/i;
const tailSeconds = 300;

export default function StreamSetlists({ demo, talent = 'all' }: { demo?: PublicArchive; talent?: string }) {
  const { lang } = useLanguage(); const c = experienceCopy[lang];
  const b = browseCopy[lang];
  const { allSongs, playSong, refreshSongs, currentVersion } = usePlayer();
  const [pickedMonth, setMonth] = useState<string | null>(null), [clips, setClips] = useState(false), [extra, setExtra] = useState(0);
  const heading = useRef<HTMLHeadingElement>(null);
  const router = useRouter(), pathname = usePathname(), params = useSearchParams();
  const [fetched, setArchive] = useState<PublicArchiveIndex | null>(demo || null), [busy, setBusy] = useState(!demo), [error, setError] = useState(false), [refresh, setRefresh] = useState(0);
  const [detail, setDetail] = useState<PublicStream | null>(null), [detailBusy, setDetailBusy] = useState(false), [detailError, setDetailError] = useState(false);
  const archive = demo || fetched;
  const inScope = (s: { talent?: string }) => talent === 'all' || (s.talent || 'CULUA') === talent;
  const inTalent = archive?.streams.filter(inScope);
  // One-song MVs and Shorts stay out of the stream list unless asked for, or when the talent has nothing else.
  const performed = inTalent?.filter(s => s.count > 1 || !clipTitle.test(s.title));
  const listed = clips || !performed?.length ? inTalent : performed;
  const timelines = useMemo(() => new Map(streamsFromSongs(allSongs).map(s => [s.videoId, s.songs])), [allSongs]);
  useEffect(() => {
    if (demo) return;
    let active = true;
    async function read() {
      setBusy(true); setError(false);
      try {
        const res = await fetch('/api/archive/streams', { cache: 'no-store', signal: AbortSignal.timeout(20000) });
        if (!res.ok) throw new Error();
        const data: PublicArchiveIndex = await res.json();
        if (active) { setArchive(data); refreshSongs(data.songs); }
      } catch { if (active) setError(true); } finally { if (active) setBusy(false); }
    }
    void read(); return () => { active = false; };
  }, [refresh, demo, refreshSongs]);
  const query = params.get('streamQuery') || '';
  const selected = params.get('video');
  const stream = selected ? archive?.streams.find(s => s.videoId === selected) : listed?.[0];
  const videoId = stream?.videoId;
  useEffect(() => {
    if (demo || !videoId) return;
    let active = true;
    async function read() {
      setDetailBusy(true); setDetailError(false);
      try {
        const res = await fetch(`/api/archive/streams?video=${encodeURIComponent(videoId!)}`, { cache: 'no-store', signal: AbortSignal.timeout(20000) });
        if (!res.ok) throw new Error();
        const data = await res.json();
        if (active) { setDetail(data.stream); if (!data.stream) setDetailError(true); }
      } catch { if (active) setDetailError(true); } finally { if (active) setDetailBusy(false); }
    }
    void read(); return () => { active = false; };
  }, [videoId, refresh, demo]);
  const songs = demo ? demo.streams.find(s => s.videoId === videoId)?.songs || [] : detail && detail.videoId === videoId ? detail.songs : [];
  const date = (value: string) => {
    const parsed = new Date(`${value.replaceAll('/', '-')}T00:00:00+09:00`);
    return Number.isNaN(parsed.getTime()) ? value : new Intl.DateTimeFormat(lang === 'zh' ? 'zh-TW' : lang === 'ja' ? 'ja-JP' : 'en-US', { timeZone: 'Asia/Tokyo' }).format(parsed);
  };
  const monthOf = (value: string) => value.replaceAll('/', '-').slice(0, 7);
  const months = [...(listed || []).reduce((counts, s) => counts.set(monthOf(s.date), (counts.get(monthOf(s.date)) || 0) + s.count), new Map<string, number>())].sort((x, y) => y[0].localeCompare(x[0]));
  // A month picked before the talent or clip filter changed may no longer exist here.
  const month = months.some(([key]) => key === pickedMonth) ? pickedMonth : null;
  const matches = listed?.filter(s => query ? matchesText(query, s.title, s.date, date(s.date), ...(timelines.get(s.videoId) || []).map(p => p.name)) : !month || monthOf(s.date) === month) || [];
  const shown = matches.slice(0, (query || month ? 30 : 8) + extra);
  const busiest = Math.max(1, ...months.map(([, n]) => n));
  const [year, monthNumber] = (month || '').split('-');
  const span = Math.max(3600, ...shown.flatMap(s => (timelines.get(s.videoId) || []).map(p => p.version.timestampSeconds))) * 1.02;
  const strip = [...songs].sort((x, y) => x.version.timestampSeconds - y.version.timestampSeconds);
  const length = (strip.at(-1)?.version.timestampSeconds || 0) + tailSeconds;
  const isCurrent = (p: PublicPerformance) => p.version.streamUrl === currentVersion?.streamUrl && p.version.timestampSeconds === currentVersion.timestampSeconds;
  const play = (p: PublicPerformance) => playSong({ songName: p.name, artist: p.artist, versions: [p.version] }, p.version);
  const update = (key: string, value: string, replace = false) => { const next = new URLSearchParams(params.toString()); if (value) next.set(key, value); else next.delete(key); next.set('view', 'streams'); router[replace ? 'replace' : 'push'](`${pathname}?${next}`, { scroll: false }); };
  const choose = (id: string) => { update('video', id); heading.current?.scrollIntoView?.({ block: 'center' }); heading.current?.focus({ preventScroll: true }); };
  const clock = (n: number) => [Math.floor(n / 3600), Math.floor(n / 60) % 60, n % 60].map((v, i) => i ? String(v).padStart(2, '0') : v).join(':');
  const previous = listed?.find((s, i) => i > listed.findIndex(v => v.videoId === stream?.videoId) && s.count > 0);
  return <section className="stream-setlists">
    <div className="stream-stage">
      {stream ? <>
        <p className="stream-meta"><span>{!selected || selected === listed?.[0]?.videoId ? c.latest : c.streams}</span><span>{stream.talent || 'CULUA'} · {date(stream.date)} · {c.count} {stream.count} {stream.count === 1 ? c.unitSingle : c.unit}</span><a className="text-link" href={`https://www.youtube.com/watch?v=${stream.videoId}`} target="_blank" rel="noreferrer">{c.original}</a></p>
        <h1 ref={heading} tabIndex={-1} lang="ja">{stream.title}</h1>
        {stream.count === 0 && <><p>{c.empty}</p>{previous && <button className="stage-button more-button" onClick={() => update('video', previous.videoId)}>{c.previous}</button>}</>}
        {strip.length > 1 && <><div className="stream-strip" aria-hidden="true">{strip.map((p, i) => <button key={p.id} tabIndex={-1} title={p.name} lang="ja" className={isCurrent(p) ? 'active' : ''} style={{ left: `${p.version.timestampSeconds / length * 100}%`, width: `${((strip[i + 1]?.version.timestampSeconds ?? length) - p.version.timestampSeconds) / length * 100}%` }} onClick={() => play(p)}>{p.name}</button>)}</div><p className="stream-scale"><span>{b.start}</span><span>{b.strip}</span><span>{clock(length)}</span></p></>}
        <ol className="stream-tracks">{songs.map(p => <li key={p.id}><button aria-pressed={isCurrent(p)} onClick={() => play(p)}><time>{p.version.timestamp}</time><span lang="ja"><strong>{p.name}</strong><small>{p.artist}</small></span></button></li>)}</ol>
      </> : <h1 ref={heading} tabIndex={-1}>{c.streams}</h1>}
      {(busy || detailBusy) && <p role="status">{c.loading}</p>}
      {(error || detailError) && <p role="alert">{c.failed}</p>}
      {!stream && archive && !busy && <p>{selected ? c.notFound : c.noResults}</p>}
    </div>
    <div className="stream-picker">
      <div className="stream-toolbar">
        <h2>{query ? fill(b.matched, { n: matches.length }) : month ? fill(b.inMonth, { year, month: Number(monthNumber), n: matches.length }) : b.recent}</h2>
        <form role="search" onSubmit={e => e.preventDefault()}><label>{b.streamSearch}<input type="search" value={query} onChange={e => { setExtra(0); update('streamQuery', e.target.value, true); }}/></label><button type="button" className="stage-button" onClick={() => setRefresh(n => n + 1)} disabled={busy || detailBusy}>{c.refresh}</button></form>
      </div>
      {months.length > 1 && <div className="stream-months" role="group" aria-label={b.months}>{months.map(([key, n], i) => { const [y, m] = key.split('-'); return <button key={key} aria-pressed={!query && month === key} aria-label={fill(b.month, { year: y, month: Number(m), n })} onClick={() => { setMonth(month === key && !query ? null : key); setExtra(0); if (query) update('streamQuery', '', true); }}><i style={{ height: `${Math.max(3, n / busiest * 100)}px` }}/><span>{Number(m)}</span><span>{m === '01' || i === months.length - 1 ? y : ''}</span></button>; })}</div>}
      <label className="stream-option"><input type="checkbox" checked={clips} onChange={e => { setClips(e.target.checked); setExtra(0); }}/>{b.clips}</label>
      {query && archive && !matches.length && <p role="status" className="hub-empty">{c.noResults}</p>}
      <ul className="stream-rows">{shown.map(s => <li key={s.videoId}><button data-video={s.videoId} aria-current={s.videoId === stream?.videoId ? 'true' : undefined} onClick={() => choose(s.videoId)}><time>{date(s.date)}</time><strong lang="ja">{s.title}</strong><span className="stream-marks" aria-hidden="true">{timelines.get(s.videoId)?.map(p => <i key={p.id} style={{ left: `${p.version.timestampSeconds / span * 100}%` }}/>)}</span><small>{fill(b.songCount, { n: s.count })}</small></button></li>)}</ul>
      {shown.length < matches.length && <button className="stage-button more-button" onClick={() => setExtra(n => n + 20)}>{fill(b.moreStreams, { n: Math.min(20, matches.length - shown.length) })}</button>}
    </div>
  </section>;
}
