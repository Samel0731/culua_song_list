import 'server-only';
import { unstable_cache } from 'next/cache';
import { mapLimited, read } from '../read';
import { parseNewsList, unattributedEvents, eventPerformers, pageLinks, releaseLinks, parseRelease, parseEvent } from './parse';

export const NEWS = 'https://rkmusic.jp/info/';
export const RELEASES = 'https://rkmusic.jp/release/?release_cat=fused';
async function listPages(url: string) {
  const first = await read(url);
  const seen = new Set([url]); const pages = [first]; let queue = pageLinks(first, url);
  while (queue.length) {
    const batch = queue.filter(u => !seen.has(u));
    if (!batch.length) break;
    if (seen.size + batch.length > 20) throw new Error('Official pagination exceeded crawl limit');
    batch.forEach(u => seen.add(u));
    const html = await mapLimited(batch, read); pages.push(...html);
    queue = html.flatMap((h, i) => pageLinks(h, batch[i]));
  }
  return pages;
}
export const getNews = unstable_cache(async () => {
  const [all, culua, meda] = await Promise.all([listPages(NEWS), listPages(`${NEWS}?tag=culua`), listPages(`${NEWS}?tag=meda`)]);
  const byId = new Map<string, ReturnType<typeof parseNewsList>[number]>();
  for (const n of [...all.flatMap(h => parseNewsList(h)), ...culua.flatMap(h => parseNewsList(h, 'CULUA')), ...meda.flatMap(h => parseNewsList(h, 'MEDA'))]) {
    const old = byId.get(n.id); byId.set(n.id, { ...n, artists: [...new Set([...n.artists, ...(old?.artists || [])])] });
  }
  const attributed = [...byId.values()].filter(n => n.category === 'EVENT');
  // Shared events (e.g. year-end showcases) name the cast only in the article; NEUN has no info tag.
  const unattributed = [...new Map(all.flatMap(h => unattributedEvents(h)).filter(n => !byId.has(n.id)).map(n => [n.id, n])).values()]
    .sort((a, b) => b.publishedDate.localeCompare(a.publishedDate)).slice(0, 30);
  // One unreadable article must not discard the rest, but the source then reports an error
  // so an empty event list is shown as unreadable rather than as "no upcoming events".
  let unchecked = 0;
  const checked = async <T,>(task: () => Promise<T>): Promise<T | null> => { try { return await task(); } catch { unchecked++; return null; } };
  const resolved = await mapLimited(unattributed, n => checked(async () => {
    const html = await read(n.sourceUrl);
    const artists = eventPerformers(html);
    return artists.length ? { item: { ...n, artists }, event: parseEvent(html, { ...n, artists }) } : null;
  }));
  for (const r of resolved) if (r) byId.set(r.item.id, r.item);
  const news = [...byId.values()].sort((a, b) => b.publishedDate.localeCompare(a.publishedDate));
  const events = [...(await mapLimited(attributed, n => checked(async () => parseEvent(await read(n.sourceUrl), n)))).filter(n => n !== null), ...resolved.flatMap(r => r?.event ? [r.event] : [])];
  return { news, events, updatedAt: new Date().toISOString(), error: unchecked ? `${unchecked} event page(s) could not be read` : null };
}, ['culua-cohort-news-v3'], { revalidate: 1800 });
export const getReleases = unstable_cache(async () => {
  const lists = await Promise.all([listPages(RELEASES), listPages('https://rkmusic.jp/release/?release_cat=meda'), listPages('https://rkmusic.jp/release/?release_cat=neun')]);
  const links = [...new Set(lists.flat().flatMap(releaseLinks))];
  const works = (await mapLimited(links, async url => parseRelease(await read(url), url))).filter(w => w !== null);
  if (!works.length) throw new Error('No official CULUA releases found');
  return { works, updatedAt: new Date().toISOString() };
}, ['culua-cohort-releases-v4'], { revalidate: 1800 });
