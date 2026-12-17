// Public configuration shared by Next.js and the Node workers. Never put credentials here.
// The first artist owns the single-artist Sheet. IDs must match archive_talents in Supabase.
export const site = {
  name: 'CULUA Fan Archive',
  url: 'https://culuasonglist.netlify.app',
  sheetUrl: 'https://docs.google.com/spreadsheets/d/e/2PACX-1vTQdBtem90otSSCpAHO7Al5fz2F0dx-ReDDpgbEfuioiOlkbT5uyfdWbDqPNZvG6YXI0PSab_ge6nE1/pub?gid=0&single=true&output=csv',
  features: { rkMusic: true, fanart: true, lyricStage: true },
  talents: [
    { id: 'culua', name: 'CULUA', reading: 'カルア', rkMusic: 'https://rkmusic.jp/artist/284/', x: 'https://x.com/culua0211', youtube: 'https://www.youtube.com/@CULUAvsinger', channelId: 'UCn1Zf28m6WbhMDjMjdIjOIA', singing: title => title.includes('歌枠') },
    { id: 'neun', name: 'NEUN', reading: 'ノイン', rkMusic: 'https://rkmusic.jp/artist/372/', x: 'https://x.com/neun09', youtube: 'https://www.youtube.com/@NEUN09', channelId: 'UCFWD2vvDJqjimIzhjEvogNQ', singing: title => /SINGING|歌枠|karaoke/i.test(title) },
    { id: 'meda', name: 'MEDA', reading: 'メダ', rkMusic: 'https://rkmusic.jp/artist/548/', x: 'https://x.com/medazcd', youtube: 'https://www.youtube.com/@MEDAzcd', channelId: 'UC0HX1e5jJnhN5Xn0epV2wzA', singing: title => title.includes('歌枠') },
  ],
};

export const primary = site.talents[0];
// Artwork and manually reviewed credits belong to this archive only.
export const originalArchive = primary.id === 'culua' && primary.channelId === 'UCn1Zf28m6WbhMDjMjdIjOIA'
  && primary.name === 'CULUA' && site.name === 'CULUA Fan Archive' && site.url === 'https://culuasonglist.netlify.app';

// These three views share one parser and one group of sources.
export function pageEnabled(path, features = site.features) {
  if (['/news', '/discography', '/timeline'].includes(path)) return features.rkMusic;
  if (path === '/fanart' || path === '/social') return features.fanart;
  if (path === '/stage' || path.startsWith('/stage/')) return features.lyricStage;
  return true;
}
