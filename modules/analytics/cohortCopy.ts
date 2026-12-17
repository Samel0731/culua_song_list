import type { Language } from '@/modules/i18n/translations';

const zh = {
  lanes: '每根長條是一個月的演唱次數，各藝人用同一個刻度。選一個月份，看當月唱了什麼。', chart: '每月演唱次數', period: '期間', all: '全部時間', year: '{year} 年', month: '{year} 年 {month} 月',
  totals: '{n} 次，{songs} 首', nothing: '這段期間站上沒有紀錄。', before: '{date} 前未收錄', none: '歌單尚未收錄', line: '橫線＝每月 {n} 次，用來對照高度',
  count: '{name} {n} 次', missing: '{name} 未收錄', table: '用表格看每月次數', monthHead: '月份', uncollected: '未收錄',
  most: '{period}最常唱', clear: '取消月份，看整段期間', once: '每首各唱過 1 次，依最近演唱排列。',
  average: '一場歌回平均唱幾首', averageNote: '各藝人的收錄期間不同，這個數字比總次數適合互相比較。只計算唱 3 首以上的場次。', averageValue: '{n} 首（{streams} 場）', averageNone: '沒有可計算的場次',
  lights: '誰唱過同一首歌', lightsNote: '數字是歌曲數，圓的大小不代表多寡。點一塊光，看那些歌。', everyone: '三個人都唱過', both: '{a} 和 {b} 都唱過', only: '目前只有 {a} 的紀錄', region: '{title}，{n} 首',
  onlyNote: '各藝人的收錄期間不同，沒有紀錄不代表沒唱過。', dark: '這段期間沒有這樣的歌，點其他光區看看。', songTotal: '共 {n} 首', each: '{n} 次，最近 {date}', play: '播放 {talent} {date} 唱的 {name}',
  find: '從 {n} 組原唱裡找', findLabel: '搜尋原唱歌手', scope: '範圍', artistsAll: '全部 {n} 組', shared: '兩人以上唱過 {n} 組', artistsNote: '數字是唱過的歌曲數，點開看歌曲。',
  sortAll: '依歌曲數排序', sortBy: '依 {name} 唱過的歌曲數排序', groups: '{n} 組', sang: '{name} {n} 首', noArtist: '找不到「{q}」，換一種寫法試試。', more: '再顯示 {n} 組',
};
type Copy = { [K in keyof typeof zh]: string };
const ja: Copy = {
  lanes: '棒 1 本が 1 か月の歌唱回数です。目盛りは全員共通。月を選ぶと、その月に歌った曲が見られます。', chart: '月別の歌唱回数', period: '期間', all: '全期間', year: '{year}年', month: '{year}年{month}月',
  totals: '{n} 回、{songs} 曲', nothing: 'この期間の記録はありません。', before: '{date} より前は未収録', none: 'セトリは未収録', line: '横線＝月 {n} 回の目安',
  count: '{name} {n} 回', missing: '{name} 未収録', table: '月別の回数を表で見る', monthHead: '月', uncollected: '未収録',
  most: '{period}によく歌った曲', clear: '月の選択を解除して期間全体を見る', once: 'どの曲も 1 回ずつ。最近歌った順です。',
  average: '1 配信あたりの平均曲数', averageNote: '収録期間がタレントごとに異なるため、比べるなら総回数よりこちらが適しています。3 曲以上の配信だけを数えています。', averageValue: '{n} 曲（{streams} 配信）', averageNone: '計算できる配信がありません',
  lights: '同じ曲を歌ったのは誰？', lightsNote: '数字は曲数で、円の大きさは多さを表しません。光を選ぶと曲が見られます。', everyone: '3 人とも歌った曲', both: '{a} と {b} が歌った曲', only: '今のところ {a} だけの記録', region: '{title}、{n} 曲',
  onlyNote: '収録期間はタレントごとに異なります。記録がなくても、歌っていないとは限りません。', dark: 'この期間に該当する曲はありません。ほかの光を選んでください。', songTotal: '全 {n} 曲', each: '{n} 回、最新 {date}', play: '{talent} が {date} に歌った {name} を再生',
  find: '原曲アーティスト {n} 組から探す', findLabel: '原曲アーティストを検索', scope: '範囲', artistsAll: 'すべて {n} 組', shared: '2 人以上が歌った {n} 組', artistsNote: '数字は歌った曲数。開くと曲が見られます。',
  sortAll: '曲数順', sortBy: '{name} が歌った曲数順', groups: '{n} 組', sang: '{name} {n} 曲', noArtist: '「{q}」は見つかりません。別の書き方で試してください。', more: 'さらに {n} 組表示',
};
const en: Copy = {
  lanes: 'Each bar is one month of performances, on the same scale for every talent. Choose a month to see what was sung.', chart: 'Performances per month', period: 'Period', all: 'All time', year: '{year}', month: '{year}/{month}',
  totals: 'Performances: {n}, songs: {songs}', nothing: 'No records here for this period.', before: 'Not collected before {date}', none: 'Setlists not collected yet', line: 'Line = {n} performances a month',
  count: '{name}: {n}', missing: '{name}: not collected', table: 'Monthly counts as a table', monthHead: 'Month', uncollected: 'Not collected',
  most: 'Most sung, {period}', clear: 'Clear month, show the whole period', once: 'Each song was sung once; latest first.',
  average: 'Average songs per stream', averageNote: 'Collection periods differ by talent, so this compares better than totals. Only streams with 3 or more songs count.', averageValue: '{n} songs (streams: {streams})', averageNone: 'No streams to count',
  lights: 'Who sang the same song?', lightsNote: 'Numbers are songs; circle size does not show quantity. Choose a lit area to see its songs.', everyone: 'Sung by all three', both: 'Sung by {a} and {b}', only: 'Recorded only for {a} so far', region: '{title}, songs: {n}',
  onlyNote: 'Collection periods differ by talent. A missing record does not mean it was never sung.', dark: 'No such songs in this period. Try another lit area.', songTotal: 'Songs: {n}', each: '{n}×, latest {date}', play: 'Play {name}, sung by {talent} on {date}',
  find: 'Search {n} original artists', findLabel: 'Search original artists', scope: 'Scope', artistsAll: 'All: {n}', shared: 'Sung by two or more: {n}', artistsNote: 'Numbers are songs sung. Open a row to see them.',
  sortAll: 'Sort by songs', sortBy: 'Sort by songs {name} sang', groups: 'Artists: {n}', sang: '{name}: {n}', noArtist: 'No match for “{q}”. Try another spelling.', more: 'Show {n} more artists',
};
export const cohortCopy: Record<Language, Copy> = { zh, ja, en };
