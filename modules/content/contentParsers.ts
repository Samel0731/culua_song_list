import type { OfficialWork } from './contentTypes';
import type { parseOfficialVideos } from '../../integrations/youtube/parse';

export function attachOfficialVideos(works: OfficialWork[], videos: ReturnType<typeof parseOfficialVideos>): OfficialWork[] {
  const normalize = (s: string) => s.normalize('NFKC').replace(/\s+/g, '').toLowerCase();
  return works.map(work => {
    const extra = work.artists.includes('CULUA') ? videos.filter(v => normalize(v.songTitle) === normalize(work.title)) : [];
    return { ...work, videos: [...new Map([...work.videos, ...extra.map(({ title, url }) => ({ title, url }))].map(v => [v.url, v])).values()] };
  });
}
export function mergeWorks(primary: OfficialWork[], extra: OfficialWork[]): OfficialWork[] {
  const normalize = (w: OfficialWork) => w.title.replace(/(?:\d+st|\d+nd|\d+rd|\d+th)?\s*EP|[「」\s]/gi, '').toLowerCase();
  const result = [...primary];
  for (const work of extra) {
    const existing = result.find(w => (normalize(w) === normalize(work) && w.artists.some(a => work.artists.includes(a))) || (w.streamingUrl && w.streamingUrl === work.streamingUrl));
    if (existing) { existing.releaseDate ||= work.releaseDate; existing.streamingUrl ||= work.streamingUrl; }
    else result.push(work);
  }
  return result.sort((a, b) => (b.releaseDate || '').localeCompare(a.releaseDate || ''));
}
