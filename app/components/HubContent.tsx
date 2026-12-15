'use client';
import { site, primary } from '@/config/site.mjs';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { ArrowUpRight, Music2, Search, Play, Sparkles } from 'lucide-react';
import { useLanguage } from '@/modules/i18n/LanguageContext';
import { usePlayer } from '@/modules/player/PlayerContext';
import { hubCopy } from '@/modules/i18n/hubCopy';
import type { HubContent as Content, NewsItem, OfficialWork, TimelineItem, SourceState } from '@/modules/content/contentTypes';
import { mvSongName, selectWorks, unavailable, worksBy } from '@/modules/content/contentSelectors';
import { videoId } from '@/modules/content/featuredWorks';
import FanPostEmbed from './FanPostEmbed';
import TalentFilter from './TalentFilter';
import Image from 'next/image';
import { talents } from '@/modules/talents/talents';
import { matchesText } from '@/shared/searchText';
import { browseCopy } from '@/modules/i18n/browseCopy';

type View = 'home' | 'news' | 'works' | 'timeline' | 'fanart';
export default function HubContent({ data, view, today }: { data: Content; view: View; today: string }) {
  const { lang } = useLanguage(); const c = hubCopy[lang];
  const router = useRouter();
  const { library } = usePlayer();
  const [query, setQuery] = useState('');
  const [period, setPeriod] = useState<'upcoming' | 'history'>(() => data.timeline.some(e => e.date >= today) ? 'upcoming' : 'history');
  const [kind, setKind] = useState<'all' | 'event' | 'release'>('all');
  const [sort, setSort] = useState<'date' | 'name'>('date');
  const [artist, setArtist] = useState('all');
  const upcoming = data.timeline.filter(e => e.kind === 'event' && e.date >= today).sort((a, b) => a.date.localeCompare(b.date));
  const failed = (section: Parameters<typeof unavailable>[1], talent = artist) => unavailable(data.sources, section, talent, kind);
  const primaryWorks = data.works.filter(w => w.artists.some(name => name === primary.name));
  const works = worksBy(data.works, artist).filter(w => matchesText(query, w.title)).sort((a, b) => sort === 'name' ? a.title.localeCompare(b.title, lang) : (b.releaseDate || '').localeCompare(a.releaseDate || ''));
  const timeline = data.timeline.filter(e => (period === 'upcoming' ? e.date >= today : e.date < today) && (kind === 'all' || e.kind === kind) && (artist === 'all' || e.artists.some(a => a === artist))).sort((a, b) => period === 'upcoming' ? a.date.localeCompare(b.date) : b.date.localeCompare(a.date));
  if (view === 'home') return <main className="hub-page hub-home">
    <section className="hub-hero">
      <div className="hero-beams" aria-hidden="true"><span/><span/><span/></div>
      <h1>{site.features.rkMusic ? c.tagline : site.name}</h1>{site.features.rkMusic && <p>{c.unofficial}{lang === 'en' ? '. ' : '。'}{c.intro}</p>}
      <form className="hero-search" action="/songs" onSubmit={event => { event.preventDefault(); const q = String(new FormData(event.currentTarget).get('q') || ''); library.warm(); router.push(`/songs?q=${encodeURIComponent(q)}`); }}><label className="sr-only" htmlFor="home-search">{c.search}</label><input id="home-search" name="q" type="search" placeholder={c.search}/><button aria-label={c.search}><Search size={28}/></button></form>
      <div className="hero-links"><Link className="text-link" onNavigate={library.warm} href="/songs">{c.archive}</Link><Link className="text-link" onNavigate={library.warm} href="/songs?view=streams">{browseCopy[lang].streams}</Link></div>
    </section>
    {site.features.rkMusic && <>
    <div className="hub-overview">
      <section className="hub-section"><Heading title={c.news} href="/news"/><NewsList items={data.news.slice(0, 3)} failed={failed('news')}/></section>
      <section className="hub-section coming-up"><Heading title={c.upcomingTitle} href="/timeline"/><EventList items={upcoming.slice(0, 3)} empty={failed('events') ? c.unavailable : c.noUpcoming}/><p className="subtle">{c.zone}</p></section>
    </div>
    <section className="hub-section"><Heading title={c.curated} href="/discography"/><div className="hub-work-grid">{selectWorks(primaryWorks, data.selections).slice(0, 4).map(w => <ReleaseCard key={w.id} work={w}/>)}</div>{!primaryWorks.length && <Empty failed={failed('works', primary.name)}/>}</section>
    </>}
    {site.features.fanart && data.fanPosts.length > 0 && <section className="hub-section"><Heading title={c.fanart} href="/fanart"/><FanList data={data} limit={3} artist="all" failed={failed('fanart')}/></section>}
    {data.sources.length > 0 && <Sources sources={data.sources}/>}
  </main>;
  const title = view === 'news' ? c.news : view === 'works' ? c.works : view === 'timeline' ? c.events : c.fanart;
  const intro = view === 'news' ? c.newsIntro : view === 'works' ? c.worksIntro : view === 'timeline' ? c.eventIntro : c.fanIntro;
  return <main className="hub-page hub-detail"><header className="hub-page-heading"><h1>{title}</h1><p>{intro}</p></header>
    {view === 'news' && <><TalentFilter value={artist} onChange={setArtist}/><NewsList items={data.news.filter(n => artist === 'all' || n.artists.some(a => a === artist))} failed={failed('news')}/></>}
    {view === 'works' && <><div className="hub-filters"><TalentFilter value={artist} onChange={setArtist}/><label className="hub-search"><Search size={18}/><input aria-label={c.search} placeholder={c.search} value={query} onChange={e => setQuery(e.target.value)}/></label><select aria-label={c.works} value={sort} onChange={e => setSort(e.target.value as typeof sort)}><option value="date">{c.latest}</option><option value="name">A–Z</option></select></div>{artist !== primary.name && <p className="subtle">{c.setlistScope}</p>}<div className="hub-work-grid">{works.map(w => <ReleaseCard key={w.id} work={w}/>)}</div>{!works.length && <Empty failed={failed('works')}/>}</>}
    {view === 'timeline' && <><div className="hub-filters"><div className="hub-tabs">{(['upcoming', 'history'] as const).map(p => <button key={p} aria-pressed={period === p} onClick={() => setPeriod(p)}>{c[p]}</button>)}</div><TalentFilter value={artist} onChange={setArtist}/><select aria-label={c.events} value={kind} onChange={e => setKind(e.target.value as typeof kind)}><option value="all">{c.every}</option><option value="event">{c.event}</option><option value="release">{c.release}</option></select></div><p className="subtle">{c.zone}</p><EventList items={timeline} empty={failed('timeline') ? c.unavailable : period === 'upcoming' ? c.noUpcoming : c.empty}/></>}
    {view === 'fanart' && <><TalentFilter value={artist} onChange={setArtist}/><FanList data={{ ...data, fanPosts: data.fanPosts.filter(p => artist === 'all' || p.artists.some(a => a === artist)) }} artist={artist} failed={failed('fanart')}/></>}
    <Sources sources={data.sources.filter(s => view === 'news' ? s.name.includes('News') : view === 'works' ? !s.name.includes('News') && !s.name.startsWith('X') : view === 'fanart' ? s.name.startsWith('X') : !s.name.includes('Selection'))}/>
  </main>;
}
function Heading({ title, href }: { title: string; href: string }) {
  const { lang } = useLanguage();
  return <div className="hub-heading"><h2>{title}</h2><Link href={href}>{hubCopy[lang].all}<ArrowUpRight size={16}/></Link></div>;
}
function Empty({ failed = false }: { failed?: boolean }) { const { lang } = useLanguage(); return <p className="hub-empty">{failed ? hubCopy[lang].unavailable : hubCopy[lang].empty}</p>; }
function NewsList({ items, failed }: { items: NewsItem[]; failed: boolean }) {
  const { lang } = useLanguage(); const c = hubCopy[lang];
  return items.length ? <div className="news-list">{items.map(n => <a key={n.id} className="news-card" href={n.sourceUrl} target="_blank" rel="noopener noreferrer"><div className="card-meta"><time dateTime={n.publishedDate}>{n.publishedDate}</time><span>{n.category} · {n.artists.join(' / ')}</span></div><h3>{n.title}</h3><p>RK Music <ArrowUpRight size={14}/></p></a>)}</div> : <div><Empty failed={failed}/><a className="text-link" href="https://rkmusic.jp/info/" target="_blank" rel="noopener noreferrer">{c.source} ↗</a></div>;
}
function EventList({ items, empty }: { items: TimelineItem[]; empty: string }) {
  const { lang } = useLanguage(); const c = hubCopy[lang];
  return items.length ? <div className="event-list">{items.map(e => <article key={e.id} className="event-card"><time className="event-date" dateTime={e.date}>{e.date}</time><div><span className="event-kind">{e.kind === 'event' ? c.event : c.release} · {e.artists.join(' / ')}</span><h3><a href={e.sourceUrl} target="_blank" rel="noopener noreferrer">{e.title}<ArrowUpRight size={14}/></a></h3>{e.detail && <p>{e.detail}</p>}</div></article>)}</div> : <p className="hub-empty">{empty}</p>;
}
function ReleaseCard({ work }: { work: OfficialWork }) {
  const { lang } = useLanguage(); const c = hubCopy[lang]; const { playSong } = usePlayer();
  const mv = work.videos[0]; const id = mv ? videoId(mv.url) : ''; const credit = work.artists.join(' / ');
  const play = (video: { title: string; url: string }) => playSong({ songName: mvSongName(video.title, work), artist: credit, versions: [{ date: work.releaseDate || '', streamUrl: video.url, streamTitle: video.title, timestamp: '0:00', timestampSeconds: 0, songLink: work.sourceUrl }] });
  const art = <div className="release-art">{id ? <Image src={`https://i.ytimg.com/vi/${id}/hqdefault.jpg`} alt="" width={480} height={300} sizes="(max-width: 700px) 45vw, 25vw"/> : <div className="release-type-art"><Music2 size={30}/><span>{work.title}</span><small>{credit}</small></div>}{mv && <span className="release-play"><Play size={22} fill="currentColor"/></span>}</div>;
  return <article className="release-card">{mv ? <button className="release-cover" onClick={() => play(mv)} aria-label={`${c.play}: ${mv.title}`}>{art}</button> : <a className="release-cover" href={work.streamingUrl || work.sourceUrl} target="_blank" rel="noopener noreferrer" aria-label={`${c.streaming}: ${work.title}`}>{art}</a>}<div className="release-body"><time dateTime={work.releaseDate || undefined}>{work.releaseDate || c.undated}</time><p className="release-artist">{credit}</p><h3>{work.title}</h3><div className="release-links"><a href={work.sourceUrl} target="_blank" rel="noopener noreferrer">{c.source} ↗</a>{work.streamingUrl && <a href={work.streamingUrl} target="_blank" rel="noopener noreferrer">{c.streaming} ↗</a>}</div>{work.videos.length > 1 && <details><summary>{c.play} ({work.videos.length})</summary>{work.videos.map(v => <button key={v.url} onClick={() => play(v)}>{v.title}<Play size={12}/></button>)}</details>}</div></article>;
}
function FanList({ data, limit, artist, failed }: { data: Content; limit?: number; artist: string; failed: boolean }) {
  const { lang } = useLanguage(); const c = hubCopy[lang];
  return data.fanPosts.length ? <div className="fan-grid">{data.fanPosts.slice(0, limit).map(post => <FanPostEmbed key={post.id} post={post}/>)}</div> : <div className="fan-empty"><Sparkles size={28}/><h3>{failed ? c.unavailable : c.fanEmpty}</h3><p>{c.fanIntro}</p>{talents.filter(t => artist === 'all' || t.name === artist).map(t => <a key={t.name} href={t.x} target="_blank" rel="noopener noreferrer">{t.name} / X ↗</a>)}</div>;
}
function Sources({ sources }: { sources: SourceState[] }) {
  const { lang } = useLanguage(); const c = hubCopy[lang];
  return <details className="hub-sources"><summary>{c.status} · {c.originalLanguage}</summary><ul>{sources.map(s => <li key={s.name}><span>{s.url ? <a href={s.url} target="_blank" rel="noopener noreferrer">{s.name} ↗</a> : s.name}</span><span className={`source-${s.status}`}>{c[s.status]}</span>{s.updatedAt && <small>{c.updated}: {new Intl.DateTimeFormat(lang === 'zh' ? 'zh-TW' : lang, { dateStyle: 'short', timeStyle: 'short', timeZone: 'Asia/Taipei' }).format(new Date(s.updatedAt))} (UTC+8)</small>}</li>)}</ul></details>;
}
