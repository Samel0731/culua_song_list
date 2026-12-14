import type { Language } from '@/modules/i18n/translations';

const zh = {
  eyebrow: '歌詞舞台', back: '回到歌曲頁', archive: '回到歌回資料庫', enter: '進入歌詞舞台',
  canvas: '3D 歌詞舞台：歌詞裡的字像雨一樣落下，每一段的日文歌詞在唱到時一字一字從雨中砸下來，每句歌開始時舞台跟著震動，雷射、衝擊波和畫面撕裂跟著段落起伏，顛倒的段落整個世界翻過來，天亮時雨化成光往上升。',
  loading: '正在準備 3D 舞台…', unavailable: '這個裝置無法顯示 3D 舞台，可以直接播放官方 MV。',
  play: '播放', pause: '暫停', startWithMv: '和官方 MV 一起播放', timeline: '歌曲時間',
  part: (n: number, total: number) => `第 ${n} 段／${total}`,
  source: '出處', officialVideo: '官方 MV',
  disclaimer: '非官方粉絲作品。畫面是我們對歌曲意象的詮釋，不代表官方或創作者的解讀；歌詞依站長提供的日文原文與時間顯示，著作權屬於原作者。',
};
type Copy = typeof zh;
const ja: Copy = {
  eyebrow: '歌詞ステージ', back: '曲のページへ戻る', archive: '歌枠アーカイブへ戻る', enter: '歌詞ステージへ',
  canvas: '3D 歌詞ステージ：歌詞の文字が雨のように降り、各パートの歌詞が歌われる瞬間に雨の中から一文字ずつ叩きつけられ、各フレーズの始まりでステージが揺れる。レーザーや衝撃波、映像の乱れがパートに合わせて動き、逆さまのパートでは世界がひっくり返り、夜明けには雨が光になって昇っていく。',
  loading: '3D ステージを準備しています…', unavailable: 'この端末では 3D ステージを表示できません。公式 MV はそのまま再生できます。',
  play: '再生', pause: '一時停止', startWithMv: '公式 MV と一緒に再生', timeline: '曲の時間',
  part: (n: number, total: number) => `パート ${n}／${total}`,
  source: '出典', officialVideo: '公式 MV',
  disclaimer: '非公式のファン作品です。映像は曲のイメージに対する私たちの解釈であり、公式やクリエイターの解釈ではありません。歌詞は管理者が提供した日本語の原文と時刻に合わせて表示し、著作権は原作者に帰属します。',
};
const en: Copy = {
  eyebrow: 'Lyric stage', back: 'Back to the song page', archive: 'Back to the song archive', enter: 'Enter the lyric stage',
  canvas: '3D lyric stage: characters from the lyrics fall like rain and each part’s Japanese lyric line slams down out of it character by character as it is sung, and the stage pulses as every sung line begins. Lasers, shock rings and picture tearing follow the parts, the upside-down part turns the world over, and at dawn the rain rises as light.',
  loading: 'Preparing the 3D stage…', unavailable: 'This device cannot show the 3D stage. You can still play the official MV.',
  play: 'Play', pause: 'Pause', startWithMv: 'Play with the official MV', timeline: 'Song time',
  part: (n: number, total: number) => `Part ${n} of ${total}`,
  source: 'Source', officialVideo: 'Official MV',
  disclaimer: 'Unofficial fan work. The visuals are our interpretation of the song’s imagery, not an official or creator reading. Lyrics follow the original Japanese text and times supplied by the site owner. Copyright belongs to the original authors.',
};
export const lyricStageCopy: Record<Language, Copy> = { zh, ja, en };
