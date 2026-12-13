import { gunzipSync, gzipSync } from 'node:zlib';
import { unstable_cache } from 'next/cache';

/**
 * Caches an archive read compressed: Next.js refuses data cache entries over 2 MB and throws in development.
 * Writes and the daily worker clear the tag; the hour only bounds database traffic, about 1 MB per read.
 */
// shortcut: about 1.1 MB at 13,880 published songs; split the entry by talent before it doubles.
export function compressedCache<T>(read: () => Promise<T>, key: string): () => Promise<T> {
  const cached = unstable_cache(async () => gzipSync(JSON.stringify(await read())).toString('base64'), [key], { revalidate: 3600, tags: ['song-archive'] });
  return async () => JSON.parse(gunzipSync(Buffer.from(await cached(), 'base64')).toString('utf8')) as T;
}
