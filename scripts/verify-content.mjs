import { load } from './load-content.mjs';
const p = {
  ...load('integrations/rkmusic/parse'),
  ...load('integrations/tunecore/parse'),
  ...load('integrations/youtube/parse'),
};
const read = async url => { const r = await fetch(url, { signal: AbortSignal.timeout(15000) }); if (!r.ok) throw new Error(`${r.status}: ${url}`); return r.text(); };
const news = p.parseNewsList(await read('https://rkmusic.jp/info/'));
console.log('Latest cohort news:', news.map(n => ({ title: n.title, artists: n.artists })));
for (const n of news.filter(n => n.category === 'EVENT')) console.log('Event:', p.parseEvent(await read(n.sourceUrl), n));
for (const n of p.unattributedEvents(await read('https://rkmusic.jp/info/'))) {
  const html = await read(n.sourceUrl); const artists = p.eventPerformers(html);
  console.log('Shared event:', n.title, artists.length ? p.parseEvent(html, { ...n, artists }) : '(no cohort performer)');
}
const { talentRules } = await import('../modules/talents/talentRules.mjs');
for (const [id, rule] of Object.entries(talentRules)) console.log(`${rule.name} channel singing streams (by title):`, p.parseChannelStreams(await read(`https://www.youtube.com/feeds/videos.xml?channel_id=${rule.channelId}`), id));
for (const category of ['fused', 'neun', 'meda']) {
  const base = `https://rkmusic.jp/release/?release_cat=${category}`;
  const first = await read(base); const pages = [first, ...await Promise.all(p.pageLinks(first, base).map(read))];
  const links = [...new Set(pages.flatMap(p.releaseLinks))];
  const works = [];
  for (let i = 0; i < links.length; i += 4) works.push(...await Promise.all(links.slice(i, i + 4).map(async url => p.parseRelease(await read(url), url))));
  console.log(category, works.filter(Boolean).map(w => ({ title: w.title, artists: w.artists, date: w.releaseDate, mv: w.videos.length })));
}
const extra = p.parseTuneCore(await read('https://www.tunecore.co.jp/artists/culua'));
console.log('Distributor:', (await Promise.all(extra.map(async w => p.parseLinkCore(await read(`${w.sourceUrl}?lang=ja`), w)))).map(w => ({ title: w.title, date: w.releaseDate })));
