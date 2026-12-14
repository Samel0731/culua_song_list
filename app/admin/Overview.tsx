'use client';
import { useState, type ReactNode } from 'react';
import { useLanguage } from '@/modules/i18n/LanguageContext';
import { issueLabels } from '@/utils/archive/experienceCopy';
import { publishable, unpublished, type OverviewSong, type OverviewStream } from '@/utils/archive/quality';
import { foldText } from '@/utils/searchText';
import NewSongs from './NewSongs';
import type { BatchOutcome, ReportState } from './QualityPanel';
import { timestamp, useAdminCopy } from './ui';

export type Publishing = { song: OverviewSong; stream: OverviewStream };
const en = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
export const overviewCopy = {
  zh: {
    title: '未發布的歌曲', heading: (s: number, n: number) => `${s} 場直播，${n} 首未發布`, clear: '沒有待發布的候選歌曲', intro: '每一格是一首歌，依演唱順序排列。點一場直播展開。',
    loading: '正在讀取完整歌單…', failed: '無法讀取最新資料，這不代表沒有未發布的歌曲。', stale: '以下是上次讀到的內容，可能已經過期。',
    pick: (n: number) => `選取可發布的 ${n} 首`, search: '搜尋直播、日期或待發布的歌', talents: '依歌手篩選', all: '所有歌手', none: '沒有符合的直播',
    ready: '可發布', new: '新歌', check: '建議先確認', blocked: '需修正', published: '已發布', hidden: '未公開的演唱紀錄',
    left: (n: number) => `${n} 首未發布`, strip: (total: number, n: number) => `共 ${total} 首，${n} 首未發布`, selectStream: (title: string) => `選取「${title}」可發布的歌曲`, selectSong: (name: string) => `選取「${name}」`,
    rival: '同一順序有多筆候選，請先排除或改順序', draft: '有未儲存的修改', edit: '編輯', repair: '修正', close: '收起', listen: (name: string) => `到 YouTube 聽「${name}」`,
    duration: (n: number) => `這場缺少影片長度，${n} 首都還不能發布。補上後儲存即可。`, views: { todo: '待發布', empty: '還沒有歌', fix: '資料有缺', all: '全部直播' }, viewLabel: '選擇要看的直播', elsewhere: (n: number) => `在全部直播找到 ${n} 場`, more: (n: number) => `再顯示 ${n} 場`,
    add: '新增直播', addClose: '取消新增', noSongs: '還沒有歌', nothingLeft: '沒有待發布的歌',
    selected: (s: number, n: number) => `已選 ${s} 場，共 ${n} 首`, unselect: '取消選取', publish: '檢查並發布', publishCount: (n: number) => `發布 ${n} 首`, songs: (n: number) => `${n} 首`,
    confirm: (n: number) => `將分批發布 ${n} 首歌曲，發布後會出現在前台。`, confirmNew: (n: number) => `其中 ${n} 首不在歌曲庫，發布時會加入。`, full: (n: number) => `每次最多發布 ${n} 首，其餘請下一輪再選。`, confirmCheck: (n: number) => `其中 ${n} 首建議先確認：`,
    done: (n: number) => `已發布 ${n} 首。`, skipped: (n: number) => `${n} 首已有變動或無法發布，已略過：`, stopped: (name: string) => `從「${name}」開始的這一批停止，之後的歌曲未送出。請先處理上方的訊息，再繼續發布。`,
  },
  ja: {
    title: '未公開の曲', heading: (s: number, n: number) => `${s} 件の配信に未公開の曲が ${n} 曲`, clear: '公開待ちの候補曲はありません', intro: '1マスが1曲で、歌唱順に並んでいます。配信を選ぶと開きます。',
    loading: 'すべてのセットリストを読み込み中…', failed: '最新のデータを読み込めませんでした。未公開の曲がないという意味ではありません。', stale: '以下は前回読み込んだ内容で、古い可能性があります。',
    pick: (n: number) => `公開できる ${n} 曲を選択`, search: '配信・日付・公開待ちの曲を検索', talents: '歌い手で絞り込み', all: 'すべての歌い手', none: '該当する配信はありません',
    ready: '公開できます', new: '新しい曲', check: '確認をおすすめ', blocked: '修正が必要', published: '公開済み', hidden: '非公開の歌唱記録',
    left: (n: number) => `未公開 ${n} 曲`, strip: (total: number, n: number) => `全 ${total} 曲、未公開 ${n} 曲`, selectStream: (title: string) => `「${title}」の公開できる曲を選択`, selectSong: (name: string) => `「${name}」を選択`,
    rival: '同じ歌唱順に複数の候補があります。除外するか順番を変更してください', draft: '未保存の変更があります', edit: '編集', repair: '修正', close: '閉じる', listen: (name: string) => `YouTube で「${name}」を聴く`,
    duration: (n: number) => `動画の長さが未入力のため、${n} 曲を公開できません。入力して保存してください。`, views: { todo: '公開待ち', empty: '曲が未登録', fix: '情報が不足', all: 'すべての配信' }, viewLabel: '表示する配信', elsewhere: (n: number) => `すべての配信に ${n} 件あります`, more: (n: number) => `さらに ${n} 件を表示`,
    add: '配信を追加', addClose: '追加をやめる', noSongs: '曲が未登録', nothingLeft: '公開待ちの曲はありません',
    selected: (s: number, n: number) => `${s} 件の配信、${n} 曲を選択中`, unselect: '選択を解除', publish: '確認して公開', publishCount: (n: number) => `${n} 曲を公開`, songs: (n: number) => `${n} 曲`,
    confirm: (n: number) => `${n} 曲をまとめて公開します。公開後は公開ページに表示されます。`, confirmNew: (n: number) => `うち ${n} 曲は曲一覧にないため、公開時に追加されます。`, full: (n: number) => `一度に公開できるのは ${n} 曲までです。残りは次の回に選んでください。`, confirmCheck: (n: number) => `うち ${n} 曲は確認をおすすめします：`,
    done: (n: number) => `${n} 曲を公開しました。`, skipped: (n: number) => `${n} 曲は変更されたか公開できないため、スキップしました：`, stopped: (name: string) => `「${name}」から始まるまとまりで停止しました。以降の曲は送信していません。上のメッセージを確認してから続けてください。`,
  },
  en: {
    title: 'Unpublished songs', heading: (s: number, n: number) => `${en(n, 'unpublished song')} in ${en(s, 'stream')}`, clear: 'No review songs left to publish', intro: 'Each block is one song, in setlist order. Select a stream to open it.',
    loading: 'Loading every setlist…', failed: 'The latest data could not be loaded. This does not mean there are no unpublished songs.', stale: 'What follows is the last loaded list and may be out of date.',
    pick: (n: number) => `Select ${en(n, 'ready song')}`, search: 'Search streams, dates or unpublished songs', talents: 'Filter by singer', all: 'All singers', none: 'No matching streams',
    ready: 'Ready', new: 'New song', check: 'Check first', blocked: 'Needs fixing', published: 'Published', hidden: 'Performance not public',
    left: (n: number) => `${n} unpublished`, strip: (total: number, n: number) => `${en(total, 'song')}, ${n} unpublished`, selectStream: (title: string) => `Select publishable songs in “${title}”`, selectSong: (name: string) => `Select “${name}”`,
    rival: 'Several items share this position. Exclude one or change its position', draft: 'Unsaved changes', edit: 'Edit', repair: 'Fix', close: 'Close', listen: (name: string) => `Listen to “${name}” on YouTube`,
    duration: (n: number) => `The video duration is missing, so ${en(n, 'song')} cannot be published yet. Add it and save.`, views: { todo: 'To publish', empty: 'No songs yet', fix: 'Missing details', all: 'All streams' }, viewLabel: 'Choose which streams to show', elsewhere: (n: number) => `${en(n, 'match', 'matches')} in all streams`, more: (n: number) => `Show ${n} more`,
    add: 'Add stream', addClose: 'Cancel adding', noSongs: 'No songs yet', nothingLeft: 'Nothing left to publish',
    selected: (s: number, n: number) => `${en(n, 'song')} selected in ${en(s, 'stream')}`, unselect: 'Clear selection', publish: 'Review and publish', publishCount: (n: number) => `Publish ${en(n, 'song')}`, songs: (n: number) => en(n, 'song'),
    confirm: (n: number) => `Publishes ${en(n, 'song')} in batches. They then appear on the public site.`, confirmNew: (n: number) => `${en(n, 'song')} not in the catalog will be added to it.`, full: (n: number) => `At most ${n} songs per round. Select the rest in the next round.`, confirmCheck: (n: number) => `${en(n, 'song')} should be checked first: `,
    done: (n: number) => `Published ${en(n, 'song')}.`, skipped: (n: number) => `${en(n, 'song')} changed or could not be published and were skipped: `, stopped: (name: string) => `Stopped at the batch starting with “${name}”; later songs were not sent. Resolve the message above, then continue publishing.`,
  },
};
// A round small enough to run the capacity check after it.
const roundLimit = 500;
const legend = ['ready', 'new', 'check', 'blocked', 'published'] as const;
export const exclusionCopy = {
  zh: {
    start: '批次排除非歌曲片段', finish: '結束批次排除', instruction: '勾選你已確認不是歌曲的待審片段，再檢查並排除。缺少歌手、時間或影片長度的片段也可選取。排除會保留歷史，已發布的歌不變。',
    selectStream: (title: string) => `選取「${title}」的待審片段`, selected: (s: number, n: number) => `已選 ${s} 場，共 ${n} 個片段`, count: (n: number) => `${n} 個片段`, review: '檢查並排除', action: (n: number) => `排除 ${n} 個片段`,
    confirm: (n: number) => `將逐筆排除你選取的 ${n} 個待審片段。請確認它們不是歌曲。修改歷史會保留，已發布的歌不變。`,
    done: (n: number) => `已排除 ${n} 個片段。`, skipped: (n: number) => `${n} 個片段在你選取後已有變動，已略過：`, stopped: (name: string) => `在「${name}」停止，之後的片段未送出。請先處理上方的訊息，再繼續排除。`,
  },
  ja: {
    start: '曲以外の候補をまとめて除外', finish: '一括除外を終了', instruction: '曲ではないと確認した候補を選び、確認して除外してください。歌手・時刻・動画の長さが未入力でも選択できます。履歴は残り、公開済みの曲は変わりません。',
    selectStream: (title: string) => `「${title}」の確認待ち候補を選択`, selected: (s: number, n: number) => `${s} 件の配信、${n} 件の候補を選択中`, count: (n: number) => `${n} 件の候補`, review: '確認して除外', action: (n: number) => `${n} 件を除外`,
    confirm: (n: number) => `選択した ${n} 件の候補を1件ずつ除外します。曲ではないことを確認してください。履歴は残り、公開済みの曲は変わりません。`,
    done: (n: number) => `${n} 件の候補を除外しました。`, skipped: (n: number) => `${n} 件は選択後に変更されたため、スキップしました：`, stopped: (name: string) => `「${name}」で停止しました。以降の候補は送信していません。上のメッセージを確認してから続けてください。`,
  },
  en: {
    start: 'Exclude non-song segments', finish: 'Finish excluding', instruction: 'Select review segments you have confirmed are not songs, then review and exclude them. Segments missing an artist, timestamp or video duration can also be selected. History is kept and published songs stay unchanged.',
    selectStream: (title: string) => `Select review segments in “${title}”`, selected: (s: number, n: number) => `${en(n, 'segment')} selected in ${en(s, 'stream')}`, count: (n: number) => en(n, 'segment'), review: 'Review and exclude', action: (n: number) => `Exclude ${en(n, 'segment')}`,
    confirm: (n: number) => `Excludes your ${en(n, 'selected segment')} one at a time. Confirm that these are not songs. History is kept and published songs stay unchanged.`,
    done: (n: number) => `Excluded ${en(n, 'segment')}.`, skipped: (n: number) => `${en(n, 'segment')} changed after selection and were skipped: `, stopped: (name: string) => `Stopped at “${name}”; later segments were not sent. Resolve the message above before continuing.`,
  },
};
const views = ['todo', 'empty', 'fix', 'all'] as const;
const pageSize = 30;

export default function Overview({ report, loading, failed, dirty, talentName, demo, outcome, publish, exclude, songForm, details, notices, video, expanded, open: openStream, adding, setAdding, newStream }: ReportState & {
  dirty: Set<string>; talentName: (id?: string) => string; demo: boolean; outcome: BatchOutcome | null;
  publish: (songs: Publishing[]) => void; exclude: (songs: Publishing[]) => void; songForm: (song: OverviewSong, stream: OverviewStream) => ReactNode;
  details: (stream: OverviewStream) => ReactNode; notices: ReactNode;
  video: string; expanded: boolean; open: (video: string) => void; adding: boolean; setAdding: (adding: boolean) => void; newStream: ReactNode;
}) {
  const { lang } = useLanguage(); const { known, songName } = useAdminCopy(); const o = overviewCopy[lang], e = exclusionCopy[lang];
  const [rejecting, setRejecting] = useState(false);
  const [query, setQuery] = useState(''), [talent, setTalent] = useState(''), [picked, setPicked] = useState<Set<string>>(new Set());
  const [view, setView] = useState<typeof views[number]>('todo'), [limit, setLimit] = useState(pageSize);
  // Present means opened once: closing only hides the form, so an unsaved draft survives.
  const [edited, setEdited] = useState<Map<string, boolean>>(new Map());
  const streams = report?.overview.streams || [];
  const all = report ? [...streams, ...report.overview.others].sort((a, b) => b.date.localeCompare(a.date)) : [];
  const can = (song: OverviewSong) => !dirty.has(song.id) && (rejecting ? !loading && !failed && song.candidate?.status === 'review' : publishable(song));
  const matches = (s: OverviewStream) => (!talent || (s.talent || 'culua') === talent) && foldText([s.title, s.date, ...s.songs.flatMap(x => x.candidate ? [x.candidate.name, x.candidate.artist] : [])].join(' ')).includes(foldText(query));
  const inView = (s: OverviewStream, key = view) => key === 'all' || (key === 'todo' ? s.songs.some(unpublished) : key === 'empty' ? !s.count && !s.backfill : s.codes.length > 0);
  const found = all.filter(matches), shown = found.filter(s => inView(s));
  // The open stream stays mounted whatever the filter says, because it may hold unsaved edits.
  const visible = new Set(shown.slice(0, limit).map(s => s.video));
  const rows = all.filter(s => visible.has(s.video) || s.video === video);
  const talents = [...new Set(all.map(s => s.talent || 'culua'))].sort();
  const chosen: Publishing[] = streams.flatMap(stream => stream.songs.filter(song => picked.has(song.id) && can(song)).map(song => ({ song, stream })));
  const ready = shown.flatMap(s => s.songs.filter(song => song.state === 'ready' && can(song)));
  const fresh: Publishing[] = rejecting ? [] : shown.flatMap(stream => stream.songs.filter(song => song.state === 'new' && can(song)).map(song => ({ song, stream })));
  const full = !rejecting && chosen.length >= roundLimit;
  // Starts from the songs still selectable: published ones stay in picked and must not use up the round.
  // In a full round a partly selected group cannot grow, so selecting it again clears it.
  const pick = (songs: OverviewSong[], on: boolean) => { const next = new Set(chosen.map(p => p.song.id)), clear = !on || (full && songs.some(song => next.has(song.id))); for (const song of songs) if (clear) next.delete(song.id); else if (rejecting || next.size < roundLimit) next.add(song.id); setPicked(next); };
  const total = streams.reduce((sum, s) => sum + s.songs.filter(unpublished).length, 0);
  const show = (next: typeof view) => { setView(next); setLimit(pageSize); };

  const row = (stream: OverviewStream, song: OverviewSong) => {
    const c = song.candidate!, name = songName(c.name); const open = edited.get(song.id);
    const label = dirty.has(song.id) ? o.draft : song.rival ? o.rival : song.state === 'check' ? [...song.codes.map(code => issueLabels[lang][code]), ...c.reasons.map(known)].join(' · ') : song.state === 'new' ? o.new : song.state === 'blocked' ? song.codes.map(code => issueLabels[lang][code]).join(' · ') || o.blocked : o.ready;
    return <li key={song.id} className={`overview-song is-${song.state}`}>
      <label className="overview-pick"><input type="checkbox" aria-label={o.selectSong(name)} disabled={!can(song)} checked={picked.has(song.id) && can(song)} onChange={e => pick([song], e.target.checked)}/></label>
      <span>{song.position}</span><span className="overview-name">{name}<small>{c.artist || '—'}{c.end_seconds != null && ` · ${timestamp(c.timestamp_seconds)} – ${timestamp(c.end_seconds)}`}</small></span>
      {c.timestamp_seconds === null ? <span>—</span> : demo ? <span>{timestamp(c.timestamp_seconds)}</span> : <a href={`https://www.youtube.com/watch?v=${stream.video}&t=${c.timestamp_seconds}s`} target="_blank" rel="noreferrer" aria-label={`${timestamp(c.timestamp_seconds)} ${o.listen(name)}`}>{timestamp(c.timestamp_seconds)}</a>}
      <span className="overview-state">{label}</span>
      <button type="button" aria-expanded={!!open} aria-label={`${open ? o.close : song.state === 'blocked' ? o.repair : o.edit} ${name}`} onClick={() => setEdited(previous => new Map(previous).set(song.id, !open))}>{open ? o.close : song.state === 'blocked' ? o.repair : o.edit}</button>
      {open !== undefined && <div hidden={!open} className="overview-form">{songForm(song, stream)}</div>}
    </li>;
  };

  return <section className="admin-overview" aria-label={o.title}>
    <div className="overview-heading"><div><h2>{!report ? o.title : total ? o.heading(streams.length, total) : failed ? o.title : o.clear}</h2>{total > 0 && <p className="admin-muted">{o.intro}</p>}</div>
      <div className="overview-actions">{!rejecting && !full && ready.some(song => !picked.has(song.id)) && <button type="button" className="admin-primary" onClick={() => pick(ready, true)}>{o.pick(Math.min(ready.length, roundLimit))}</button>}<button type="button" aria-pressed={rejecting} disabled={!rejecting && (!report || loading || failed)} onClick={() => { setPicked(new Set()); setRejecting(!rejecting); }}>{rejecting ? e.finish : e.start}</button><button type="button" aria-expanded={adding} onClick={() => setAdding(!adding)}>{adding ? o.addClose : o.add}</button></div></div>
    {rejecting && <p className="admin-warning">{e.instruction}</p>}
    {adding && newStream}
    {loading && !report && <p role="status">{o.loading}</p>}
    {failed && <p role="alert" className="admin-warning">{o.failed} {report && o.stale}</p>}
    {outcome && <div role="status" className="overview-outcome"><p>{(outcome.purpose === 'non-song' ? e : o).done(outcome.done)}</p>{outcome.skipped.length > 0 && <p>{(outcome.purpose === 'non-song' ? e : o).skipped(outcome.skipped.length)}{outcome.skipped.join('、')}</p>}{outcome.stopped && <p>{(outcome.purpose === 'non-song' ? e : o).stopped(songName(outcome.stopped.name))}</p>}</div>}
    {notices}
    {report && <><div className="overview-filters"><div role="group" aria-label={o.viewLabel}>{views.map(key => <button type="button" key={key} aria-pressed={view === key} onClick={() => show(key)}>{o.views[key]} <span>{all.filter(s => inView(s, key)).length}</span></button>)}</div>
      {talents.length > 1 && <div role="group" aria-label={o.talents}>{['', ...talents].map(id => <button type="button" key={id} aria-pressed={talent === id} onClick={() => setTalent(id)}>{id ? talentName(id) : o.all}</button>)}</div>}
      <input type="search" aria-label={o.search} placeholder={o.search} value={query} onChange={e => { setQuery(e.target.value); setLimit(pageSize); }}/></div>
      <NewSongs songs={fresh} picked={picked} pick={pick} full={full} demo={demo}/>
      {rows.some(s => s.songs.length > 0) && <p className="overview-legend">{legend.map(state => <span key={state}><i className={`is-${state}`}/>{o[state]}</span>)}</p>}
      {!shown.length && <p>{o.none}{' '}{found.length > 0 && <button type="button" onClick={() => show('all')}>{o.elsewhere(found.length)}</button>}</p>}
      {rows.map(stream => {
        const left = stream.songs.filter(unpublished), able = left.filter(can), on = able.filter(song => picked.has(song.id)).length, current = stream.video === video, open = current && expanded;
        const counts = (['ready', 'new', 'check', 'blocked'] as const).map(state => [state, left.filter(song => song.state === state).length] as const).filter(([, n]) => n);
        return <div key={stream.video} className="overview-stream">
          <label className="overview-pick"><input type="checkbox" aria-label={(rejecting ? e : o).selectStream(stream.title)} disabled={!able.length} checked={able.length > 0 && on === able.length} ref={element => { if (element) element.indeterminate = on > 0 && on < able.length; }} onChange={e => pick(able, e.target.checked)}/></label>
          <button type="button" className="overview-open" aria-expanded={open} onClick={() => openStream(stream.video)}>
            <span className="overview-name">{stream.title}<small>{stream.date.slice(0, 10)} · {talentName(stream.talent)}</small></span>
            {/* Keyed by slot: publishing replaces the record, and the same block should fade to its new state. */}
            {stream.songs.length > 0 ? <span className="overview-strip" role="img" aria-label={o.strip(stream.songs.length, left.length)}>{stream.songs.map((song, i) => <i key={i} className={`is-${song.state}`} title={song.state === 'hidden' ? o.hidden : undefined}/>)}</span> : <span className="admin-muted">{stream.count ? o.songs(stream.count) : ''}</span>}
            <span>{left.length ? <strong>{o.left(left.length)}</strong> : <span className="admin-muted">{stream.count ? o.nothingLeft : o.noSongs}</span>}<small>{counts.map(([state, n]) => <span key={state} className={`is-${state}`}>{o[state]} {n}</span>)}{stream.codes.map(code => <span key={code} className="is-blocked">{issueLabels[lang][code]}</span>)}</small></span>
          </button>
          {current && <div hidden={!open} className="overview-songs">
            {!stream.duration && left.length > 0 && <p className="admin-warning">{o.duration(left.length)}</p>}
            {left.length > 0 && <ul>{left.map(song => row(stream, song))}</ul>}
            {details(stream)}</div>}
        </div>;
      })}
      {shown.length > limit && <button type="button" onClick={() => setLimit(limit + pageSize)}>{o.more(Math.min(pageSize, shown.length - limit))}</button>}</>}
    {chosen.length > 0 && <div className="overview-bar"><strong>{(rejecting ? e : o).selected(new Set(chosen.map(p => p.stream)).size, chosen.length)}{full && <small> {o.full(roundLimit)}</small>}</strong><div><button type="button" onClick={() => setPicked(new Set())}>{o.unselect}</button><button type="button" className="admin-primary" onClick={() => rejecting ? exclude(chosen) : publish(chosen)}>{rejecting ? e.review : o.publish}</button></div></div>}
  </section>;
}
