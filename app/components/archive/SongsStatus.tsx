'use client';
import { useLanguage } from '@/modules/i18n/LanguageContext';
import { useSongs } from '@/modules/player/PlayerContext';
import { songListCopy } from '@/modules/songs/songListCopy';

/** Shown in place of the list until it has loaded once. */
export default function SongsStatus() {
  const { lang } = useLanguage(); const c = songListCopy[lang];
  const { failed, reload } = useSongs();
  return failed ? <div role="alert" className="hub-empty"><p>{c.failed}</p><button className="stage-button more-button" onClick={reload}>{c.retry}</button></div> : <p role="status" className="hub-empty">{c.loading}</p>;
}
