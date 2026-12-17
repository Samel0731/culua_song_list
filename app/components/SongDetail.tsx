'use client';
import { site } from '@/config/site.mjs';
import Link from 'next/link';
import type { GroupedSong } from '@/modules/songs/dataProcessor';
import { useLanguage } from '@/modules/i18n/LanguageContext';
import { usePlayer } from '@/modules/player/PlayerContext';
import { hubCopy } from '@/modules/i18n/hubCopy';
import { songPath } from '@/modules/songs/songLinks';
import { lyricStageCopy } from '@/modules/lyric-stage/copy';
import { lyricSceneFor, stagePath } from '@/modules/lyric-stage/scenes';
import ShareSiteLink from './ShareSiteLink';
import { singersOf, versionTalent } from '@/modules/talents/talentScope';
export default function SongDetail({ song, selected }: { song: GroupedSong; selected: number }) {
  const { lang, t } = useLanguage(); const c = hubCopy[lang]; const { playSong } = usePlayer();
  const version = song.versions[selected] || song.versions[0];
  const incompleteLabel = lang === 'zh' ? '這場直播的歌單仍在補齊' : lang === 'ja' ? 'この配信のセットリストは確認中です' : 'This stream’s setlist is still being completed';
  return <main className="hub-page song-detail"><Link className="text-link" href="/songs">← {c.archive}</Link><h1>{song.songName}</h1><p className="works-description">{[...new Set([song.artist, ...singersOf(song)])].join(' · ')} · {song.versions.length} {t.card_versions}</p><div className="song-detail-actions"><button className="stage-button primary" onClick={() => playSong(song, version)}>{t.hero_play_now}</button><ShareSiteLink path={songPath(song.songName, version, song.artist)} title={song.songName}/>{site.features.lyricStage && lyricSceneFor(song.songName) && <Link className="stage-button" href={stagePath(song.songName)}>{lyricStageCopy[lang].enter} →</Link>}</div><h2>{t.versions}</h2><div className="song-version-grid">{song.versions.map((v, i) => <article key={`${v.streamUrl}-${v.timestampSeconds}-${i}`}><time>{v.date}</time><p className="subtle">{versionTalent(v)}</p><h3>{v.streamTitle}</h3><p>{v.timestamp || '0:00'}</p>{v.streamIncomplete && <p className="subtle">{incompleteLabel}</p>}<button className="text-link" onClick={() => playSong(song, v)}>{t.hero_play_now} ↗</button><a className="text-link" href={v.streamUrl} target="_blank" rel="noopener noreferrer">{t.original_link} ↗</a></article>)}</div><p className="subtle">{c.unofficial} · {c.originalLanguage}</p></main>;
}
