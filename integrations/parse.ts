import type { CohortArtist } from '../modules/content/contentTypes';

export const clean = (s: string) => s.replace(/\s+/g, ' ').trim();
export function artistsFromText(text: string): CohortArtist[] {
  return (['CULUA', 'NEUN', 'MEDA'] as const).filter(artist => new RegExp(`\\b${artist}\\b|${{ CULUA: 'カルア', NEUN: 'ノイン', MEDA: 'メダ' }[artist]}`, 'i').test(text));
}
export function safeUrl(value: string, hosts: string[], base?: string): string | null {
  try { const u = new URL(value, base); return u.protocol === 'https:' && !u.username && !u.password && !u.port && hosts.includes(u.hostname) ? u.href : null; } catch { return null; }
}
export function dateFromText(text: string): string | null {
  const m = text.match(/(20\d{2})[年./-](\d{1,2})[月./-](\d{1,2})/);
  if (!m) return null;
  const date = `${m[1]}-${m[2].padStart(2, '0')}-${m[3].padStart(2, '0')}`;
  const parsed = new Date(`${date}T00:00:00Z`);
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === date ? date : null;
}
