import type { Language } from '@/modules/i18n/translations';

const zh = {
  songs: '歌曲', streams: '場次',
  find: '輸入歌名或原唱，從 {n} 首裡找', ask: '想聽哪一首？', index: '依歌名開頭篩選', every: '全部', kanji: '漢字', other: '其他',
  found: '{n} 首', order: '排序', count: '最常唱', last: '最近唱過', name: '歌名', more: '再顯示 {n} 首',
  play: '播放最近一次：{name}', playLatest: '播放最近一次', sung: '{artist}，站上有 {n} 次紀錄', times: '{n} 次', all: '看全部 {n} 次', page: '歌曲頁', picked: '選中的歌',
  strip: '每一段從開唱到下一首開唱', start: '開始', recent: '最近收錄的場次', inMonth: '{year} 年 {month} 月，{n} 場', matched: '找到 {n} 場',
  streamSearch: '搜尋直播標題、日期或唱過的歌', months: '選擇月份，長條高度是當月收錄的歌曲數', month: '{year} 年 {month} 月，{n} 首', clips: '也顯示 MV 和短影片', moreStreams: '再顯示 {n} 場', songCount: '{n} 首',
};
type Copy = { [K in keyof typeof zh]: string };
const ja: Copy = {
  songs: '曲', streams: '配信',
  find: '曲名・原曲アーティストで {n} 曲から探す', ask: 'どの曲を聴く？', index: '曲名の頭文字で絞り込む', every: 'すべて', kanji: '漢字', other: 'その他',
  found: '{n} 曲', order: '並び順', count: 'よく歌う', last: '最近歌った', name: '曲名', more: 'さらに {n} 曲表示',
  play: '最新の歌唱を再生：{name}', playLatest: '最新の歌唱を再生', sung: '{artist}、収録 {n} 回', times: '{n} 回', all: '全 {n} 回を表示', page: '曲のページ', picked: '選択中の曲',
  strip: '各区間は歌い出しから次の曲の歌い出しまで', start: '開始', recent: '最近収録した配信', inMonth: '{year}年{month}月、{n} 配信', matched: '{n} 配信が見つかりました',
  streamSearch: '配信タイトル・日付・歌った曲で検索', months: '月を選択。棒の高さはその月の収録曲数', month: '{year}年{month}月、{n} 曲', clips: 'MV とショート動画も表示', moreStreams: 'さらに {n} 配信表示', songCount: '{n} 曲',
};
const en: Copy = {
  songs: 'Songs', streams: 'Streams',
  find: 'Search {n} songs by title or original artist', ask: 'What to hear?', index: 'Filter by first character', every: 'All', kanji: 'Kanji', other: 'Other',
  found: 'Songs: {n}', order: 'Sort', count: 'Most sung', last: 'Latest', name: 'Title', more: 'Show {n} more songs',
  play: 'Play the latest performance: {name}', playLatest: 'Play latest performance', sung: '{artist}, recorded performances: {n}', times: '{n}×', all: 'Show all {n} performances', page: 'Song page', picked: 'Selected song',
  strip: 'Each block runs from one song start to the next', start: 'Start', recent: 'Recently recorded streams', inMonth: '{year}/{month}, streams: {n}', matched: 'Matching streams: {n}',
  streamSearch: 'Search stream title, date or song', months: 'Choose a month; bar height shows songs recorded', month: '{year}/{month}, songs: {n}', clips: 'Include MVs and Shorts', moreStreams: 'Show {n} more streams', songCount: 'Songs: {n}',
};
export const browseCopy: Record<Language, Copy> = { zh, ja, en };
export const fill = (text: string, values: Record<string, string | number>) => text.replace(/\{(\w+)\}/g, (whole, key) => key in values ? String(values[key]) : whole);
