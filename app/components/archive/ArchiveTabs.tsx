'use client';
import Link from 'next/link';
import dynamic from 'next/dynamic';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { useLanguage } from '@/modules/i18n/LanguageContext';
import { hubCopy } from '@/modules/i18n/hubCopy';
import { coverageLines, type TalentCoverage } from '@/modules/talents/talentScope';
import TalentFilter from '@/app/components/TalentFilter';
import { browseCopy } from '@/modules/i18n/browseCopy';
import type { SongPreview } from '@/modules/songs/songPreview';
import SongsContent from './SongsContent';
const ArtistsContent = dynamic(() => import('./ArtistsContent'));
const StreamSetlists = dynamic(() => import('./StreamSetlists'));
const StatsContent = dynamic(() => import('./StatsContent'));
export default function ArchiveTabs({ tab, query, talent, coverage, preview }: { tab: string; query: string; talent: string; coverage: TalentCoverage[] | null; preview: SongPreview | null }) {
  const { lang } = useLanguage(); const c = hubCopy[lang];
  const router = useRouter(), pathname = usePathname(), params = useSearchParams();
  const scope = coverageLines(lang, coverage);
  const withTalent = (base: string) => talent === 'all' ? base : `${base}${base.includes('?') ? '&' : '?'}talent=${encodeURIComponent(talent)}`;
  const choose = (value: string) => { const next = new URLSearchParams(params.toString()); if (value === 'all') next.delete('talent'); else next.set('talent', value); next.delete('video'); router.push(`${pathname}${next.size ? `?${next}` : ''}`, { scroll: false }); };
  const view = tab === 'songs' && params.get('view') === 'streams' ? 'streams' : tab;
  const tabs = [['songs', '/songs', browseCopy[lang].songs], ['streams', '/songs?view=streams', browseCopy[lang].streams], ['artists', '/songs?tab=artists', c.artists], ['stats', '/songs?tab=stats', c.stats]];
  return <main className="archive-hub">
    <div className="archive-head"><nav className="hub-tabs archive-tabs" aria-label={c.archive}>{tabs.map(([key, href, label]) => <Link key={key} href={withTalent(href)} aria-current={view === key ? 'page' : undefined}>{label}</Link>)}</nav><TalentFilter value={talent} onChange={choose}/></div>
    <div className="archive-scope"><ul>{scope.lines.map(line => <li key={line}>{line}</li>)}</ul>{coverage && <p>{scope.note}</p>}</div>
    {view === 'streams' ? <StreamSetlists talent={talent}/> : view === 'artists' ? <ArtistsContent talent={talent}/> : view === 'stats' ? <StatsContent talent={talent} coverage={coverage}/> : <SongsContent key={query} initialQuery={query} talent={talent} preview={preview}/>}
  </main>;
}
