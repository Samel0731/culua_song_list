'use client';
import Link from 'next/link';
import dynamic from 'next/dynamic';
import { useLanguage } from '@/context/LanguageContext';
import { hubCopy } from '@/utils/hubCopy';
import SongsContent from './SongsContent';
import type { ChannelCheck } from '@/utils/contentTypes';
const ArtistsContent = dynamic(() => import('./ArtistsContent'));
const StatsContent = dynamic(() => import('./StatsContent'));
export default function ArchiveTabs({ tab, query, channel }: { tab: string; query: string; channel?: ChannelCheck }) {
  const { lang } = useLanguage(); const c = hubCopy[lang];
  return <main className="archive-hub"><nav className="hub-tabs archive-tabs" aria-label={c.archive}>{(['songs', 'artists', 'stats'] as const).map(t => <Link key={t} href={t === 'songs' ? '/songs' : `/songs?tab=${t}`} aria-current={tab === t ? 'page' : undefined}>{c[t]}</Link>)}</nav><p className="subtle archive-scope">{c.archiveScope}</p>{tab === 'artists' ? <ArtistsContent/> : tab === 'stats' ? <StatsContent/> : <SongsContent key={query} initialQuery={query} channel={channel}/>}</main>;
}
