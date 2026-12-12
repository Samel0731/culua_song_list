import type { Language } from '@/utils/translations';

const zh = {


  performancePublic: '演唱紀錄已更新，前台會顯示新內容。', performanceHidden: '演唱紀錄已儲存，前台不會顯示。', newSong: '發布待審歌曲時會自動建立歌曲。只有要把演唱紀錄改指向一首還不存在的歌時，才需要在這裡新增。',
  songsIntro: '改正式曲名與歌手，前台所有場次一起更新。新增演唱請到「直播」。',
  managementIntro: '不常用的功能都在這裡，平常整理歌單不需要進來。',

  noLegacy: '沒有尚未對應的舊資料。', noHistory: '目前沒有修改歷史。',

  demoOptions: '展示設定與測試情境', streamImpact: '直播基本資料可顯示於前台；歌曲須另行發布。', all: '全部歌曲', streams: '直播歌單', latest: '已收錄的最新直播', search: '搜尋直播標題或日期', choose: '選擇直播', refresh: '重新整理清單', loading: '讀取中…', failed: '無法讀取資料，請重新整理再試一次。', stale: '目前使用既有歌單資料，可能不是最新，也不包含尚無公開歌曲的場次。', empty: '尚無公開歌曲，待整理', previous: '查看上一場已有歌單的直播', original: '觀看原始直播', count: '目前已公開', unit: '首', unitSingle: '首', noResults: '沒有符合條件的直播', records: '受影響資料', checked: '查詢時間', complete: '完整查詢範圍；統計以已儲存資料為準', fix: '前往修正', every: '全部問題', next: '下一頁', clear: '此範圍沒有待處理問題', saved: '已儲存資料確認', candidateSaved: '待審內容已儲存，尚未公開。', songSaved: '歌曲資料已儲存；新歌曲仍需加入直播演唱紀錄。既有公開演唱的名稱會更新。', streamSaved: '直播資料已儲存，基本資料可顯示於前台；歌曲須另行發布。', published: '已發布，可在前台查看。', rejected: '已排除，不會新增公開演唱。', edit: '繼續編輯', public: '查看前台歌單', review: '整理這場歌單', impact: '儲存會更新既有公開資料，請先確認內容。', demoRole: '展示角色', editor: '協作者', owner: '擁有者', reset: '重設展示資料', demoScenario: '展示情境', normal: '正常', readFailure: '儲存成功但清單更新失敗', timeout: '寫入逾時後確認', confirmRecord: '操作對象', name: '曲名／標題', artist: '歌手', date: '直播日期', time: '演唱時間', duration: '影片長度（秒）', missing: '待補項目', ready: '必要欄位已填妥；發布前請核對內容。', position: '演唱順序', blocked: '無法發布：請補齊資料或先儲存修改。', scan: '留言掃描尚未完成，不能據此判定歌單是否完整。', noStream: '尚未選取直播', savedFields: '已確認的儲存結果', checkedLater: '清單尚未更新，可重新讀取；不需要重複新增。', seconds: '秒', demoPublic: '預覽展示歌單', pending: '結果待確認', notFound: '找不到這場直播，可能已移除。', return: '返回全部歌曲',
  channelPending: '{talent} 官方頻道最近 {total} 部影片中，收錄範圍內有 {n} 部依標題判斷為歌回直播的影片尚未收錄於本站，可能仍在整理、尚未開播或其實是短影片：', channelCurrent: '{talent} 官方頻道最近 {total} 部影片中，收錄範圍內依標題判斷為歌回直播的影片都已收錄。', channelUnavailable: '暫時無法核對 {talent} 官方頻道的最新影片；這不代表本站已收錄最新直播。',
};
type Copy = { [K in keyof typeof zh]: string };
const ja: Copy = {


  performancePublic: '歌唱記録を更新しました。公開ページに反映されます。', performanceHidden: '歌唱記録を保存しました。公開ページには表示されません。', newSong: '確認待ちの曲を公開すると、曲は自動で登録されます。歌唱記録を未登録の曲に付け替えるときだけ、ここで追加してください。',
  songsIntro: '正式な曲名とアーティストを直すと、公開ページのすべての配信に反映されます。歌唱の追加は「配信」で行います。',
  managementIntro: 'たまに使う機能をまとめています。普段の整理では開く必要はありません。',

  noLegacy: '未対応の過去データはありません。', noHistory: '変更履歴はまだありません。',

  demoOptions:'デモの設定とテスト状況', streamImpact:'配信の基本情報は公開ページに表示されます。曲は別途公開してください。', all:'すべての曲', streams:'配信のセットリスト', latest:'収録済みの最新配信', search:'配信タイトル・日付を検索', choose:'配信を選択', refresh:'一覧を更新', loading:'読み込み中…', failed:'読み込めませんでした。更新してもう一度お試しください。', stale:'保存済みの歌唱データを表示しています。最新ではない場合があり、公開曲のない配信は含まれません。', empty:'公開済みの曲はまだありません', previous:'曲が公開されている前の配信を見る', original:'元の配信を見る', count:'現在の公開曲数', unit:'曲', unitSingle:'曲', noResults:'該当する配信はありません', records:'対象データ件数', checked:'確認日時', complete:'全件を取得済み。保存済みのデータを集計しています', fix:'修正する', every:'すべての項目', next:'次へ', clear:'この範囲に要確認項目はありません', saved:'保存した内容を確認', candidateSaved:'確認待ちの内容を保存しました。まだ公開されていません。', songSaved:'曲情報を保存しました。新曲は配信の歌唱記録への追加が必要です。公開済みの歌唱記録には変更後の曲名が反映されます。', streamSaved:'配信情報を保存しました。基本情報は公開ページに表示されます。曲は別途公開してください。', published:'公開しました。公開ページで確認できます。', rejected:'候補を除外しました。歌唱記録は追加されません。', edit:'編集を続ける', public:'公開セットリストを見る', review:'この配信の曲を整理', impact:'保存すると公開済みの情報も更新されます。内容を確認してください。', demoRole:'デモの権限', editor:'編集者', owner:'オーナー', reset:'デモをリセット', demoScenario:'デモの状況', normal:'通常', readFailure:'保存後の一覧更新に失敗', timeout:'タイムアウト後の結果確認', confirmRecord:'操作対象', name:'曲名／タイトル', artist:'アーティスト', date:'配信日', time:'歌唱開始時間', duration:'動画の長さ（秒）', missing:'要確認項目', ready:'必須項目は入力済みです。公開前に内容を確認してください。', position:'歌唱順', blocked:'公開できません。未入力項目を補うか、変更を保存してください。', scan:'コメントの取得が未完了です。セットリストの完全性とは別の状態です。', noStream:'配信が未選択です', savedFields:'保存を確認した内容', checkedLater:'一覧は未更新です。再読み込みできます。追加し直す必要はありません。', seconds:'秒', demoPublic:'デモのセットリストを見る', pending:'結果を確認中', notFound:'配信が見つかりません。削除された可能性があります。', return:'すべての曲に戻る',
  channelPending: '{talent} の公式チャンネルの最新 {total} 本のうち、収録範囲内でタイトルから歌枠と判断した {n} 本はまだ収録していません。整理中、配信前、またはショート動画の可能性があります：', channelCurrent: '{talent} の公式チャンネルの最新 {total} 本のうち、収録範囲内でタイトルから歌枠と判断した動画はすべて収録済みです。', channelUnavailable: '{talent} の公式チャンネルの最新動画を確認できませんでした。最新の配信を収録済みという意味ではありません。',
};
const en: Copy = {


  performancePublic: 'Performance updated. The public site will show the changes.', performanceHidden: 'Performance saved. It is not shown on the public site.', newSong: 'Publishing a review song creates its entry automatically. Add one here only to point a performance at a song that does not exist yet.',
  songsIntro: 'Correct a song name or artist and every public stream updates. Add performances under Streams.',
  managementIntro: 'Occasional tasks live here. You do not need them for everyday setlist work.',

  noLegacy: 'No unresolved legacy data.', noHistory: 'No change history yet.',

  demoOptions:'Demo settings and test scenarios', streamImpact:'Basic stream details may appear publicly; songs must be published separately.', all:'All songs', streams:'Stream setlists', latest:'Latest recorded stream', search:'Search stream title or date', choose:'Choose a stream', refresh:'Refresh list', loading:'Loading…', failed:'Could not load the data. Refresh to try again.', stale:'Showing saved song data. It may be out of date and excludes streams without published songs.', empty:'No songs published yet', previous:'View the previous stream with published songs', original:'Watch original stream', count:'Currently published', unit:'songs', unitSingle:'song', noResults:'No matching streams', records:'Affected records', checked:'Checked at', complete:'All records loaded; counts use saved data', fix:'Review and fix', every:'All issues', next:'Next page', clear:'No outstanding issues in this scope', saved:'Confirm saved information', candidateSaved:'Saved for review. This song is not public yet.', songSaved:'Song information saved. A new song still needs a stream performance. Changes to existing songs also update their published performances.', streamSaved:'Stream information saved. Basic details may appear publicly; songs must be published separately.', published:'Published. You can check the public page.', rejected:'Candidate excluded. No public performance was added.', edit:'Continue editing', public:'View public setlist', review:'Organize this stream', impact:'Saving updates existing public information. Please check your changes.', demoRole:'Demo role', editor:'Collaborator', owner:'Owner', reset:'Reset demo data', demoScenario:'Demo scenario', normal:'Normal', readFailure:'Saved, but list refresh fails', timeout:'Timeout, then check result', confirmRecord:'Affected record', name:'Song / title', artist:'Artist', date:'Stream date', time:'Start time', duration:'Video duration (seconds)', missing:'Items to complete', ready:'Required fields are present. Check the content before publishing.', position:'Setlist position', blocked:'Cannot publish: complete required fields or save your edits first.', scan:'Comment scanning is incomplete. This does not determine whether the setlist is complete.', noStream:'No stream selected', savedFields:'Confirmed saved values', checkedLater:'The list has not refreshed. Reload it; there is no need to create the record again.', seconds:'seconds', demoPublic:'Preview demo setlist', pending:'Result unconfirmed', notFound:'Stream not found. It may have been removed.', return:'Back to all songs',
  channelPending: 'Of the latest {total} videos on the {talent} official channel, {n} within the collected range look like singing streams by their titles and are not in this archive yet. They may still be in review, not aired yet, or actually Shorts:', channelCurrent: 'Every video within the collected range that looks like a singing stream by its title, among the latest {total} on the {talent} official channel, is in this archive.', channelUnavailable: 'The {talent} official channel could not be checked right now. This does not mean the archive has the latest streams.',
};
export const experienceCopy: Record<Language, Copy> = { zh, ja, en };
export const issueLabels = {
  zh: { name:'缺少曲名', artist:'缺少歌手', time:'缺少或無效時間', duration:'缺少影片長度', range:'時間超出影片範圍', position:'演唱順序已被使用', review:'等待人工審核', conflict:'審核內容有衝突', scan:'留言掃描需要處理', legacy:'舊資料尚未對應', empty:'尚無公開歌單' },
  ja: { name:'曲名が未入力', artist:'アーティストが未入力', time:'時間が未入力または無効', duration:'動画の長さが未入力', range:'時間が動画の範囲外', position:'歌唱順が使用済み', review:'人による確認待ち', conflict:'確認内容に矛盾あり', scan:'コメント取得の確認が必要', legacy:'過去のデータが未対応', empty:'公開セットリストなし' },
  en: { name:'Missing song name', artist:'Missing artist', time:'Missing or invalid time', duration:'Missing video duration', range:'Time outside video', position:'Setlist position already used', review:'Awaiting human review', conflict:'Conflicting review information', scan:'Comment scan needs attention', legacy:'Unresolved legacy data', empty:'No public setlist' },
} as const;
