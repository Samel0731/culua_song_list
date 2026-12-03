'use client';
import { useEffect, useState } from 'react';
import { useLanguage } from '@/context/LanguageContext';
import { experienceCopy, issueLabels } from '@/utils/archive/experienceCopy';
import { inspectQuality, issueCodes, type DuplicateCandidate, type QualityData, type QualityIssue, type QualityReport } from '@/utils/archive/quality';
import { boundedFetch } from '@/utils/archive/adminRequest.mjs';

export type BatchOutcome = { rejected: number; skipped: string[]; stopped: DuplicateCandidate | null };
const batchCopy = {
  zh: { title: '重複候選', intro: '這些待審候選所在的演唱順序，已有同名的公開演唱。排除只會關閉候選並保留歷史，不改變前台。', none: '目前沒有可批次排除的重複候選。', other: '其餘「演唱順序已被使用」的候選曲名不同，需逐筆人工確認，不會被批次排除。', preview: '預覽重複候選', hide: '收起預覽', candidate: '待審候選', existing: '已公開演唱', reject: (n: number) => `排除這 ${n} 筆候選`, done: (n: number) => `已排除 ${n} 筆。`, skipped: (n: number) => `${n} 筆在預覽後已有變動，已略過：`, stopped: (name: string) => `在「${name}」停止，之後的候選未送出。請先處理上方的訊息，再重新整理後繼續。` },
  ja: { title: '重複した候補', intro: 'これらの確認待ち候補の歌唱順には、同じ曲名の公開済み歌唱記録があります。除外は候補を閉じて履歴を残すだけで、公開ページは変わりません。', none: 'まとめて除外できる重複候補はありません。', other: 'その他の「歌唱順が使用済み」の候補は曲名が異なるため、1件ずつ確認が必要です。まとめて除外されません。', preview: '重複候補をプレビュー', hide: 'プレビューを閉じる', candidate: '確認待ちの候補', existing: '公開済みの歌唱記録', reject: (n: number) => `${n} 件の候補を除外`, done: (n: number) => `${n} 件を除外しました。`, skipped: (n: number) => `${n} 件はプレビュー後に変更されたため、スキップしました：`, stopped: (name: string) => `「${name}」で停止しました。以降の候補は送信していません。上のメッセージを確認し、更新してから続けてください。` },
  en: { title: 'Duplicate review items', intro: 'Each of these review items sits at a setlist position that already has a public performance of the same song. Excluding them only closes the review items and keeps their history; the public site does not change.', none: 'No duplicate review items to exclude.', other: 'The other "position already used" items have a different song name and need individual review; they are not excluded in bulk.', preview: 'Preview duplicates', hide: 'Hide preview', candidate: 'Review item', existing: 'Public performance', reject: (n: number) => `Exclude these ${n} review items`, done: (n: number) => `Excluded ${n}.`, skipped: (n: number) => `${n} changed after the preview and were skipped: `, stopped: (name: string) => `Stopped at “${name}”; later items were not sent. Resolve the message above, then refresh to continue.` },
};

export default function QualityPanel({ demo, video, revision, open, rejectDuplicates, outcome, busy }: { demo?: QualityData; video?: string; revision: number; open: (issue: QualityIssue) => void; rejectDuplicates?: (items: DuplicateCandidate[]) => Promise<boolean>; outcome?: BatchOutcome | null; busy?: boolean }) {
  const { lang } = useLanguage(); const c = experienceCopy[lang]; const b = batchCopy[lang];
  const [showDuplicates, setShowDuplicates] = useState(false);
  const [report, setReport] = useState<QualityReport | null>(null), [error, setError] = useState(false), [loading, setLoading] = useState(true);
  const [reload, setReload] = useState(0), [query, setQuery] = useState(''), [filter, setFilter] = useState(''), [page, setPage] = useState(0);
  useEffect(() => {
    let active = true;
    async function read() {
      setLoading(true); setError(false);
      try {
        let result: QualityReport;
        if (demo) result = inspectQuality(demo);
        else { const response = await boundedFetch('/api/admin/quality', { cache: 'no-store' }); if (!response.ok) throw new Error(); result = await response.json(); if (!Array.isArray(result.items) || !result.complete) throw new Error(); }
        if (active) { setReport(result); setPage(0); }
      } catch { if (active) setError(true); } finally { if (active) setLoading(false); }
    }
    void read(); return () => { active = false; };
  }, [demo, revision, reload]);
  const scope = report?.items.filter(i => !video || i.video === video) || [];
  const duplicates = report?.duplicates?.filter(d => !video || d.video === video) || [];
  const reject = async () => { if (await rejectDuplicates?.(duplicates)) setShowDuplicates(false); };
  const batch = rejectDuplicates && report && !loading && !error && <section className="admin-batch" aria-label={b.title}><h3>{b.title}</h3><p className="admin-muted">{b.intro}</p>
    {outcome && <div role="status"><p>{b.done(outcome.rejected)}</p>{outcome.skipped.length > 0 && <p>{b.skipped(outcome.skipped.length)}{outcome.skipped.join('、')}</p>}{outcome.stopped && <p>{b.stopped(outcome.stopped.name)}</p>}</div>}
    {duplicates.length ? <><button aria-expanded={showDuplicates} onClick={() => setShowDuplicates(v => !v)}>{showDuplicates ? b.hide : `${b.preview} (${duplicates.length})`}</button>
      {showDuplicates && <><table className="admin-batch-table"><thead><tr><th>{c.streams}</th><th>{c.position}</th><th>{b.candidate}</th><th>{b.existing}</th></tr></thead><tbody>{duplicates.map(d => <tr key={d.id}><td>{d.streamTitle || d.video}</td><td>{d.position}</td><td>{d.name}<small>{d.artist || '—'}</small></td><td>{d.existing.name}<small>{d.existing.artist}</small></td></tr>)}</tbody></table>
      <button disabled={busy} onClick={reject}>{b.reject(duplicates.length)}</button></>}</> : <p>{b.none}</p>}
    {scope.filter(i => i.codes.includes('position')).length > duplicates.length && <p className="admin-muted">{b.other}</p>}</section>;
  const rows = scope.filter(i => (!filter || i.codes.some(code => code === filter)) && `${i.title} ${i.video} ${i.streamTitle || ''}`.toLowerCase().includes(query.toLowerCase()));
  return <section className="admin-card" aria-label={c.quality}><h2>{c.quality}</h2><button onClick={() => setReload(n => n + 1)} disabled={loading}>{c.refresh}</button>{loading && <p role="status">{c.loading}</p>}{error && <p role="alert">{c.failed} {c.partial}</p>}{!loading && !error && report && <><p>{c.records}: {scope.length} · {c.problems}: {scope.reduce((n, i) => n + i.codes.length, 0)}</p><p className="admin-muted">{c.complete} · {c.checked}: {new Date(report.checkedAt).toLocaleString(lang === 'zh' ? 'zh-TW' : lang === 'ja' ? 'ja-JP' : 'en-US')}</p>{batch}<div className="admin-grid"><label>{c.searchIssues}<input value={query} onChange={e => { setQuery(e.target.value); setPage(0); }}/></label><label>{c.issue}<select value={filter} onChange={e => { setFilter(e.target.value); setPage(0); }}><option value="">{c.every}</option>{issueCodes.map(code => <option key={code} value={code}>{issueLabels[lang][code]}</option>)}</select></label></div>{rows.slice(page * 20, (page + 1) * 20).map(i => <div className="admin-quality-row" key={`${i.entity}:${i.id}`}><strong>{i.title || i.video}</strong>{i.entity === 'candidate' && <p className="admin-muted">{i.streamTitle || i.video}</p>}<p>{i.codes.map(code => issueLabels[lang][code]).join(' · ')}</p><button onClick={() => open(i)}>{c.fix}</button></div>)}{!rows.length && <p>{c.clear}</p>}{rows.length > 20 && <div><button disabled={page === 0} onClick={() => setPage(p => p - 1)}>{c.prev}</button><span>{page + 1} / {Math.ceil(rows.length / 20)}</span><button disabled={(page + 1) * 20 >= rows.length} onClick={() => setPage(p => p + 1)}>{c.next}</button></div>}</>}</section>;
}
