'use client';
import Link from 'next/link';
import { useLanguage } from '@/modules/i18n/LanguageContext';
import { hubCopy } from '@/utils/hubCopy';
export default function ErrorPage() { const { lang } = useLanguage(); const c = hubCopy[lang]; return <main className="hub-page"><div className="hub-page-heading"><h1>{c.archive}</h1></div><p className="hub-empty">{c.empty}</p><Link className="text-link" href="/songs">{c.archive}</Link></main>; }
