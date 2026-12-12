'use client';
import { useEffect, useState, type ReactNode, type RefObject } from 'react';
import { useLanguage } from '@/context/LanguageContext';
import { experienceCopy } from '@/utils/archive/experienceCopy';
import { inspectQuality, keepDrafts, type DuplicateCandidate, type QualityData, type QualityReport } from '@/utils/archive/quality';
import { boundedFetch } from '@/utils/archive/adminRequest.mjs';

export type BatchOutcome = { command: 'candidate_reject' | 'candidate_publish'; purpose?: 'non-song'; done: number; skipped: string[]; stopped: { id: string; version: number; name: string } | null };
export type ReportState = { report: QualityReport | null; loading: boolean; failed: boolean };
const batchCopy = {
  zh: { title: '重複候選', found: (n: number) => `${n} 筆待審歌曲和已公開的重複，可以一次排除。`, intro: '同一場、同一順序已有同名的公開演唱。排除會保留歷史，前台不變。', none: '重複候選已清完。', preview: '預覽重複候選', hide: '收起預覽', candidate: '待審候選', existing: '已公開演唱', reject: (n: number) => `排除這 ${n} 筆候選`, done: (n: number) => `已排除 ${n} 筆。`, skipped: (n: number) => `${n} 筆在預覽後已有變動，已略過：`, stopped: (name: string) => `在「${name}」停止，之後的候選未送出。請先處理上方的訊息，再重新讀取資料後繼續。` },
  ja: { title: '重複した候補', found: (n: number) => `確認待ちの ${n} 曲が公開済みの記録と重複しています。まとめて除外できます。`, intro: '同じ配信の同じ歌唱順に、同じ曲名の公開済み記録があります。除外しても履歴は残り、公開ページは変わりません。', none: '重複した候補はなくなりました。', preview: '重複候補をプレビュー', hide: 'プレビューを閉じる', candidate: '確認待ちの候補', existing: '公開済みの歌唱記録', reject: (n: number) => `${n} 件の候補を除外`, done: (n: number) => `${n} 件を除外しました。`, skipped: (n: number) => `${n} 件はプレビュー後に変更されたため、スキップしました：`, stopped: (name: string) => `「${name}」で停止しました。以降の候補は送信していません。上のメッセージを確認し、再読み込みしてから続けてください。` },
  en: { title: 'Duplicate review items', found: (n: number) => `${n} review ${n === 1 ? 'song repeats' : 'songs repeat'} one that is already public. You can exclude them together.`, intro: 'The same position in the same stream already has a public performance with this song name. Excluding keeps the history, and the public site does not change.', none: 'No duplicates left.', preview: 'Preview duplicates', hide: 'Hide preview', candidate: 'Review item', existing: 'Public performance', reject: (n: number) => `Exclude these ${n} review items`, done: (n: number) => `Excluded ${n}.`, skipped: (n: number) => `${n} changed after the preview and were skipped: `, stopped: (name: string) => `Stopped at “${name}”; later items were not sent. Resolve the message above, then reload the data to continue.` },
};

// Reads the whole archive once for the workspace. Duplicates are offered only when the latest read succeeded.
export default function QualityPanel({ demo, revision, drafts, children }: { demo?: QualityData; revision: number; drafts: RefObject<Set<string>>; children: (state: ReportState) => ReactNode }) {
  const [report, setReport] = useState<QualityReport | null>(null), [failed, setFailed] = useState(false), [loading, setLoading] = useState(true);
  useEffect(() => {
    let active = true;
    async function read() {
      setLoading(true); setFailed(false);
      try {
        let result: QualityReport;
        if (demo) result = inspectQuality(demo);
        else { const response = await boundedFetch('/api/admin/quality', { cache: 'no-store' }); if (!response.ok) throw new Error(); result = await response.json(); if (!Array.isArray(result.items) || !result.complete) throw new Error(); }
        if (active) setReport(previous => ({ ...result, overview: keepDrafts(previous?.overview, result.overview, drafts.current) }));
      } catch { if (active) setFailed(true); } finally { if (active) setLoading(false); }
    }
    void read(); return () => { active = false; };
  }, [demo, revision, drafts]);
  return children({ report, loading, failed });
}

export function Duplicates({ items, reject, outcome, busy }: { items: DuplicateCandidate[]; reject: (items: DuplicateCandidate[]) => Promise<boolean>; outcome: BatchOutcome | null; busy: boolean }) {
  const { lang } = useLanguage(); const c = experienceCopy[lang], b = batchCopy[lang];
  const [preview, setPreview] = useState(false);
  if (!items.length && !outcome) return null;
  return <section className="admin-batch" aria-label={b.title}><div className="admin-batch-line"><p>{items.length ? b.found(items.length) : b.none}</p>{items.length > 0 && <button type="button" aria-expanded={preview} onClick={() => setPreview(v => !v)}>{preview ? b.hide : b.preview}</button>}</div>
    {outcome && <div role="status"><p>{b.done(outcome.done)}</p>{outcome.skipped.length > 0 && <p>{b.skipped(outcome.skipped.length)}{outcome.skipped.join('、')}</p>}{outcome.stopped && <p>{b.stopped(outcome.stopped.name)}</p>}</div>}
    {preview && items.length > 0 && <><p className="admin-muted">{b.intro}</p><table className="admin-batch-table"><thead><tr><th>{c.streams}</th><th>{c.position}</th><th>{b.candidate}</th><th>{b.existing}</th></tr></thead><tbody>{items.map(d => <tr key={d.id}><td>{d.streamTitle || d.video}</td><td>{d.position}</td><td>{d.name}<small>{d.artist || '—'}</small></td><td>{d.existing.name}<small>{d.existing.artist}</small></td></tr>)}</tbody></table>
      <button type="button" disabled={busy} onClick={async () => { if (await reject(items)) setPreview(false); }}>{b.reject(items.length)}</button></>}</section>;
}
