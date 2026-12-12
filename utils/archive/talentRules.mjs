// Channels and singing-stream title rules for each collected talent. The ids match
// public.archive_talents; the worker, the channel feed check and release checks share these.
export const talentRules = {
  culua: { name: 'CULUA', channelId: 'UCn1Zf28m6WbhMDjMjdIjOIA', singing: title => title.includes('歌枠') },
  neun: { name: 'NEUN', channelId: 'UCFWD2vvDJqjimIzhjEvogNQ', singing: title => /SINGING|歌枠|karaoke/i.test(title) },
  meda: { name: 'MEDA', channelId: 'UC0HX1e5jJnhN5Xn0epV2wzA', singing: title => title.includes('歌枠') },
};

/** Shorts and premiered covers can carry 歌枠 in the title; a singing stream runs at least this long. */
export const minimumStreamSeconds = 20 * 60;

export function talentById(id) {
  return Object.hasOwn(talentRules, id) ? talentRules[id] : null;
}
