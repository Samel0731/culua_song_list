import * as cheerio from 'cheerio';
import type { OfficialWork } from '../../modules/content/contentTypes';
import { clean, dateFromText, safeUrl } from '../parse';

export function parseTuneCore(html: string): OfficialWork[] {
  const $ = cheerio.load(html);
  if (!$('h1').text().includes('CULUA')) throw new Error('Artist page layout changed');
  const works = new Map<string, OfficialWork>();
  $('main a').each((_, el) => {
    const url = safeUrl($(el).attr('href') || '', ['linkco.re']);
    const text = clean($(el).text());
    if (!url || !text) return;
    const sourceUrl = `https://linkco.re${new URL(url).pathname}`;
    const title = text.replace(/^20\d{2}-\d{2}-\d{2}/, '').replace(/(?:シングル|アルバム|EP)\s*•.*$/, '').replace(/20\d{2}\s*年$/, '').trim();
    if (!title) return;
    const old = works.get(sourceUrl);
    works.set(sourceUrl, { id: sourceUrl, title, sourceUrl, releaseDate: dateFromText(text) || old?.releaseDate || null, streamingUrl: sourceUrl, videos: [], artists: ['CULUA'] });
  });
  if (!works.size) throw new Error('No artist releases found');
  return [...works.values()];
}
export function parseLinkCore(html: string, work: OfficialWork): OfficialWork {
  const $ = cheerio.load(html); $('script,style').remove();
  if (!/CULUA/i.test($('h2.name').text())) throw new Error('Unexpected release artist');
  const releaseDate = dateFromText($('body').text().match(/リリース日\s*[:：][\s\S]{0,30}/)?.[0] || '');
  return { ...work, releaseDate: releaseDate || work.releaseDate };
}
