// Lyrics and song data here are not covered by the MIT license; rights stay with each song's `credit` and the artist (see README).
import type { Language } from '@/modules/i18n/translations';

export const motifs = ['labels', 'thermometer', 'inverted', 'puzzle', 'unknown', 'dawn-sun'] as const;
export type Motif = typeof motifs[number];
export type Localized = Record<Language, string>;

export interface LyricLine {
  seconds: number;
  text: string;
}

export interface LyricZone {
  id: string; motif: Motif; color: string;
  title: Localized;
  // Our own description of the scene. Never a translation of the lyrics.
  caption: Localized;
  // Where this part starts in the official video. When every part has one, they also set the stage's chapter times.
  mvSeconds: number | null;
}
export interface LyricScene {
  songName: string; artist: string; credit: string;
  officialVideoUrl: string; durationSeconds: number;
  // Tempo of the official recording and the MV second of its first downbeat, entered by the site owner.
  // While bpm is null the stage keeps no beat and only reacts to the parts.
  bpm: number | null; beatOffsetSeconds: number;
  // The city across the water: MV seconds when its windows start to go out at dawn and are all dark. Null draws no lit windows.
  windows: { dawn: number; out: number } | null;
  // Original lyrics and their MV start times, supplied by the owner. These also trigger the stage pulses.
  lyrics: readonly LyricLine[];
  sky: { night: readonly [string, string]; dawn: readonly [string, string] };
  zones: readonly LyricZone[];
}

export const lyricScenes: readonly LyricScene[] = [{
  songName: '同じ夜にいよう', artist: 'CULUA', credit: 'Music / Lyrics / Arrangement: rinri',
  officialVideoUrl: 'https://www.youtube.com/watch?v=8nv2z9xC2CM', durationSeconds: 264,
  bpm: 150, beatOffsetSeconds: 0,
  // More windows stay lit through the night and all of them go out as the sun rises.
  windows: { dawn: 222, out: 248 },
  lyrics: [
    { seconds: 14, text: '最低限、生きるための答えだけ持って、' },
    { seconds: 20, text: '今日だって口に出せない想いばっかりだ。' },
    { seconds: 26, text: '大切なものにはラベルを貼っておいて、' },
    { seconds: 33, text: '太陽が沈むまでこっそり抱いていよう。' },
    { seconds: 39, text: '弱点こそ強みになって、' },
    { seconds: 42, text: 'ってそれなんて都合のいい話。' },
    { seconds: 46, text: 'だって今までの後悔に' },
    { seconds: 49, text: '胸を張れる訳もない。' },
    { seconds: 52, text: '夜が白むまで、何しよっか。' },
    { seconds: 58, text: '今日が終わってくのはまだ嫌だろう。' },
    { seconds: 65, text: '憂いも悔いも全部朝がさらって、' },
    { seconds: 71, text: '忘れてしまうのが虚しい。' },
    { seconds: 76, text: 'くだらない日々の隙間。' },
    { seconds: 79, text: 'そんな目をしないで。' },
    { seconds: 80, text: '葛藤は自分自身の温度計。' },
    { seconds: 83, text: '平熱でいたいの。秘密にしたいの。' },
    { seconds: 87, text: 'ありのままって案外簡単じゃないんだ。' },
    { seconds: 91, text: '普通じゃないことを\n逆さまっていうなら、' },
    { seconds: 97, text: '僕もおんなじだよ。' },
    { seconds: 100, text: '同じ夜にいよう。' },
    { seconds: 116, text: '治らない傷と難解なパズル、' },
    { seconds: 120, text: 'そもそも部品が足んない。' },
    { seconds: 123, text: '痛いの痛いの、飛んでって。' },
    { seconds: 126, text: '未来も、何も、放っておいて。' },
    { seconds: 129, text: '普段通りにしていないと、' },
    { seconds: 132, text: '僕が僕らしく立っていないと、' },
    { seconds: 136, text: '自分で自分を愛せない。' },
    { seconds: 139, text: '自分で自分を許せない。' },
    { seconds: 142, text: '今も。' },
    { seconds: 145, text: '知らない場所は怖い。' },
    { seconds: 152, text: '知らない人が怖い。' },
    { seconds: 157, text: '知りたくなかった全部も、' },
    { seconds: 164, text: 'もう抱えなきゃ。' },
    { seconds: 167, text: '夜が白んだら、どこ行こっか。' },
    { seconds: 174, text: '今日の終わりはまだ決めたくない。' },
    { seconds: 181, text: 'どうしようもないくらい弱い自分を' },
    { seconds: 187, text: '許すのも自分。' },
    { seconds: 191, text: 'くだらない日々を抱えて、' },
    { seconds: 194, text: 'そんな顔しないで。' },
    { seconds: 196, text: '大丈夫、答え合わせなんかしない。' },
    { seconds: 199, text: '曖昧だって良いよ。秘密にしていよう。' },
    { seconds: 201, text: 'ありのままって案外こういうことなのかな。' },
    { seconds: 206, text: '普通じゃないことを' },
    { seconds: 208, text: '逆さまっていうなら、' },
    { seconds: 211, text: '僕らおんなじだよ。' },
    { seconds: 215, text: '同じ夜にいよう。' },
    { seconds: 219, text: '本心くらい、騙さないで。' },
    { seconds: 225, text: '太陽くらい、手で隠して。' },
    { seconds: 232, text: '想像くらい、口に出して。' },
    { seconds: 239, text: 'こんな夜がどうか、' },
    { seconds: 241, text: '君が君を許す理由になって。' },
  ],
  sky: { night: ['#07060d', '#2a1a45'], dawn: ['#5d6fa8', '#f3c3a0'] },
  zones: [
    { id: 'labels', motif: 'labels', color: '#b990f2', mvSeconds: 14,
      title: { zh: '貼了標籤的箱子', ja: 'ラベルの箱', en: 'Labelled boxes' },
      caption: { zh: '一疊貼好標籤的箱子。把重要的東西收好，是這個夜晚的第一步。', ja: 'ラベルを貼った箱の山。大切なものをしまうことから、この夜は始まる。', en: 'A stack of labelled boxes. Putting precious things away is where this night begins.' } },
    { id: 'thermometer', motif: 'thermometer', color: '#fb7185', mvSeconds: 76,
      title: { zh: '心裡的溫度計', ja: '心の温度計', en: 'Inner thermometer' },
      caption: { zh: '一根高高的溫度計。心裡的拉扯在這裡變成刻度，指針努力停在平常的溫度。', ja: '背の高い温度計。心の揺れが目盛りになり、針はいつもの温度に留まろうとする。', en: 'A tall thermometer. Inner struggle becomes a scale here, its needle trying to stay at an ordinary temperature.' } },
    { id: 'inverted', motif: 'inverted', color: '#67e8f9', mvSeconds: 91,
      title: { zh: '顛倒的街角', ja: '逆さまの街角', en: 'Upside-down corner' },
      caption: { zh: '倒過來的路燈。如果「不普通」就是顛倒，那站在這裡的每個人都一樣。', ja: '逆さまの街灯。「普通じゃない」が逆さまなら、ここにいる誰もが同じ。', en: 'A streetlamp hanging upside down. If being unusual means upside down, everyone standing here is the same.' } },
    { id: 'puzzle', motif: 'puzzle', color: '#fde047', mvSeconds: 116,
      title: { zh: '缺角的拼圖', ja: '欠けたパズル', en: 'Incomplete puzzle' },
      caption: { zh: '少了幾片的拼圖。零件本來就不夠，但還是拼得出一個形狀。', ja: '何ピースか足りないパズル。部品が足りなくても、形は作れる。', en: 'A puzzle missing a few pieces. The parts were never all there, yet it still makes a shape.' } },
    { id: 'unknown', motif: 'unknown', color: '#818cf8', mvSeconds: 145,
      title: { zh: '通往陌生地方的門', ja: '知らない場所の扉', en: 'Door to somewhere new' },
      caption: { zh: '一扇微微發光的門。門後的地方很陌生，但已經決定把一切帶著走。', ja: 'かすかに光る扉。向こうは知らない場所でも、全部抱えて進むと決めた。', en: 'A faintly glowing door. What lies beyond is unfamiliar, but everything is coming along anyway.' } },
    { id: 'dawn-sun', motif: 'dawn-sun', color: '#fdba74', mvSeconds: 219,
      title: { zh: '被粉絲標誌遮住的日出', ja: 'ファンロゴで隠した朝日', en: 'Sunrise behind the fan logo' },
      caption: { zh: '路的盡頭，CULUA 粉絲標誌的剪影升起，把日出遮住一半。天快亮了，今天的結束還不用急著決定。', ja: '道の果て、CULUA ファンロゴのシルエットが昇り、朝日を半分隠す。夜は明けかけても、今日の終わりはまだ決めなくていい。', en: 'At the end of the road, the silhouette of the CULUA fan logo rises and half-covers the sunrise. Dawn is near, but the end of today need not be decided yet.' } },
  ],
}];

// Long lyric lines break into two rows at the space or comma nearest the middle, else after a particle, else in the middle.
export function splitLine(text: string): string[] {
  if (text.includes('\n')) return text.split('\n');
  const chars = [...text];
  if (chars.length <= 12) return [text];
  const middle = chars.length / 2;
  const nearest = (marks: string) => {
    let best = -1;
    chars.forEach((char, i) => { if (marks.includes(char) && i > 0 && i < chars.length - 1 && (best < 0 || Math.abs(i - middle) < Math.abs(best - middle))) best = i; });
    return best;
  };
  // Prefer a space or comma, then a particle that usually ends a phrase.
  let cut = nearest('　 、，,。');
  if (cut < 0) cut = nearest('をはにてとがでも');
  if (cut < 0) return [chars.slice(0, Math.ceil(middle)).join(''), chars.slice(Math.ceil(middle)).join('')];
  const skip = '　 '.includes(chars[cut]) ? 1 : 0, keep = skip ? cut : cut + 1;
  return [chars.slice(0, keep).join(''), chars.slice(keep + skip).join('')];
}

// The characters that fall as rain: only those in the owner's lyric lines, without punctuation, at most 64 (one atlas).
export function rainCharacters(scene: LyricScene): string[] {
  const text = scene.lyrics.map(line => line.text).join('');
  return [...new Set([...text].filter(char => !/\s/u.test(char) && !'　 、。，,.!?！？「」'.includes(char)))].slice(0, 64);
}

export function lyricSceneFor(songName: string): LyricScene | undefined {
  return lyricScenes.find(scene => scene.songName === songName.trim());
}
export const stagePath = (songName: string) => `/stage/${encodeURIComponent(songName)}`;
