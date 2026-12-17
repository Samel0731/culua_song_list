import { site } from '../../config/site.mjs';
import 'server-only';
import { unstable_cache } from 'next/cache';
import { cache } from 'react';
import type { HubContent, SourceState } from './contentTypes';
import { attachOfficialVideos, mergeWorks } from './contentParsers';
import { getNews, getReleases, NEWS, RELEASES } from '../../integrations/rkmusic/fetch';
import { getDistributor, TUNECORE } from '../../integrations/tunecore/fetch';
import { getVideos, VIDEOS } from '../../integrations/youtube/fetch';
import { safeUrl } from '../../integrations/parse';
import { read } from '../../integrations/read';
import { parseFanPosts, parseSelections } from '../../data/sheet/curation';

const getCuration = unstable_cache(async (url: string, kind: 'fanart' | 'works') => {
  const allowed = safeUrl(url, ['docs.google.com']);
  if (!allowed || !new URL(allowed).pathname.startsWith('/spreadsheets/d/e/')) throw new Error('Use a published Google Sheets CSV URL');
  const csv = await read(allowed);
  return { fanPosts: kind === 'fanart' ? parseFanPosts(csv) : [], selections: kind === 'works' ? parseSelections(csv) : [], updatedAt: new Date().toISOString() };
}, ['culua-curation-v1'], { revalidate: 1800 });

export const fetchHubContent = cache(async (): Promise<HubContent> => {
  const { rkMusic, fanart } = site.features;
  const fanUrl = fanart ? process.env.FANART_SHEET_CSV_URL?.trim() || '' : '';
  const worksUrl = rkMusic ? process.env.FEATURED_WORKS_SHEET_CSV_URL?.trim() || '' : '';
  const results = await Promise.allSettled([
    rkMusic ? getNews() : null,
    rkMusic ? getReleases() : null,
    rkMusic ? getDistributor() : null,
    fanUrl ? getCuration(fanUrl, 'fanart') : null,
    worksUrl ? getCuration(worksUrl, 'works') : null,
    rkMusic ? getVideos() : null,
  ]);
  const [news, releases, distributor, fans, selections, videos] = results;
  const sources: SourceState[] = results.map((r, i) => {
    const names = ['RK Music · News', 'RK Music · Releases', 'TuneCore · CULUA', 'X · Selection', 'Music · Selection', 'YouTube · CULUA'];
    const urls = [NEWS, RELEASES, TUNECORE, fanUrl, worksUrl, VIDEOS];
    const updatedAt = r.status === 'fulfilled' ? r.value?.updatedAt || null : null;
    const failed = r.status === 'rejected' || (r.value && 'error' in r.value && !!r.value.error);
    if (r.status === 'rejected') console.warn(`[CULUA content] ${names[i]}`, r.reason instanceof Error ? r.reason.message : 'fetch failed');
    return { name: names[i], url: urls[i], updatedAt, status: !urls[i] ? 'unconfigured' : failed ? 'error' : updatedAt && Date.now() - Date.parse(updatedAt) > 3600000 ? 'stale' : 'ready' };
  });
  const works = attachOfficialVideos(mergeWorks(releases.status === 'fulfilled' && releases.value ? releases.value.works : [], distributor.status === 'fulfilled' && distributor.value ? distributor.value.works : []), videos.status === 'fulfilled' && videos.value ? videos.value.videos : []);
  const timeline = [...(news.status === 'fulfilled' && news.value ? news.value.events : []), ...works.flatMap(w => w.releaseDate ? [{ id: `release:${w.id}`, title: w.title, date: w.releaseDate, kind: 'release' as const, sourceUrl: w.sourceUrl, artists: w.artists }] : [])].sort((a, b) => b.date.localeCompare(a.date));
  const visible = sources.filter((_, index) => index === 3 ? fanart : rkMusic);
  return { news: news.status === 'fulfilled' && news.value ? news.value.news : [], works, timeline, fanPosts: fans.status === 'fulfilled' ? fans.value?.fanPosts || [] : [], selections: selections.status === 'fulfilled' ? selections.value?.selections || [] : [], sources: visible };
});
