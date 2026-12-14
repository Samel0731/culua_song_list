import type { Language } from '@/modules/i18n/translations';

export const songListCopy = {
  zh: { loading: '正在載入歌單…', failed: '歌單載入失敗，請檢查網路後重試。', queueFailed: '歌單載入失敗，無法切換歌曲。', retry: '重試' },
  ja: { loading: '曲リストを読み込み中…', failed: '曲リストを読み込めませんでした。通信状況を確認して、もう一度お試しください。', queueFailed: '曲リストを読み込めず、曲を切り替えられませんでした。', retry: '再試行' },
  en: { loading: 'Loading the song list…', failed: 'The song list could not be loaded. Check your connection and try again.', queueFailed: 'The song list could not be loaded, so the song cannot change.', retry: 'Try again' },
} satisfies Record<Language, Record<string, string>>;
