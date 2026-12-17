import 'server-only';
import { safeUrl } from './parse';

export async function read(url: string) {
  if (!safeUrl(url, ['rkmusic.jp', 'www.tunecore.co.jp', 'linkco.re', 'docs.google.com', 'www.youtube.com'])) throw new Error('Unsupported content source');
  const response = await fetch(url, { cache: 'no-store', signal: AbortSignal.timeout(12000) });
  if (!response.ok) throw new Error(`Content source returned ${response.status}`);
  return response.text();
}
export async function mapLimited<T, R>(items: T[], fn: (item: T) => Promise<R>): Promise<R[]> {
  const result: R[] = new Array(items.length);
  let next = 0;
  await Promise.all(Array.from({ length: Math.min(4, items.length) }, async () => {
    while (next < items.length) { const index = next++; result[index] = await fn(items[index]); }
  }));
  return result;
}
