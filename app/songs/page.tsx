import ArchiveTabs from '@/app/components/archive/ArchiveTabs';
import Link from 'next/link';
import { fetchArchiveCoverage, fetchSongsServer } from '@/utils/fetchSongsServer';
import { songPath } from '@/utils/songLinks';
import { isTalent, withEarlier } from '@/utils/talentScope';
export default async function Page({ searchParams }: { searchParams: Promise<{ tab?: string; q?: string; talent?: string }> }) {
  const { tab, q, talent } = await searchParams;
  const selected = isTalent(talent) ? talent : 'all';
  const [songs, coverage] = await Promise.all([fetchSongsServer(), fetchArchiveCoverage()]);
  return <><ArchiveTabs tab={tab === 'artists' || tab === 'stats' ? tab : 'songs'} query={q || ''} talent={selected} coverage={withEarlier(coverage, songs)}/><details className="song-directory"><summary>歌曲索引 / 歌枠セトリ / Song index ({songs.length})</summary><div>{songs.map(s => <Link key={s.songName} href={songPath(s.songName)}>{s.songName}<small>{s.artist}</small></Link>)}</div></details></>;
}
