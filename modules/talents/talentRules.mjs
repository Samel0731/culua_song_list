import { site } from '../../config/site.mjs';

export const talentRules = Object.fromEntries(site.talents.map(t => [t.id, t]));

/** Shorts and premiered covers can carry 歌枠 in the title; a singing stream runs at least this long. */
export const minimumStreamSeconds = 20 * 60;

export function talentById(id) {
  return Object.hasOwn(talentRules, id) ? talentRules[id] : null;
}
