import Papa from 'papaparse';
import type { FanPost, WorkSelection } from '../../modules/content/contentTypes';
import { artistsFromText, safeUrl } from '../../integrations/parse';

function csvRows(csv: string, required: string[]) {
  const parsed = Papa.parse<Record<string, string>>(csv, { header: true, skipEmptyLines: true, transformHeader: h => h.trim().toLowerCase() });
  if (parsed.errors.length || required.some(key => !parsed.meta.fields?.includes(key))) throw new Error('Invalid curation CSV columns');
  return parsed.data.filter(row => !['false', '0', 'no'].includes((row.enabled || '').trim().toLowerCase()));
}
export function parseFanPosts(csv: string): FanPost[] {
  const result = new Map<string, FanPost>();
  for (const row of csvRows(csv, ['url'])) {
    const url = safeUrl(row.url.trim(), ['x.com', 'twitter.com', 'www.x.com', 'www.twitter.com']);
    const match = url && new URL(url).pathname.match(/^\/[\w]+\/status\/(\d+)\/?$/);
    const artists = artistsFromText(row.artists || 'CULUA');
    if (match && artists.length) result.set(match[1], { id: match[1], url: `https://x.com${new URL(url!).pathname}`, order: Number(row.order) || 0, artists });
  }
  return [...result.values()].sort((a, b) => a.order - b.order);
}
export function parseSelections(csv: string): WorkSelection[] {
  return csvRows(csv, ['source_url']).flatMap(row => {
    const sourceUrl = safeUrl(row.source_url.trim(), ['rkmusic.jp', 'linkco.re']);
    return sourceUrl ? [{ sourceUrl: sourceUrl.split('?')[0], pinned: ['true', '1', 'yes'].includes((row.pinned || '').toLowerCase()), order: Number(row.order) || 0 }] : [];
  });
}
