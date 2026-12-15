'use client';
import { useCallback, useEffect, useId, useRef, useState } from 'react';
import { browserClient } from '@/utils/archive/supabaseBrowser';
import { boundedFetch, adminErrorMessage } from '@/utils/archive/adminRequest.mjs';
import type { Dashboard, Stream, Talent } from '@/modules/archive/types';
import { parseTimestamp, videoIdFromUrl } from '@/modules/archive/ingestion.mjs';
import { CandidateForm, MachineEnd, SongManager, ImageImport } from './forms';
import { Comparison, ConfirmDialog, DraftContext, DraftForm, Technical, OcrRows, readResponse, useAdminCopy, usePinned, values, timestamp, type Command, type Run } from './ui';
import { adminCopy, type CopyKey } from './copy';
import { demoDashboard, demoCommand } from './demoData';
import QualityPanel, { Duplicates, type BatchOutcome } from './QualityPanel';
import Overview, { exclusionCopy, overviewCopy } from './Overview';
import { ImportAlert } from './ImportStatus';
import StreamDetails from './StreamDetails';
import Settings, { type SettingKey } from './Settings';
import SavedResult, { type SavedRecord } from './SavedResult';
import { experienceCopy } from '@/utils/archive/experienceCopy';
import { projectStreams } from '@/utils/archive/publicStreams';
import { backfillBacklog } from '@/modules/analytics/analysis.mjs';
import { inspectQuality, publishable, unpackQuality, type DuplicateCandidate, type Publishing, type WorkspaceReport } from '@/modules/archive/quality';
import './admin.css';

type Failure = Error & { current?: Record<string, unknown>; status?: number; uncertain?: boolean; requestId?: string };
// The most rows archive_publish_batch accepts.
const publishSize = 50;
type Section = 'streams' | 'songs' | 'settings';
const sections: [Section, CopyKey][] = [['streams', '直播'], ['songs', '歌曲庫'], ['settings', '設定']];
// Streams saved before talents existed belong to CULUA.
const onlyCulua: Talent[] = [{ id: 'culua', name: 'CULUA', channel_id: '', activation_at: null, coverage_since: null, version: 1 }];
const sensitive: Record<string, CopyKey> = { candidate_reject: '排除此候選', alias_add: '核准別名', alias_revoke: '撤銷別名核准', member_revoke: '撤銷存取', revision_restore: '還原修改前內容', enable_auto_publish: '自動更新', talent_activate: '從現在開始收錄' };

export default function Admin({ authenticated, allowed, demo = false, configured = true }: { authenticated: boolean; allowed: boolean; demo?: boolean; configured?: boolean }) {
  const { t, known, songName, lang } = useAdminCopy();
  const c = experienceCopy[lang];
  const [result, setResult] = useState<SavedRecord | null>(null);
  const [targetSong, setTargetSong] = useState('');
  const [scenario, setScenario] = useState('normal');
  const [preview, setPreview] = useState(false);
  const receipt = useRef<unknown>(null);
  const demoFailure = useRef(false);
  const writeForm = useRef<HTMLFormElement | null>(null);
  const [data, setData] = useState<Dashboard | null>(demo ? demoDashboard() : null);
  const sample = useRef<Dashboard | null>(demo ? demoDashboard() : null);
  const heading = useRef<HTMLHeadingElement>(null);
  const lastSection = useRef<Section>('streams');
  const [video, setVideo] = useState(''), [expanded, setExpanded] = useState(false), [adding, setAdding] = useState(false), [section, setSection] = useState<Section>('streams'), [tab, setTab] = useState<SettingKey | ''>('');
  // The stream whose complete rows are in data; before that, data holds at most a truncated sample of them.
  const [loaded, setLoaded] = useState(''), [reloads, setReloads] = useState(0);
  const [busy, setBusy] = useState(false), [message, setMessage] = useState(''), [error, setError] = useState('');
  const [pending, setPending] = useState<string | null>(null), [conflict, setConflict] = useState<{ draft: Record<string, unknown>; current: Record<string, unknown> } | null>(null);
  const [confirmation, setConfirmation] = useState<{ title: CopyKey; detail: string; action?: string; resolve: (value: boolean) => void } | null>(null);
  const [batch, setBatch] = useState<BatchOutcome | null>(null);
  const [saved, setSaved] = useState(0), [dirtyIds, setDirtyIds] = useState<Set<string>>(new Set()), [newEpoch, setNewEpoch] = useState(0);
  const dirtyRef = useRef(new Set<string>()), submitted = useRef<HTMLFormElement | null>(null), sequence = useRef(0), lock = useRef(false);
  const lastWrite = useRef<Record<string, unknown> | null>(null), pendingWork = useRef<(() => Promise<unknown>) | null>(null), retrying = useRef(false), wrote = useRef(false);
  const versions = useRef(new Map<string, number>());
  const resolvedVersions = useRef(new Map<string, number>());
  const stoppedNames = useRef(new Map<string, string>());
  const recordKey = (id: string, version: number) => { if (!dirtyIds.has(id) || !versions.current.has(id)) versions.current.set(id, version); return `${id}:${versions.current.get(id)}`; };
  const dirty = useCallback((id: string, value: boolean) => {
    const next = new Set(dirtyRef.current); if (value) next.add(id); else next.delete(id);
    dirtyRef.current = next; setDirtyIds(next);
  }, []);
  const submit = useCallback((form: HTMLFormElement) => { submitted.current = form; queueMicrotask(() => { if (!lock.current) submitted.current = null; }); }, []);
  const leave = () => dirtyRef.current.size === 0 || window.confirm(t('尚未儲存。離開會捨棄修改，確定離開？'));
  useEffect(() => {
    const before = (event: BeforeUnloadEvent) => { if (dirtyRef.current.size) { event.preventDefault(); event.returnValue = ''; } };
    const navigation = (event: MouseEvent) => { const link = (event.target as HTMLElement).closest('a[href]'); if (link && !link.getAttribute('href')!.startsWith('#') && !link.hasAttribute('download') && link.getAttribute('target') !== '_blank' && dirtyRef.current.size && !window.confirm(t('尚未儲存。離開會捨棄修改，確定離開？'))) event.preventDefault(); };
    window.addEventListener('beforeunload', before); document.addEventListener('click', navigation, true);
    return () => { window.removeEventListener('beforeunload', before); document.removeEventListener('click', navigation, true); };
  }, [lang, t]);
  const load = useCallback(async (targetVideo?: string) => {
    if (demoFailure.current) { demoFailure.current = false; throw new Error('Reload unavailable'); }
    const current = ++sequence.current, target = targetVideo || video;
    const fresh = demo ? structuredClone(sample.current!) : await readResponse(await boundedFetch(`/api/admin${target ? `?video=${target}` : ''}`, { cache: 'no-store' }));
    if (current !== sequence.current) return;
    setLoaded(target);
    setData((previous: Dashboard | null) => {
      if (!previous) return fresh;
      for (const table of ['candidates', 'performances', 'songs', 'streams'] as const) {
        const rows = fresh[table] as { id?: string; video_id?: string }[];
        for (const row of previous[table]) {
          const id = 'id' in row ? row.id : row.video_id;
          if (dirtyRef.current.has(id) && !rows.some(r => (r.id || r.video_id) === id)) rows.push(row);
        }
      }
      return fresh;
    });
  }, [video, demo]);
  useEffect(() => { if (allowed && configured) load().catch(e => setError(previous => previous || e.message)); }, [allowed, configured, load]);
  useEffect(() => {
    if (section === lastSection.current) return;
    lastSection.current = section;
    heading.current?.focus({ preventScroll: true });
    heading.current?.closest('.admin-shell')?.scrollIntoView?.({ block: 'start', behavior: 'instant' });
  }, [section]);
  const confirm = (title: CopyKey, detail: string, action?: string) => new Promise<boolean>(resolve => setConfirmation({ title, detail, action, resolve }));
  const rawCommand: Command = async (name, input) => {
    const record = String(input.id || input.video_id || '');
    const formVersion = submitted.current?.dataset.version;
    if (input.version !== undefined && formVersion) input = { ...input, version: Number(formVersion) };
    if (resolvedVersions.current.has(record)) input = { ...input, version: resolvedVersions.current.get(record) };
    wrote.current = true;
    const request_id = retrying.current && lastWrite.current?.request_id ? String(lastWrite.current.request_id) : crypto.randomUUID();
    lastWrite.current = { command: name, ...input, request_id };
    if (demo) {
      const result = retrying.current ? receipt.current : demoCommand(sample.current!, name, input); receipt.current = result;
      if (scenario === 'timeout' && !retrying.current) throw Object.assign(new Error('操作失敗'), { uncertain: true, requestId: request_id });
      if (scenario === 'readFailure') demoFailure.current = true;
      return result;
    }
    try { const result = await readResponse(await boundedFetch('/api/admin', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ command: name, input: { ...input, request_id } }) })); resolvedVersions.current.delete(record); receipt.current = result; return result; }
    catch (e) { const failure = e as Failure; if (!failure.status || failure.status >= 500) { failure.uncertain = true; failure.requestId = request_id; } throw failure; }
  };
  const command: Command = async (name, input) => {
    if (name === 'song_save' && input.id) {
      const [title, artist] = [String(input.name).trim(), String(input.artist).trim()];
      const target = data?.songs.find(song => song.id !== input.id && song.name === title && song.artist === artist);
      if (target) {
        const old = data?.songs.find(song => song.id === input.id);
        const effect = { zh: '已有這首歌。所有演唱、候選與別名會移到既有歌曲，舊網址會導向它。前台會立即更新，且無法一鍵還原。', ja: 'この曲は登録済みです。歌唱記録、候補、別名を既存の曲へ移し、旧 URL も転送します。公開ページはすぐに更新され、一括では元に戻せません。', en: 'This song already exists. Its performances, candidates and aliases move to the existing song, and the old URL redirects there. The public site updates at once, and this cannot be undone in one step.' }[lang];
        if (!retrying.current && !await confirm('合併到既有歌曲', `${old?.name} / ${old?.artist} → ${title} / ${artist}\n${effect}`)) throw new Error('cancelled');
        input = { ...input, merge: target.id };
      }
    }
    if (!retrying.current && sensitive[name]) {
      const target = data?.candidates.find(v => v.id === input.id)?.name || data?.aliases.find(v => v.id === input.id)?.name || data?.members.find(v => v.id === input.id)?.email || data?.talents?.find(v => v.id === input.id)?.name || String(input.name || input.revision_id || '');
      const effects: Record<string, [string, string, string]> = {
        candidate_reject: ['將保留歷史並排除此候選，不新增公開演唱。', '履歴を残して候補を除外します。歌唱記録は公開されません。', 'Keeps history and excludes this candidate without publishing a performance.'],
        alias_add: ['此名稱將參與自動比對；不會立即發布歌曲。', 'この表記を自動照合に使用します。曲は直ちに公開されません。', 'Uses this spelling for matching; it does not immediately publish songs.'],
        alias_revoke: ['停止用此別名自動比對；不刪除既有公開演唱。', '別名による照合を停止します。公開済みの歌唱記録は削除しません。', 'Stops matching this alias; existing public performances remain.'],
        member_revoke: ['此成員將失去後台與私人圖片存取權限。', 'このメンバーは管理画面と非公開画像にアクセスできなくなります。', 'Removes this member’s access to the dashboard and private images.'],
        revision_restore: ['還原此修訂前的內容，並記錄新的修改歷史；可能影響前台。', '変更前の内容を復元し、新しい履歴を記録します。公開内容に影響する場合があります。', 'Restores the previous values and records a new revision; public content may change.'],
        talent_activate: ['只收錄從現在起的新歌枠，之前的直播不會補收。worker 每天會為這位歌手的新直播建立歌曲候選，待審量會增加。候選依目前的自動發布設定處理：自動發布未開啟時，一律人工審核後才公開。', '今後の新しい歌枠のみを収録し、過去の配信は補完しません。worker が毎日この歌い手の新しい配信の曲候補を作成し、確認待ちが増えます。候補は現在の自動公開設定に従い、自動公開がオフの間はすべて確認後に公開されます。', 'Collects only singing streams from now on; earlier streams are not backfilled. The worker creates song candidates for this singer’s new streams daily, so the review queue grows. Candidates follow the current auto-publish setting: while it is off, every candidate is published only after review.'],
        enable_auto_publish: ['完成七天試運轉後，符合規則的候選才可自動發布。', '7日間の試運転後、条件を満たす候補を自動公開できます。', 'After the seven-day trial, eligible candidates may be published automatically.'],
      };
      if (!await confirm(sensitive[name], `${c.confirmRecord}: ${target || t(sensitive[name])}\n${effects[name]?.[lang === 'zh' ? 0 : lang === 'ja' ? 1 : 2] || c.impact}`)) throw new Error('cancelled');
    }
    return rawCommand(name, input);
  };
  const settleBatch = (outcome: BatchOutcome, rows: { id: string; name: string }[], value: unknown): BatchOutcome => {
    const published = (value as { published?: string[] } | null)?.published || [];
    const left = outcome.command === 'candidate_publish_batch' ? rows.filter(row => !published.includes(row.id)) : [];
    return { ...outcome, done: outcome.done + rows.length - left.length, skipped: [...outcome.skipped, ...left.map(row => songName(row.name))] };
  };
  // Returns the stream to load next. Undefined keeps the open one, whose editors must survive a write made elsewhere.
  const finishWrite = (value: unknown): string | undefined => {
    if (!lastWrite.current) return;
    const name = String(lastWrite.current.command);
    const settled = lastWrite.current.id;
    if (name === 'candidate_publish_batch') setBatch(b => b?.stopped ? { ...settleBatch(b, (lastWrite.current?.items as { id: string }[] || []).map(item => ({ ...item, name: stoppedNames.current.get(item.id) || '' })), value), stopped: null } : b);
    else setBatch(b => b && b.command === name && b.stopped?.id === settled ? { ...b, done: b.done + 1, stopped: null } : b);
    const form = writeForm.current;
    if (form) { form.dataset.dirty = 'false'; dirty(form.dataset.record || form.dataset.draftId || '', false); }
    setSaved(n => n + 1);
    if (!['stream_save', 'song_save', 'candidate_save', 'candidate_publish', 'candidate_reject', 'performance_save'].includes(name)) return;
    const raw = value && typeof value === 'object' && ('id' in value || 'video_id' in value) ? value as Record<string, unknown> : {};
    const relatedSong = name === 'performance_save' ? data?.songs.find(s => s.id === raw.song_id || s.id === lastWrite.current?.song_id) : undefined;
    const savedValues: Record<string, unknown> = { ...lastWrite.current, ...raw, ...(relatedSong ? { name: relatedSong.name, artist: relatedSong.artist } : {}) };
    const record = { command: name, values: savedValues };
    setResult(record);
    if (name === 'song_save' && savedValues.id) setTargetSong(String(savedValues.id));
    const saved = name === 'stream_save' && savedValues.video_id ? String(savedValues.video_id) : '';
    const show = saved && (saved === video || !dirtyRef.current.size) ? saved : undefined;
    if (saved && saved !== video) setAdding(false);
    if (show) { setVideo(show); setExpanded(true); }
    if (Object.keys(raw).length) setData(previous => {
      if (!previous) return previous;
      const table = name === 'stream_save' ? 'streams' : name === 'song_save' ? 'songs' : name === 'performance_save' ? 'performances' : 'candidates';
      const idKey = table === 'streams' ? 'video_id' : 'id';
      const rows = previous[table];
      return { ...previous, [table]: [...rows.filter(row => String((row as unknown as Record<string, unknown>)[idKey]) !== String(raw[idKey]) && !(name === 'song_save' && 'id' in row && row.id === settled)), raw] };
    });
    if (name === 'candidate_save' && lastWrite.current.create) setNewEpoch(n => n + 1);
    return show;
  };
  const run: Run = async work => {
    if (lock.current || (pending && !retrying.current)) return false;
    lock.current = true; setBusy(true); setError(''); setMessage(''); setResult(null); setConflict(null); pendingWork.current = work; wrote.current = false;
    if (!retrying.current) { setBatch(null); lastWrite.current = null; receipt.current = null; writeForm.current = submitted.current; }
    let completed = false, show: string | undefined;
    try {
      await work(); completed = true; if (wrote.current) show = finishWrite(receipt.current); setPending(null); setMessage('操作完成');
      if (!wrote.current && submitted.current) { const form = submitted.current; const next = saved + 1; form.dataset.saved = String(next); form.dataset.dirty = 'false'; dirty(form.dataset.record || form.dataset.draftId || '', false); setSaved(next); }
      await load(show);
      return true;
    } catch (e) {
      const failure = e as Failure;
      if (failure.message !== 'cancelled') setError(completed ? '已儲存，清單更新失敗。請重新讀取資料。' : failure.message || '操作失敗');
      if (failure.status === 409) setConflict({ draft: lastWrite.current || {}, current: failure.current || { deleted: true } });
      if (failure.uncertain) setPending(failure.requestId || String(lastWrite.current?.request_id || ''));
      return false;
    } finally { submitted.current = null; lock.current = false; setBusy(false); }
  };
  // Publishing sends 50 songs per write and the server skips conflicting rows; other commands send one row per write,
  // and a conflict skips that row. Each write has its own request ID. Any other failure stops the batch,
  // and an unconfirmed one leaves only that write to confirm or retry with the same ID.
  // Re-read right before writing, so a row changed since the preview is skipped rather than written.
  const currentReport = async () => {
    return demo ? inspectQuality(sample.current!) : unpackQuality(await readResponse(await boundedFetch('/api/admin/quality', { cache: 'no-store' })));
  };
  const runBatch = async (name: BatchOutcome['command'], items: { id: string; version: number; name: string }[], eligible: (report: WorkspaceReport) => { id: string; version: number }[], purpose?: BatchOutcome['purpose']) => {
    const outcome: BatchOutcome = { command: name, purpose, done: 0, skipped: [], stopped: null };
    const size = name === 'candidate_publish_batch' ? publishSize : 1;
    const send = (rows: typeof items) => rawCommand(name, size > 1 ? { items: rows.map(({ id, version }) => ({ id, version })) } : { id: rows[0].id, version: rows[0].version });
    let stuck: typeof items = [];
    setBatch(null);
    await run(async () => {
      const still = new Map(eligible(await currentReport()).map(row => [row.id, row.version]));
      const current = items.filter(item => still.get(item.id) === item.version);
      outcome.skipped = items.filter(item => still.get(item.id) !== item.version).map(item => songName(item.name));
      for (let i = 0; i < current.length; i += size) {
        const rows = current.slice(i, i + size);
        try { Object.assign(outcome, settleBatch(outcome, rows, await send(rows))); setBatch({ ...outcome }); }
        catch (e) { if (size === 1 && (e as Failure).status === 409) { outcome.skipped.push(songName(rows[0].name)); continue; } outcome.stopped = rows[0]; stuck = rows; throw e; }
      }
      wrote.current = false;
    });
    stoppedNames.current = new Map(stuck.map(row => [row.id, row.name]));
    if (stuck.length) pendingWork.current = () => send(stuck);
    setBatch(outcome);
    if (outcome.done || outcome.skipped.length) setSaved(n => n + 1);
  };
  const rejectDuplicates = async (items: DuplicateCandidate[]) => {
    if (lock.current || pending || !items.length) return false;
    const effect = [`將逐筆排除 ${items.length} 筆候選，並保留修改歷史。這些位置已有同名的公開演唱，前台內容不變。`, `${items.length} 件の候補を1件ずつ除外し、履歴を残します。同じ位置に同名の公開済み歌唱記録があるため、公開ページは変わりません。`, `Excludes ${items.length} review items one at a time and keeps their history. Each position already has a public performance of the same song, so the public site does not change.`][lang === 'zh' ? 0 : lang === 'ja' ? 1 : 2];
    if (!await confirm('批次排除重複候選', `${c.confirmRecord}: ${items.length}
${effect}`)) return false;
    await runBatch('candidate_reject', items, report => report.duplicates);
    return true;
  };
  const publishSongs = async (picked: Publishing[]) => {
    if (lock.current || pending || !picked.length) return;
    const o = overviewCopy[lang];
    const groups = [...new Set(picked.map(p => p.stream))].map(s => { const songs = picked.filter(p => p.stream === s); return [`${s.date.slice(0, 10)} ${s.title}: ${o.songs(songs.length)}`, ...songs.map(p => `${p.song.position}. ${songName(p.song.candidate!.name)} — ${p.song.candidate!.artist || '—'}`), ''].join('\n'); });
    const check = picked.filter(p => p.song.state === 'check').map(p => p.song.candidate!.name), fresh = picked.filter(p => p.song.state === 'new').length;
    if (!await confirm('批次發布歌曲', [o.confirm(picked.length), ...(fresh ? [o.confirmNew(fresh)] : []), '', ...groups, ...(check.length ? [o.confirmCheck(check.length) + check.join('、')] : [])].join('\n').trim(), o.publishCount(picked.length))) return;
    // A song that needs more care than the confirmation said is skipped.
    const confirmed = new Map(picked.map(p => [p.song.id, p.song.state]));
    await runBatch('candidate_publish_batch', picked.map(p => p.song.candidate!), report => report.overview.streams.flatMap(s => s.songs.filter(song => publishable(song) && (song.state === 'ready' || song.state === confirmed.get(song.id))).map(song => song.candidate!)));
  };
  const excludeSegments = async (picked: Publishing[]) => {
    if (lock.current || pending || !picked.length) return;
    const e = exclusionCopy[lang];
    const groups = [...new Set(picked.map(p => p.stream))].map(stream => [
      `${stream.date.slice(0, 10)} ${stream.title} · ${e.count(picked.filter(p => p.stream === stream).length)}`,
      ...picked.filter(p => p.stream === stream).map(p => `${p.song.position}. ${songName(p.song.candidate!.name)} — ${p.song.candidate!.artist || '—'} · ${timestamp(p.song.candidate!.timestamp_seconds) || '—'}`), '',
    ].join('\n'));
    if (!await confirm('批次排除非歌曲片段', [e.confirm(picked.length), '', ...groups].join('\n').trim(), e.action(picked.length))) return;
    await runBatch('candidate_reject', picked.map(p => p.song.candidate!), report => report.overview.streams.flatMap(stream => stream.songs.filter(song => song.candidate?.status === 'review' && !dirtyRef.current.has(song.id)).map(song => song.candidate!)), 'non-song');
  };
  const reload = async () => { setReloads(n => n + 1); setResult(null); setError(''); try { await load(); setMessage('資料已重新讀取'); } catch (e) { setError((e as Error).message); } };
  const confirmPending = async () => {
    if (lock.current) return; lock.current = true; setBusy(true); setError('');
    try {
      const result = demo ? { found: true, result: receipt.current } : await readResponse(await boundedFetch(`/api/admin?request=${pending}`, { cache: 'no-store' }));
      if (!result.found) { setMessage('目前尚無已提交結果；操作可能仍在執行，請稍後再次確認。'); return; }
      setPending(null); const show = finishWrite(result.result); setMessage('已確認操作完成。'); try { await load(show); } catch { setError('已確認操作完成，清單更新失敗。請重新讀取資料。'); }
    } catch (e) { setError((e as Error).message); } finally { lock.current = false; setBusy(false); }
  };
  const login = async () => { try { const result = await browserClient().auth.signInWithOAuth({ provider: 'google', options: { redirectTo: `${window.location.origin}/auth/callback`, scopes: 'openid email profile' } }); if (result.error) throw result.error; } catch (e) { setError((e as Error).message); } };
  const signout = async () => { if (!leave() || demo) return; try { const result = await browserClient().auth.signOut(); if (result.error) throw result.error; window.location.reload(); } catch (e) { setError((e as Error).message); } };
  const errorKey = adminErrorMessage(error);
  const translatedError = Object.values(adminCopy).some(pair => pair.includes(error)) ? error : known(errorKey);
  const notice = error && <div role="alert" className="admin-warning"><p>{translatedError}</p>{!(errorKey in adminCopy) && <Technical>{error}</Technical>}</div>;
  if (!configured || !authenticated || !allowed) return <section className="admin-shell admin-entry"><h1>{t(!configured ? '歌單工作台' : authenticated ? '此帳號尚未受邀' : '共同維護歌單')}</h1><p>{t(!configured ? '後台尚未啟用。請聯絡網站擁有者完成設定。' : authenticated ? '請由網站擁有者將你的 Google 信箱加入協作者名單，再重新登入。' : '使用受邀的 Google 帳號登入，新增歌曲、校正圖片辨識與發布直播歌單。')}</p>{configured && <button className="admin-primary" onClick={authenticated ? signout : login}>{t(authenticated ? '登出' : '使用 Google 登入')}</button>}{notice}</section>;
  const stream = data?.streams.find(s => s.video_id === video);
  const talents = data?.talents?.length ? data.talents : onlyCulua;
  const talentName = (id?: string) => talents.find(talent => talent.id === (id || 'culua'))?.name || id || 'CULUA';
  const backlog = backfillBacklog(data?.streams || []);
  const clear = () => { setResult(null); setMessage(''); };
  const go = (next: Section, setting: SettingKey | '' = '') => { if (busy || pending || (next === section && !setting) || !leave()) return; setSection(next); setTab(setting); setAdding(false); clear(); };
  const openStream = (id: string) => { if (id === video) { setExpanded(!expanded); return; } if (!leave()) return; setVideo(id); setExpanded(true); setConflict(null); setError(''); clear(); };
  return <DraftContext.Provider value={{ dirty, submit, saved, leave }}><section className="admin-shell">
    <header className="admin-heading"><p className="admin-brand">{t('歌單工作台')}{data && <small>{t(data.role === 'owner' ? '擁有者' : '協作者')}</small>}</p>
      <nav id="admin-navigation" aria-label={t('管理功能')}>{sections.map(([key, label]) => <button key={key} disabled={busy || !!pending} aria-current={section === key ? 'page' : undefined} onClick={() => go(key)}>{t(label)}</button>)}</nav>
      <div className="admin-tools"><button disabled={busy} onClick={reload}>{t('重新讀取資料')}</button>{!demo && <button onClick={signout}>{t('登出')}</button>}</div></header>
    {demo && <p className="admin-demo">{t('展示模式：所有操作只修改假資料，不會寫入正式後台。')}</p>}
    <main className="admin-main" aria-labelledby="admin-page-title" aria-busy={busy}>
    <h1 id="admin-page-title" ref={heading} tabIndex={-1} className={section === 'streams' ? 'admin-hidden-title' : undefined}>{t(sections.find(([key]) => key === section)![1])}</h1>
    {section !== 'streams' && <p className="admin-page-intro">{section === 'songs' ? c.songsIntro : c.managementIntro}</p>}
    <div className="admin-alerts">{notice}
    {pending && <div role="alert" className="admin-conflict"><p>{t('操作結果尚未確認。識別碼：')}{pending}</p><button disabled={busy} onClick={confirmPending}>{t('確認操作結果')}</button><button disabled={busy} onClick={async () => { const work = pendingWork.current; if (!work) return; retrying.current = true; try { await run(work); } finally { retrying.current = false; } }}>{t('以同一識別碼重試')}</button></div>}
    {conflict && <div role="alert" className="admin-conflict"><p>{t('資料已更新或刪除。你的草稿尚未儲存，請比對後載入最新資料並重新確認。')}</p><Comparison before={conflict.draft} after={conflict.current}/><button onClick={reload}>{t('載入最新資料')}</button>{!conflict.current.deleted && typeof conflict.current.version === 'number' && <button onClick={() => { resolvedVersions.current.set(String(conflict.draft.id || conflict.draft.video_id), Number(conflict.current.version)); setConflict(null); setMessage('重新確認並儲存'); }}>{t('重新確認並儲存')}</button>}</div>}</div>
    {(busy || result || (message && !(batch && message === '操作完成'))) && <div className="admin-toast">{busy ? <p role="status">{t('處理中…')}</p> : <>{message && !(result && message === '操作完成') && <p role="status" className="admin-message">{known(message)}</p>}
      {result && data && <SavedResult record={result} demo={demo} hasPublic={result.command === 'candidate_publish' || data.performances.some(p => p.published && (result.values.video_id ? p.video_id === result.values.video_id : p.song_id === result.values.id))} issues={inspectQuality(data).items.find(i => i.id === String(result.values.id || result.values.video_id))?.codes || []}/>}<button type="button" onClick={clear}>{t('關閉')}</button></>}</div>}
    {!data && <div className="admin-card"><p role="status">{t(error ? '讀取失敗' : '正在載入角色與資料…')}</p></div>}
    {data && <fieldset disabled={busy || !!pending} className="admin-work">
    {section === 'streams' && <QualityPanel demo={demo ? data : undefined} revision={saved + reloads} drafts={dirtyRef}>{state => <Overview {...state} dirty={dirtyIds} talentName={talentName} demo={demo} outcome={batch?.command === 'candidate_publish_batch' || batch?.purpose === 'non-song' ? batch : null} publish={publishSongs} exclude={excludeSegments}
      video={video} expanded={expanded} open={openStream} adding={adding} setAdding={next => { if (next || leave()) setAdding(next); }}
      newStream={<StreamForm talents={talents} run={run} command={command}/>}
      notices={<><ImportAlert jobs={data.jobs} open={() => go('settings', 'jobs')}/>{backlog.total > 0 && <p className="admin-backlog admin-muted">{t('補抓直播：{waiting} 部等待留言掃描、{commentsDisabled} 部留言已關閉、{stopped} 部已停止，共 {total} 部').replace(/\{(\w+)\}/g, (_, k: keyof typeof backlog) => String(backlog[k]))}</p>}{data.role === 'owner' && <Duplicates items={!state.loading && !state.failed && state.report?.duplicates || []} reject={rejectDuplicates} outcome={batch?.command === 'candidate_reject' && !batch.purpose ? batch : null} busy={busy || !!pending}/>}</>}
      songForm={(song, stream) => { const own = song.candidate!; const live = data.candidates.find(x => x.id === own.id); const candidate = live && live.version > own.version ? live : own; const record = data.streams.find(x => x.video_id === stream.video), segments = data.evidence.find(x => x.video_id === stream.video && x.kind === 'media')?.segments?.segments; return <>{record && segments && <MachineEnd candidate={candidate} others={data.candidates.filter(x => x.video_id === stream.video)} stream={record} segments={segments} command={command} run={run}/>}<CandidateForm key={recordKey(candidate.id, candidate.version)} candidate={candidate} occupied={song.codes.includes('position')} duration={stream.duration} video={stream.video} command={command} run={run}/></>; }}
      details={row => <StreamDetails key={row.video} stream={row} data={data} ready={loaded === row.video} failed={!!error} epoch={newEpoch} recordKey={recordKey} command={command} run={run}
        streamForm={stream && <StreamForm key={recordKey(stream.video_id, stream.version)} stream={stream} talents={talents} run={run} command={command}/>}
        sources={demo ? <DemoSources video={video} command={command} run={run}/> : <ImageImport video={video} evidence={data.evidence} command={command} run={run}/>}/>}/>}</QualityPanel>}
    {section === 'songs' && <SongManager selected={targetSong} setSelected={setTargetSong} recordKey={recordKey} songs={data.songs} aliases={data.aliases} command={command} run={run}/>}
    {section === 'settings' && <Settings data={data} tab={tab} open={next => { if (leave()) setTab(tab === next ? '' : next); }} demo={demo} recordKey={recordKey} command={command} run={run}/>}
    {demo && <details className="admin-card admin-demo-controls"><summary>{c.demoOptions}</summary><label>{c.demoRole}<select value={data.role} onChange={e => { if (!leave()) return; sample.current!.role = e.target.value as 'owner' | 'editor'; void reload(); }}><option value="editor">{c.editor}</option><option value="owner">{c.owner}</option></select></label><label>{c.demoScenario}<select value={scenario} onChange={e => setScenario(e.target.value)}><option value="normal">{c.normal}</option><option value="readFailure">{c.readFailure}</option><option value="timeout">{c.timeout}</option></select></label><button onClick={() => { if (!leave()) return; sample.current = demoDashboard(); setData(structuredClone(sample.current)); setAdding(false); setVideo(''); setResult(null); setPending(null); setBatch(null); setTargetSong(''); setNewEpoch(n => n + 1); setScenario('normal'); setSection('streams'); }}>{c.reset}</button><button onClick={() => setPreview(v => !v)}>{c.demoPublic}</button>{preview && projectStreams(data.streams, data.performances, data.songs).map(s => <div key={s.videoId}><h3>{s.title}</h3><p>{s.count ? `${c.count} ${s.count} ${s.count === 1 ? c.unitSingle : c.unit}` : c.empty}</p><ol>{s.songs.map(p => <li key={p.id}>{p.name} · {p.artist} · {p.version.timestamp}</li>)}</ol></div>)}</details>}
    </fieldset>}
    </main>
    {confirmation && <ConfirmDialog detail={confirmation.detail} action={confirmation.action} title={t(confirmation.title)} cancel={() => { confirmation.resolve(false); setConfirmation(null); }} accept={() => { confirmation.resolve(true); setConfirmation(null); }}/>}
  </section></DraftContext.Provider>;
}

function StreamForm({ stream: incoming, talents, run, command }: { stream?: Stream; talents: Talent[]; run: Run; command: Command }) {
  const stream = usePinned(incoming); const { t, lang } = useAdminCopy();
  const [invalid, setInvalid] = useState(''); const errorId = useId();
  return <DraftForm data-record={stream?.video_id} data-version={stream?.version} className="admin-card admin-grid" onSubmit={e => { e.preventDefault(); const f = values(e.currentTarget); const id = videoIdFromUrl(String(f.video)); const length = String(f.duration).trim(), duration = /^[1-9]\d*$/.test(length) ? Number(length) : parseTimestamp(length); const wrong = !id ? 'video' : length && !duration ? 'duration' : ''; setInvalid(wrong); if (wrong) { (e.currentTarget.elements.namedItem(wrong) as HTMLInputElement).focus(); return; } run(() => command('stream_save', { video_id: id, title: f.title, stream_date: f.date, duration, talent_id: f.talent, version: stream?.version })); }}>{!stream && <h2>{t('新增直播')}</h2>}<p>{experienceCopy[lang].streamImpact}</p><label>{t('YouTube 網址')}<input name="video" required defaultValue={stream ? `https://www.youtube.com/watch?v=${stream.video_id}` : ''} readOnly={!!stream} aria-invalid={invalid === 'video'} aria-describedby={invalid === 'video' ? errorId : undefined}/>{invalid === 'video' && <span id={errorId} role="alert">{t('請提供有效的 YouTube 網址')}</span>}</label><label>{t('歌手')}<select name="talent" defaultValue={stream?.talent_id || 'culua'}>{talents.map(talent => <option key={talent.id} value={talent.id}>{talent.name}</option>)}</select></label><label>{t('標題')}<input name="title" required defaultValue={stream?.title}/></label><label>{t('直播日期')}<input name="date" type="date" required defaultValue={stream?.stream_date.slice(0, 10)}/></label><label>{t('影片長度')}<input name="duration" placeholder="1:30:00" defaultValue={timestamp(stream?.duration || null)} aria-invalid={invalid === 'duration'} aria-describedby={invalid === 'duration' ? errorId : undefined}/>{invalid === 'duration' && <span id={errorId} role="alert">{t('時間格式需為 mm:ss 或 hh:mm:ss')}</span>}</label><button className="admin-primary">{t('儲存直播')}</button>{stream && <button type="button" onClick={() => run(() => command('stream_retry', { video_id: stream.video_id }))}>{t('重新排入留言掃描')}</button>}</DraftForm>;
}

function DemoSources({ video, command, run }: { video: string; command: Command; run: Run }) {
  const { t } = useAdminCopy(); const [text, setText] = useState('深海少女／ゆうゆ\nサンプル曲／Sample artist');
  return <div className="admin-card"><h3>{t('圖片辨識與校正')}</h3><div className="admin-demo-image" role="img" aria-label={t('原始 set list 圖片')}>SETLIST<br/>深海少女<br/>サンプル曲</div><button onClick={() => setText('深海少女／ゆうゆ\nサンプル曲／Sample artist')}>{t('執行免費 OCR')}</button><p>{t('展示模式：所有操作只修改假資料，不會寫入正式後台。')}</p><DraftForm data-record={`ocr:${video}`} onSubmit={e => { e.preventDefault(); run(() => command('source_ocr', { id: 'demo-source', video_id: video, songs: text.split('\n').filter(Boolean).map((line, i) => { const [name, artist = ''] = line.split('／'); return { position: i + 1, name, artist }; }) })); }}><OcrRows text={text} change={setText}/><details><summary>{t('整段文字編輯')}</summary><label>{t('校正結果（一行一首，可用「曲名／歌手」）')}<textarea rows={6} value={text} onChange={e => setText(e.target.value)}/></label></details><button disabled={!text.trim()}>{t('建立待審歌曲（不會自動發布）')}</button></DraftForm></div>;
}
