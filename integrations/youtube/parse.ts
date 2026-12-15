import * as cheerio from 'cheerio';
import type { ChannelCheck } from '../../modules/content/contentTypes';
import { talentById } from '../../modules/talents/talentRules.mjs';
import { clean } from '../parse';

export function parseOfficialVideos(xml: string): { title: string; url: string; songTitle: string }[] {
  const $ = cheerio.load(xml, { xml: true });
  if (!$('feed').length || $('feed > title').text() !== 'CULUA') throw new Error('Unexpected YouTube channel feed');
  return $('entry').toArray().flatMap(el => {
    const title = $(el).find('title').first().text();
    const id = $(el).find('yt\\:videoId').text();
    const channel = $(el).find('yt\\:channelId').text();
    const songTitle = title.match(/CULUA\s*[「『](.+?)[」』]/i)?.[1];
    return channel === 'UCn1Zf28m6WbhMDjMjdIjOIA' && /^[\w-]{11}$/.test(id) && songTitle && /Official\s+(?:Music\s+Video|MV)/i.test(title) ? [{ title, songTitle, url: `https://www.youtube.com/watch?v=${id}` }] : [];
  });
}
/**
 * Singing streams in a talent's channel feed, by the worker's title rule. The feed carries no
 * duration, so a Short with a matching title can still appear here.
 */
export function parseChannelStreams(xml: string, talentId = 'culua'): ChannelCheck {
  const rule = talentById(talentId);
  const $ = cheerio.load(xml, { xml: true });
  if (!rule || !$('feed').length || $('feed > title').text() !== rule.name) throw new Error('Unexpected YouTube channel feed');
  const entries = $('entry').toArray();
  const streams = entries.flatMap(el => {
    const title = clean($(el).find('title').first().text());
    const videoId = $(el).find('yt\\:videoId').text();
    const channel = $(el).find('yt\\:channelId').text();
    const published = $(el).find('published').first().text();
    return channel === rule.channelId && /^[\w-]{11}$/.test(videoId) && rule.singing(title) ? [{ videoId, title, published }] : [];
  });
  return { status: 'ready', talent: rule.name, feedSize: entries.length, streams };
}
