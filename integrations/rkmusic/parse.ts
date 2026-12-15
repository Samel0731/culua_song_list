import * as cheerio from 'cheerio';
import type { NewsItem, OfficialWork, TimelineItem, CohortArtist } from '../../modules/content/contentTypes';
import { artistsFromText, clean, dateFromText, safeUrl } from '../parse';

function newsRows(html: string, taggedArtist?: CohortArtist): NewsItem[] {
  const $ = cheerio.load(html);
  if (!$('.cmn_info_list').length) throw new Error('Official news layout changed');
  return $('.cmn_info_list .cmn_info_rack').toArray().flatMap(el => {
    const title = clean($(el).find('.title').text());
    const sourceUrl = safeUrl($(el).attr('href') || '', ['rkmusic.jp']);
    const publishedDate = dateFromText($(el).find('.cmn_date_tag_box').text());
    const artists = [...new Set([...artistsFromText(title), ...(taggedArtist ? [taggedArtist] : [])])];
    if (!title || !sourceUrl || !publishedDate) return [];
    return [{ id: sourceUrl, title, sourceUrl, publishedDate, artists, category: clean($(el).find('.c_fill_white').text()) || 'NEWS' }];
  });
}
export function parseNewsList(html: string, taggedArtist?: CohortArtist): NewsItem[] {
  return newsRows(html, taggedArtist).filter(n => n.artists.length);
}
/** Shared events often name no performer in the title; their article lists the cast instead. */
export function unattributedEvents(html: string): NewsItem[] {
  return newsRows(html).filter(n => n.category === 'EVENT' && !n.artists.length);
}
/** Text for a label written either as a table row or as a heading followed by paragraphs. */
function labelledText($: cheerio.CheerioAPI, label: RegExp): string {
  // A <br> separates names visually; without a space they would merge into one word.
  const text = (el: ReturnType<typeof $>) => { const copy = el.clone(); copy.find('br').replaceWith(' '); return clean(copy.text()); };
  const main = $('main');
  const row = main.find('tr').toArray().find(el => label.test(clean($(el).find('th,td').first().text())));
  if (row) return text($(row).find('td').last());
  const heading = main.find('h2,h3,h4,dt').toArray().find(el => label.test(clean($(el).text())));
  if (!heading) return '';
  const parts: string[] = [];
  for (let next = $(heading).next(); next.length && !next.is('h1,h2,h3,h4,dt'); next = next.next()) parts.push(text(next));
  return parts.filter(Boolean).join(' ');
}
export function eventPerformers(html: string): CohortArtist[] {
  const $ = cheerio.load(html);
  if (!$('main').find('h1').length) throw new Error('Official event layout changed');
  return artistsFromText(labelledText($, /^(出演者|出演|出演アーティスト)$/));
}
export function pageLinks(html: string, base: string): string[] {
  const $ = cheerio.load(html);
  return [...new Set($('.cmn_pagination a').toArray().flatMap(el => {
    const url = safeUrl($(el).attr('href') || '', ['rkmusic.jp'], base);
    return url ? [url] : [];
  }))];
}
export function releaseLinks(html: string): string[] {
  const $ = cheerio.load(html);
  if (!$('.cmn_release_list').length) throw new Error('Official release layout changed');
  return [...new Set($('.cmn_release_box a.text_box').toArray().flatMap(el => {
    const url = safeUrl($(el).attr('href') || '', ['rkmusic.jp']); return url ? [url] : [];
  }))];
}
export function parseRelease(html: string, sourceUrl: string): OfficialWork | null {
  const $ = cheerio.load(html);
  const article = $('.release_article');
  if (!article.length) throw new Error('Official release article layout changed');
  const artists = artistsFromText(article.find('.artist_name').text());
  if (!artists.length) return null;
  const title = clean(article.find('h1').text());
  if (!title) throw new Error('Missing release title');
  const text = clean(article.text());
  const releaseDate = dateFromText(text.match(/(?:配信開始日|デジタル配信|リリース日)[\s\S]{0,70}/)?.[0] || '');
  const stream = article.find('a').toArray().map(el => safeUrl($(el).attr('href') || '', ['linkco.re'])).find(Boolean);
  const streamingUrl = stream ? `https://linkco.re${new URL(stream).pathname}` : undefined;
  // One official page wraps its embed in a second, unclosed <iframe>, whose content HTML parsers read as plain text.
  const frames = article.find('iframe').toArray().flatMap(el => $(el).attr('src') ? [el] : cheerio.load($(el).text())('iframe').toArray());
  const videos = frames.flatMap(el => {
    const url = safeUrl($(el).attr('src') || '', ['www.youtube.com', 'youtube.com', 'www.youtube-nocookie.com']);
    const id = url && new URL(url).pathname.match(/^\/embed\/([\w-]{11})/)?.[1];
    const frame = clean($(el).attr('title') || '');
    // Embeds often carry YouTube's generic player label rather than the song title.
    return id ? [{ title: frame && !/^YouTube video player$/i.test(frame) ? frame : title, url: `https://www.youtube.com/watch?v=${id}` }] : [];
  });
  return { id: sourceUrl, title, sourceUrl, releaseDate, streamingUrl, videos, artists };
}
export function parseEvent(html: string, news: NewsItem): TimelineItem | null {
  const $ = cheerio.load(html);
  if (!$('main').find('h1').length) throw new Error('Official event layout changed');
  // Only use an explicit schedule entry, never ticket dates or the announcement date.
  const detail = labelledText($, /^(日時|開催日時|公演日|開催日)$/);
  const date = dateFromText(detail);
  if (!date) return null;
  return { id: news.id, title: news.title, date, kind: 'event', sourceUrl: news.sourceUrl, publishedDate: news.publishedDate, detail, artists: news.artists };
}
