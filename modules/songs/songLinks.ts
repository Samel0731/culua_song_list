import type { SongVersion } from './dataProcessor';
import { videoId } from '@/modules/content/featuredWorks';
export function songNameFromParam(value: string) {
  try { return decodeURIComponent(value).trim(); } catch { return value.trim(); }
}
export function songPath(title: string, version?: SongVersion, artist?: string) {
  const path = `/songs/${encodeURIComponent(title)}`;
  const query = new URLSearchParams();
  if (artist) query.set('artist', artist);
  if (version) {
    query.set('video', videoId(version.streamUrl));
    query.set('t', String(version.timestampSeconds));
  }
  return query.size ? path + '?' + query : path;
}
