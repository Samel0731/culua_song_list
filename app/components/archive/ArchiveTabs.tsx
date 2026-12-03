'use client';
import Link from 'next/link';
import dynamic from 'next/dynamic';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { useLanguage } from '@/context/LanguageContext';
import { hubCopy } from '@/utils/hubCopy';
import { coverageLines, type TalentCoverage } from '@/utils/talentScope';
import TalentFilter from '@/app/components/TalentFilter';
import SongsContent from './SongsContent';
import type { ChannelCheck } from '@/utils/contentTypes';
const ArtistsContent = dynamic(() => import('./ArtistsContent'));
const StatsContent = dynamic(() => import('./StatsContent'));
export default function ArchiveTabs({ tab, query, talent, coverage, channels }: { tab: string; query: string; talent: string; coverage: TalentCoverage[] | null; channels?: ChannelCheck[] }) {
  const { lang } = useLanguage(); const c = hubCopy[lang];
  const router = useRouter(), pathname = usePathname(), params = useSearchParams();
  const scope = coverageLines(lang, coverage);
  const withTalent = (base: string) => talent === 'all' ? base : `${base}${base.includes('?') ? '&' : '?'}talent=${encodeURIComponent(talent)}`;
  const choose = (value: string) => { const next = new URLSearchParams(params.toString()); if (value === 'all') next.delete('talent'); else next.set('talent', value); next.delete('video'); router.push(`${pathname}${next.size ? `?${next}` : ''}`, { scroll: false }); };
  return <main className="archive-hub"><nav className="hub-tabs archive-tabs" aria-label={c.archive}>{(['songs', 'artists', 'stats'] as const).map(t => <Link key={t} href={withTalent(t === 'songs' ? '/songs' : `/songs?tab=${t}`)} aria-current={tab === t ? 'page' : undefined}>{c[t]}</Link>)}</nav>
    <div className="archive-scope"><TalentFilter value={talent} onChange={choose}/><ul className="subtle">{scope.lines.map(line => <li key={line}>{line}</li>)}</ul>{tab === 'stats' && <p className="subtle">{scope.note}</p>}</div>
    {tab === 'artists' ? <ArtistsContent talent={talent}/> : tab === 'stats' ? <StatsContent talent={talent}/> : <SongsContent key={query} initialQuery={query} talent={talent} channels={channels}/>}</main>;
}
