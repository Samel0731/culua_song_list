import type { GroupedSong, SongVersion } from '@/utils/dataProcessor';
import { talents } from '@/utils/talents';

/** A collected talent and the first collected date; null when earlier history was imported. */
export type TalentCoverage = { name: string; since: string | null; earlier?: boolean };
export const versionTalent = (version: SongVersion) => version.talent || 'CULUA';
export const isTalent = (value: string | null | undefined): value is string => talents.some(t => t.name === value);

/** Songs with only the versions the talent sang; songs left without versions are dropped. */
export function songsBy(songs: GroupedSong[], talent: string): GroupedSong[] {
  if (!isTalent(talent)) return songs;
  return songs.flatMap(song => {
    const versions = song.versions.filter(v => versionTalent(v) === talent);
    return versions.length ? [{ ...song, versions }] : [];
  });
}

/** Names of the talents who sang any version of the song, in cohort order. */
export function singersOf(song: GroupedSong): string[] {
  const sung = new Set(song.versions.map(versionTalent));
  return talents.map(t => t.name).filter(name => sung.has(name));
}

/** Marks talents with a published version older than their first collected date (some earlier streams were backfilled). */
export function withEarlier(coverage: TalentCoverage[] | null, songs: GroupedSong[]): TalentCoverage[] | null {
  return coverage && coverage.map(t => ({ ...t, earlier: !!t.since && songs.some(s => s.versions.some(v => versionTalent(v) === t.name && v.date < t.since!)) }));
}

type Lang = 'zh' | 'ja' | 'en';
const coverageCopy: Record<Lang, { history: string; since: string; sinceEarlier: string; none: string; unknown: string; stats: string }> = {
  zh: { history: '{name}：收錄匯入的歷史直播與之後的新直播', since: '{name}：收錄 {date} 起的直播，之前的直播未收錄', sinceEarlier: '{name}：收錄 {date} 起的直播，並補上部分更早的直播', none: '{name}：歌單尚未收錄', unknown: '目前無法確認各藝人的收錄範圍；下方資料可能不是最新。', stats: '統計只計算已收錄的直播。' },
  ja: { history: '{name}：取り込んだ過去の配信と、その後の新しい配信を収録', since: '{name}：{date} 以降の配信を収録（それ以前は未収録）', sinceEarlier: '{name}：{date} 以降の配信を収録（一部それ以前の配信も追加）', none: '{name}：セトリは未収録', unknown: '各タレントの収録範囲を確認できません。以下のデータは最新でない可能性があります。', stats: '統計は収録済みの配信のみが対象です。' },
  en: { history: '{name}: imported earlier streams and new streams since', since: '{name}: streams from {date}; earlier streams are not collected', sinceEarlier: '{name}: streams from {date}; some earlier streams added', none: '{name}: setlists not collected yet', unknown: 'The collection scope of each talent could not be confirmed; the data below may be out of date.', stats: 'Statistics count collected streams only.' },
};

/** One line per cohort talent saying what the archive covers; null coverage means it is unknown. */
export function coverageLines(lang: Lang, coverage: TalentCoverage[] | null): { lines: string[]; note: string } {
  const c = coverageCopy[lang];
  if (!coverage) return { lines: [c.unknown], note: c.stats };
  return {
    lines: talents.map(({ name }) => {
      const found = coverage.find(t => t.name === name);
      return (!found ? c.none : found.since ? (found.earlier ? c.sinceEarlier : c.since) : c.history).replace('{name}', name).replace('{date}', found?.since || '');
    }),
    note: c.stats,
  };
}
