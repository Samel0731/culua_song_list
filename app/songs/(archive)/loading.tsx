'use client';

import { useLanguage } from '@/modules/i18n/LanguageContext';
import { songListCopy } from '@/modules/songs/songListCopy';

export default function ArchiveLoading() {
  const { lang } = useLanguage();
  return <main className="archive-loading">
    <p role="status">{songListCopy[lang].loading}</p>
    <div aria-hidden="true">
      <div className="archive-placeholder-query"/>
      <div className="song-browser">
        <div>{Array.from({ length: 6 }, (_, i) => <div className="archive-placeholder-row" key={i}><span/></div>)}</div>
        <div className="archive-placeholder-panel"/>
      </div>
    </div>
  </main>;
}
