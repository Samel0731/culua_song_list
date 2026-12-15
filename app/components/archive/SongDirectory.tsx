'use client';

import { useRouter } from 'next/navigation';
import { songPath } from '@/modules/songs/songLinks';

/** Keep crawlable links in the HTML but send only title/artist pairs during client navigation. */
export default function SongDirectory({ entries }: { entries: [string, string][] }) {
  const router = useRouter();
  return <details className="song-directory">
    <summary>歌曲索引 / 歌枠セトリ / Song index ({entries.length})</summary>
    {/* One handler keeps playback alive without mounting a router subscription for each hidden entry. */}
    <div onClick={event => {
      if (event.defaultPrevented || event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
      const link = event.target instanceof Element && event.target.closest('a');
      if (!link || link.origin !== location.origin) return;
      event.preventDefault();
      router.push(link.pathname + link.search);
    }}>{entries.map(([name, artist]) => {
      const href = songPath(name, undefined, artist);
      return <a key={href} href={href}>{name}<small>{artist}</small></a>;
    })}</div>
  </details>;
}
