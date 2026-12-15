import { pageEnabled } from '@/config/site.mjs';
import type { MetadataRoute } from 'next';
import { SITE_URL } from '@/shared/seo';
import { fetchSongsServer } from '@/data/songs/fetchSongsServer';
import { songPath } from '@/modules/songs/songLinks';
export const revalidate = 1800;
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const main: MetadataRoute.Sitemap = ['/', '/songs', '/discography', '/news', '/timeline', '/fanart', '/about'].filter(path => pageEnabled(path)).map(path => ({ url: SITE_URL + (path === '/' ? '' : path), changeFrequency: path === '/about' ? 'monthly' : 'daily', priority: path === '/' ? 1 : path === '/songs' ? .9 : .8 }));
  const songs = await fetchSongsServer();
  const counts = new Map<string, number>();
  for (const song of songs) counts.set(song.songName, (counts.get(song.songName) ?? 0) + 1);
  return [...main, ...songs.map(song => ({ url: SITE_URL + songPath(song.songName, undefined, counts.get(song.songName) === 1 ? undefined : song.artist), changeFrequency: 'weekly' as const, priority: .6 }))];
}
