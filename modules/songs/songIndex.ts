import { foldText } from '@/shared/searchText';

const kanaRows: Record<string, string> = { あ: 'ぁあぃいぅうぇえぉお', か: 'ゕかきくゖけこ', さ: 'さしすせそ', た: 'たちっつてと', な: 'なにぬねの', は: 'はひふへほ', ま: 'まみむめも', や: 'ゃやゅゆょよ', ら: 'らりるれろ', わ: 'ゎわゐゑをん' };
export const songIndexKeys = [...Object.keys(kanaRows), 'kanji', 'A–Z', '0–9', 'other'];

/** Index heading for a title: kana row, kanji (readings are not recorded), A–Z, 0–9 or other. */
export function songIndexKey(title: string): string {
  const first = foldText(title).normalize('NFD').charAt(0);
  if (/[a-z]/.test(first)) return 'A–Z';
  if (/[0-9]/.test(first)) return '0–9';
  if (/\p{Script=Han}/u.test(first)) return 'kanji';
  return Object.keys(kanaRows).find(row => first && kanaRows[row].includes(first)) ?? 'other';
}
