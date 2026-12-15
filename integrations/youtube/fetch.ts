import 'server-only';
import { unstable_cache } from 'next/cache';
import { read } from '../read';
import { primary } from '../../config/site.mjs';
import { parseOfficialVideos } from './parse';

export const VIDEOS = `https://www.youtube.com/feeds/videos.xml?channel_id=${primary.channelId}`;
export const getVideos = unstable_cache(async () => {
  const videos = parseOfficialVideos(await read(VIDEOS));
  return { videos, updatedAt: new Date().toISOString() };
}, ['culua-official-videos-v4', VIDEOS], {revalidate:1800});
