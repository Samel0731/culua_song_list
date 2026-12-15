'use client';
import { useLanguage } from '@/modules/i18n/LanguageContext';
import type { IssueCode } from '@/modules/archive/quality';
import { experienceCopy, issueLabels } from '@/utils/archive/experienceCopy';
import { songPath } from '@/modules/songs/songLinks';

export type SavedRecord = { command: string; values: Record<string, unknown> };
export default function SavedResult({ record, demo, issues, hasPublic }: { hasPublic: boolean; issues: IssueCode[]; record: SavedRecord; demo: boolean }) {
  const { lang } = useLanguage(); const c = experienceCopy[lang], r = record.values;
  const description = record.command === 'stream_save' ? c.streamSaved : record.command === 'song_save' ? c.songSaved : record.command === 'candidate_publish' ? c.published : record.command === 'candidate_reject' ? c.rejected : record.command === 'performance_save' ? (r.published ? c.performancePublic : c.performanceHidden) : c.candidateSaved;
  const missing = issues.filter(code => !['review', 'empty'].includes(code));
  const name = r.name || r.title;
  return <div id="saved-result" className="admin-saved" role="status">{name ? <strong>{String(name)}</strong> : null}<p>{description}</p>{['candidate_save', 'stream_save'].includes(record.command) && missing.length > 0 && <p className="admin-warning">{c.missing}: {missing.map(code => issueLabels[lang][code]).join(' · ')}</p>}{!demo && hasPublic && r.video_id ? <a href={`/songs?view=streams&video=${encodeURIComponent(String(r.video_id))}`} target="_blank" rel="noreferrer">{c.public}</a> : !demo && hasPublic && record.command === 'song_save' && r.name ? <a href={songPath(String(r.name))} target="_blank" rel="noreferrer">{c.public}</a> : null}</div>;
}
