'use client';
import { Play } from 'lucide-react';
import { useLanguage } from '@/modules/i18n/LanguageContext';
import { usePlayer } from '@/modules/player/PlayerContext';
import { fill } from '@/utils/archive/browseCopy';
import { cohortCopy } from '@/modules/analytics/cohortCopy';
import { latestBy } from '@/modules/analytics/cohortStats';
import type { GroupedSong } from '@/modules/songs/dataProcessor';

/** Plays the talent's latest performance of the song. */
export default function PlayVersion({ song, talent, children }: { song: GroupedSong; talent: string; children: React.ReactNode }) {
  const { lang } = useLanguage();
  const { playSong, currentVersion } = usePlayer();
  const version = latestBy(song, talent);
  const current = version.streamUrl === currentVersion?.streamUrl && version.timestampSeconds === currentVersion.timestampSeconds;
  return <button className="cohort-play" data-talent={talent} aria-pressed={current} aria-label={fill(cohortCopy[lang].play, { talent, date: version.date, name: song.songName })} onClick={() => playSong(song, version)}><Play size={14} fill="currentColor" aria-hidden="true"/><span>{children}</span></button>;
}
