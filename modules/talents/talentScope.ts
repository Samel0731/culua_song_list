import type { GroupedSong, SongVersion } from '@/modules/songs/dataProcessor';
import { talents } from '@/modules/talents/talents';

/** A collected talent; since is the first collected date (null until known), from and until the first and latest published ones. */
export type TalentCoverage = { name: string; since: string | null; from?: string; until?: string };
export const versionTalent = (version: SongVersion) => version.talent || talents[0].name;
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

/** Widens each talent to its published performances: backfilled streams are older than the day collection was switched on. */
export function withRange(coverage: TalentCoverage[] | null, songs: GroupedSong[]): TalentCoverage[] | null {
  if (!coverage?.length) return coverage;
  const ranges = new Map<string, { from: string; until: string }>();
  for (const song of songs) for (const version of song.versions) {
    const name = versionTalent(version);
    const range = ranges.get(name);
    if (!range) ranges.set(name, { from: version.date, until: version.date });
    else if (version.date < range.from) range.from = version.date;
    else if (version.date > range.until) range.until = version.date;
  }
  return coverage.map(t => {
    const range = ranges.get(t.name);
    return range ? { ...t, ...range, since: t.since && t.since < range.from ? t.since : range.from } : t;
  });
}

type Lang = 'zh' | 'ja' | 'en';
const coverageCopy: Record<Lang, { range: string; since: string; empty: string; none: string; unknown: string; note: string }> = {
  zh: { range: '{name}：{date} 至 {until}', since: '{name}：{date} 起，目前沒有已公開的歌單', empty: '{name}：目前沒有已公開的歌單', none: '{name}：歌單尚未收錄', unknown: '目前無法確認各藝人的收錄範圍；下方資料可能不是最新。', note: '日期是站上最早與最新一場有歌單的直播，期間內可能有尚未收錄的場次。' },
  ja: { range: '{name}：{date} ～ {until}', since: '{name}：{date} から収録、公開済みのセトリはまだありません', empty: '{name}：公開済みのセトリはまだありません', none: '{name}：セトリは未収録', unknown: '各タレントの収録範囲を確認できません。以下のデータは最新でない可能性があります。', note: '日付はセトリがある最初と最新の配信です。期間内にも未収録の配信がある場合があります。' },
  en: { range: '{name}: {date} to {until}', since: '{name}: collecting from {date}, no published setlists yet', empty: '{name}: no published setlists yet', none: '{name}: setlists not collected yet', unknown: 'The collection scope of each talent could not be confirmed; the data below may be out of date.', note: 'Dates are the earliest and latest streams with a setlist here; some streams in between may not be collected.' },
};

/** One line per cohort talent saying what the archive covers; null coverage means it is unknown. */
export function coverageLines(lang: Lang, coverage: TalentCoverage[] | null): { lines: string[]; note: string } {
  const c = coverageCopy[lang];
  if (!coverage) return { lines: [c.unknown], note: c.note };
  return {
    lines: talents.map(({ name }) => {
      const found = coverage.find(t => t.name === name);
      return (!found ? c.none : found.until ? c.range : found.since ? c.since : c.empty).replace('{name}', name).replace('{date}', found?.from || found?.since || '').replace('{until}', found?.until || '');
    }),
    note: c.note,
  };
}
