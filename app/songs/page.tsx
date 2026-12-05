import ArchiveTabs from '@/app/components/archive/ArchiveTabs';
import Link from 'next/link';
import { fetchArchiveCoverage, fetchSongsServer } from '@/utils/fetchSongsServer';
import { fetchChannelStreams } from '@/utils/fetchHubContent';
import { songPath } from '@/utils/songLinks';
import { isTalent, withEarlier } from '@/utils/talentScope';
export default async function Page({ searchParams }: { searchParams: Promise<{ tab?: string; q?: string; view?: string; talent?: string }> }) {
  const { tab, q, view, talent } = await searchParams;
  const selected = isTalent(talent) ? talent : 'all';
  const [songs, coverage] = await Promise.all([fetchSongsServer(), fetchArchiveCoverage()]);
  // Only collected talents are compared with their channel; others have nothing to be missing from.
  const checks = view === 'streams' ? await fetchChannelStreams((coverage || []).map(t => t.name).filter(name => selected === 'all' || name === selected).join(',')) : undefined;
  // A talent collected without backfill is only compared from its first collected date (Taiwan time, like stream dates).
  const channels = checks?.map(check => {
    const since = coverage?.find(t => t.name === check.talent)?.since;
    return check.status === 'ready' && since ? { ...check, streams: check.streams.filter(s => Date.parse(s.published) >= Date.parse(`${since}T00:00:00+08:00`)) } : check;
  });
  return <><ArchiveTabs tab={tab === 'artists' || tab === 'stats' ? tab : 'songs'} query={q || ''} talent={selected} coverage={withEarlier(coverage, songs)} channels={channels}/><details className="song-directory"><summary>歌曲索引 / 歌枠セトリ / Song index ({songs.length})</summary><div>{songs.map(s => <Link key={s.songName} href={songPath(s.songName)}>{s.songName}<small>{s.artist}</small></Link>)}</div></details></>;
}
