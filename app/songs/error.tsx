'use client';
import { songListCopy } from '@/modules/songs/songListCopy';
import { useLanguage } from '@/modules/i18n/LanguageContext';
import { hubCopy } from '@/modules/i18n/hubCopy';
export default function ErrorPage({ retry }: { retry: () => void }) {
  const { lang } = useLanguage();
  const copy = songListCopy[lang];
  return <main className="hub-page">
    <div className="hub-page-heading"><h1>{hubCopy[lang].archive}</h1></div>
    <p role="alert" className="hub-empty">{copy.failed}</p>
    <button className="stage-button" onClick={() => retry()}>{copy.retry}</button>
  </main>;
}
