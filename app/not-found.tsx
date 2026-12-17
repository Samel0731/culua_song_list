'use client';
import Link from 'next/link';
import { useLanguage } from '@/modules/i18n/LanguageContext';
import { hubCopy } from '@/modules/i18n/hubCopy';
export default function NotFound() { const { lang, t } = useLanguage(); return <main className="hub-page"><div className="hub-page-heading"><h1>404</h1><p>{t.no_results}</p></div><Link className="stage-button primary" href="/songs">{hubCopy[lang].archive}</Link></main>; }
