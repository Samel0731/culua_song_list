import 'server-only';
import { unstable_cache } from 'next/cache';
import { mapLimited, read } from '../read';
import { parseTuneCore, parseLinkCore } from './parse';

export const TUNECORE = 'https://www.tunecore.co.jp/artists/culua';
export const getDistributor = unstable_cache(async () => {
  const list = parseTuneCore(await read(TUNECORE));
  const works = await mapLimited(list, async w => parseLinkCore(await read(`${w.sourceUrl}?lang=ja`), w));
  return { works, updatedAt: new Date().toISOString() };
}, ['culua-distributor-v2'], { revalidate: 1800 });
