'use client';
import { useState, type ReactNode } from 'react';
import { useLanguage } from '@/modules/i18n/LanguageContext';
import { experienceCopy } from '@/utils/archive/experienceCopy';
import type { OverviewStream } from '@/modules/archive/quality';
import type { Dashboard } from '@/modules/archive/types';
import { CandidateForm, PerformanceForm } from './forms';
import { Status, Technical, timestamp, useAdminCopy, type Command, type Run } from './ui';

const detailCopy = {
  zh: { add: '新增歌曲', source: '從歌單圖片辨識歌曲', stream: '直播資料', published: '已發布的歌', hidden: '未公開的演唱紀錄', closed: '重複或已排除的候選', loading: '正在讀取這場的完整資料…', failed: '這場的完整資料讀取失敗，請重新讀取資料。' },
  ja: { add: '曲を追加', source: 'セットリスト画像から曲を読み取る', stream: '配信の情報', published: '公開済みの曲', hidden: '非公開の歌唱記録', closed: '重複または除外した候補', loading: 'この配信のデータを読み込み中…', failed: 'この配信のデータを読み込めませんでした。再読み込みしてください。' },
  en: { add: 'Add a song', source: 'Read songs from a setlist image', stream: 'Stream details', published: 'Published songs', hidden: 'Performances not public', closed: 'Duplicate or excluded items', loading: 'Loading everything for this stream…', failed: 'This stream could not be loaded. Reload the data.' },
};

function Fold({ label, count, start = false, children }: { label: string; count?: number; start?: boolean; children: ReactNode }) {
  const [open, setOpen] = useState(start);
  return <details className="stream-fold" open={open} onToggle={e => setOpen(e.currentTarget.open)}><summary>{label}{count !== undefined && <span> {count}</span>}</summary>{children}</details>;
}

// Everything about one stream that is not waiting to be published, so no task needs another page.
export default function StreamDetails({ stream, data, ready, failed, epoch, recordKey, command, run, streamForm, sources }: {
  stream: OverviewStream; data: Dashboard; ready: boolean; failed: boolean; epoch: number; recordKey: (id: string, version: number) => string; command: Command; run: Run; streamForm: ReactNode; sources: ReactNode;
}) {
  const { lang } = useLanguage(); const { t, songName } = useAdminCopy(); const d = detailCopy[lang];
  if (!ready) return <p role={failed ? 'alert' : 'status'}>{failed ? d.failed : d.loading}</p>;
  const record = data.streams.find(s => s.video_id === stream.video);
  const performances = data.performances.filter(p => p.video_id === stream.video).sort((a, b) => a.position - b.position);
  const listed = new Set(stream.songs.map(song => song.id));
  const own = data.candidates.filter(c => c.video_id === stream.video);
  const closed = own.filter(c => c.status !== 'published' && !listed.has(c.id)).sort((a, b) => a.position - b.position);
  const next = Math.max(0, ...performances.map(p => p.position), ...own.filter(c => c.status === 'review').map(c => c.position)) + 1;
  return <div className="stream-details">
    <Fold label={d.add} start={!stream.count}><CandidateForm key={`new:${stream.video}:${epoch}`} next={next} video={stream.video} command={command} run={run}/></Fold>
    <Fold label={d.source}>{sources}</Fold>
    <Fold label={d.stream} start={!stream.duration}>{record && <p><Status value={record.scan_status}/> {record.scan_complete ? t('留言掃描完成') : experienceCopy[lang].scan}</p>}{record?.last_error && <Technical>{record.last_error}</Technical>}{streamForm}</Fold>
    {([[d.published, performances.filter(p => p.published)], [d.hidden, performances.filter(p => !p.published)]] as const).map(([label, rows]) => rows.length > 0 && <Fold key={label} label={label} count={rows.length}>{rows.map(p => { const song = data.songs.find(s => s.id === p.song_id); return <details key={p.id} className="admin-song-item"><summary><span>{p.position}. {song?.name || '—'}<small>{song?.artist || '—'} · {timestamp(p.timestamp_seconds)}</small></span></summary><PerformanceForm key={recordKey(p.id, p.version)} performance={p} songs={data.songs} command={command} run={run}/></details>; })}</Fold>)}
    {closed.length > 0 && <Fold label={d.closed} count={closed.length}>{closed.map(c => <details key={c.id} className="admin-song-item"><summary><span>{c.position}. {songName(c.name)}<small>{c.artist || '—'} · {timestamp(c.timestamp_seconds) || '—'}</small></span><Status value={c.status}/></summary><CandidateForm key={recordKey(c.id, c.version)} candidate={c} occupied={performances.some(p => p.position === c.position)} duration={record?.duration} video={stream.video} command={command} run={run}/></details>)}</Fold>}
  </div>;
}
