import { site } from '@/config/site.mjs';
import ArchiveTabs from '@/app/components/archive/ArchiveTabs';
import Link from 'next/link';
import { fetchArchiveCoverage, fetchSongsServer } from '@/utils/fetchSongsServer';
import { jsonLd } from '@/utils/seo';
import { songPath } from '@/modules/songs/songLinks';
import { songPreview } from '@/modules/songs/songPreview';
import { isTalent, songsBy, withRange } from '@/utils/talentScope';
export default async function Page({ searchParams }: { searchParams: Promise<{ tab?: string; view?: string; q?: string; talent?: string }> }) {
  const { tab, view, q, talent } = await searchParams;
  const selected = isTalent(talent) ? talent : 'all';
  const [songs, coverage] = await Promise.all([fetchSongsServer(), fetchArchiveCoverage()]);
  const finder = tab !== 'artists' && tab !== 'stats' && view !== 'streams';
  const listed = songsBy(songs, selected);
  const structured = {
    '@context': 'https://schema.org',
    '@type': 'ItemList',
    name: `${site.talents.map(t => t.name).join('・')} 歌回演唱歌曲列表`,
    description: '粉絲整理的 YouTube 直播演唱紀錄；各藝人的收錄範圍不同，以頁面上的說明為準。',
    numberOfItems: listed.length,
    itemListElement: listed.slice(0, 100).map((song, index) => ({ '@type': 'ListItem', position: index + 1, item: { '@type': 'MusicRecording', name: song.songName, byArtist: { '@type': 'MusicGroup', name: song.artist } } })),
  };
  return <>{finder && <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLd(structured) }}/>}<ArchiveTabs tab={tab === 'artists' || tab === 'stats' ? tab : 'songs'} query={q || ''} talent={selected} coverage={withRange(coverage, songs)} preview={finder ? songPreview(songs, q || '', selected) : null}/><details className="song-directory"><summary>歌曲索引 / 歌枠セトリ / Song index ({songs.length})</summary><div>{songs.map(s => <Link key={songPath(s.songName, undefined, s.artist)} href={songPath(s.songName, undefined, s.artist)}>{s.songName}<small>{s.artist}</small></Link>)}</div></details></>;
}
