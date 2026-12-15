"use client";

import { pageEnabled, primary, site } from '@/config/site.mjs';
import { useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Menu, X, ArrowUpRight } from 'lucide-react';
import { PlayerProvider, usePlayer } from '@/modules/player/PlayerContext';
import { useLanguage } from '@/modules/i18n/LanguageContext';
import { GroupedSong } from '@/modules/songs/dataProcessor';
import { stageCopy } from '@/modules/i18n/stageCopy';
import RightPanel from './RightPanel';
import { hubCopy } from '@/modules/i18n/hubCopy';
import { talents } from '@/modules/talents/talents';

function LayoutContent({ children, showAdmin }: { showAdmin: boolean; children: React.ReactNode }) {
  const pathname = usePathname();
  const { currentSong, library } = usePlayer();
  const { lang, setLang, t } = useLanguage();
  const [menuPath, setMenuPath] = useState<string | null>(null);
  const open = menuPath === pathname;
  const focus = pathname === '/focus';
  const copy = stageCopy[lang];
  const hub = hubCopy[lang];
  const brand = site.name === primary.name + ' Fan Archive' ? <>{primary.name}<span>FAN ARCHIVE</span></> : site.name;
  const links = [
    ['/', t.nav_home], ['/discography', hub.works], ['/songs', hub.archive],
    ['/timeline', hub.events],
  ].filter(([href]) => pageEnabled(href));
  return <div className={`site-shell ${currentSong ? 'has-player' : ''} ${focus ? 'focus-shell' : ''}`}>
    {!focus && <header className="site-header">
      <Link href="/" className={typeof brand === 'string' && brand.length > 10 ? 'brand long-name' : 'brand'} aria-label={`${primary.name} Home`}>{brand}</Link>
      <nav className="desktop-nav" aria-label="Main navigation">{links.map(([href, label]) => <Link key={href} href={href} onNavigate={href === '/songs' ? library.warm : undefined} aria-current={pathname === href ? 'page' : undefined}>{label}</Link>)}</nav>
      <div className="header-tools"><select aria-label="Language" value={lang} onChange={e => setLang(e.target.value as typeof lang)}><option value="zh">繁中</option><option value="ja">日本語</option><option value="en">EN</option></select><button className="icon-button menu-toggle" aria-label={open ? copy.closeMenu : copy.menu} aria-expanded={open} aria-controls="mobile-navigation" onClick={() => setMenuPath(open ? null : pathname)}>{open ? <X size={22}/> : <Menu size={22}/>}</button></div>
      {open && <nav id="mobile-navigation" className="mobile-nav" aria-label="Main navigation" onKeyDown={e => { if (e.key === 'Escape') setMenuPath(null); }}>{links.map(([href, label]) => <Link key={href} href={href} onNavigate={href === '/songs' ? library.warm : undefined} onClick={() => setMenuPath(null)} aria-current={pathname === href ? 'page' : undefined}>{label}<ArrowUpRight size={17}/></Link>)}</nav>}
    </header>}
    <div id="main-content" tabIndex={-1} className={`route-content ${pathname === '/' ? 'home-route' : ''}`} key={pathname}>{children}</div>
    {!focus && <footer className="site-footer"><Link href="/" className="footer-brand">{brand}</Link><p>{copy.fan}<br/>{talents.map(t => t.name).join(' · ')}<br/>© {new Date().getFullYear()} {site.name}</p><div>{pageEnabled('/news') && <Link href="/news">{hub.news}</Link>}<Link href="/about">{hub.about}</Link>{site.features.rkMusic && talents.map(talent => <a key={talent.name} href={talent.rkMusic} target="_blank" rel="noopener noreferrer">{talent.name} · RK Music ↗</a>)}{showAdmin && <Link href="/admin">{copy.maintainerLogin}</Link>}</div></footer>}
    <RightPanel />
  </div>;
}

export default function ClientLayout({ children, initialOriginals, showAdmin }: { showAdmin: boolean; children: React.ReactNode; initialOriginals: GroupedSong[] }) {
  return <PlayerProvider initialOriginals={initialOriginals}><LayoutContent showAdmin={showAdmin}>{children}</LayoutContent></PlayerProvider>;
}
