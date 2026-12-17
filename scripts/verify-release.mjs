import assert from 'node:assert/strict';
import { load } from 'cheerio';

// Read-only checks for a running local build or a deployed release. No credentials.
const base = new URL(process.argv[2] || 'http://localhost:3000');
assert.ok(['http:', 'https:'].includes(base.protocol), 'Use an HTTP(S) site URL');
const canonicalOrigin = process.argv[3] || 'https://culuasonglist.netlify.app';
const read = async path => fetch(new URL(path, base), { signal: AbortSignal.timeout(60000), redirect: 'manual' });
const keys = (value, allowed) => assert.deepEqual(Object.keys(value).sort(), [...allowed].sort());
const publicPaths = ['/', '/songs', '/news', '/timeline', '/fanart', '/discography', '/about'];
// Live House was removed; old links redirect to the home page.
const retiredPaths = ['/live-house'];

for (const path of publicPaths) {
  const response = await read(path);
  assert.equal(response.status, 200, path);
  const $ = load(await response.text());
  assert.ok($('title').text(), `${path}: missing title`);
  assert.equal($('link[rel=canonical]').attr('href'), canonicalOrigin + (path === '/' ? '' : path), `${path}: canonical`);
}
for (const path of ['/admin', '/admin/demo']) {
  const response = await read(path);
  assert.equal(response.status, 200, path);
  const $ = load(await response.text());
  assert.match($('meta[name=robots]').attr('content') || '', /noindex/, `${path}: indexing`);
  assert.match(response.headers.get('cache-control') || '', /private/, `${path}: private cache`);
  assert.match(response.headers.get('cache-control') || '', /no-store/, `${path}: no-store`);
}
for (const path of ['/api/admin', '/api/admin/quality', '/api/admin/export', '/api/admin/backup']) {
  const response = await read(path);
  assert.equal(response.status, 401, `${path}: anonymous access`);
  assert.match(response.headers.get('cache-control') || '', /private/, path);
  assert.match(response.headers.get('cache-control') || '', /no-store/, path);
}
const response = await read('/api/archive/songs');
assert.equal(response.status, 200, 'public song list');
// Netlify strips the spaces between Cache-Control directives.
assert.equal(response.headers.get('cache-control')?.replace(/\s+/g, ''), 'public,max-age=0,must-revalidate');
const archive = await response.json();
keys(archive, ['streams', 'songs', 'stale', 'checkedAt']);
assert.equal(archive.stale, false, 'Release must read the current archive, not a fallback');
assert.ok(Number.isFinite(Date.parse(archive.checkedAt)), 'Missing source check timestamp');
assert.ok(archive.streams.length > 0 && archive.songs.length > 0, 'Empty archive');
const counts = archive.streams.map(() => 0);
for (const stream of archive.streams) keys(stream, ['videoId', 'title', 'date', 'talent', 'count', ...(Object.hasOwn(stream, 'duration') ? ['duration'] : [])]);
// Each song is [name, artist, versions]; each version is [stream index, seconds, custom link?, artist?].
for (const [name, artist, versions] of archive.songs) {
  assert.ok(typeof name === 'string' && typeof artist === 'string', 'Song without a name or artist');
  for (const version of versions) {
    const [stream, seconds] = version;
    assert.ok(Number.isInteger(stream) && archive.streams[stream] && Number.isInteger(seconds) && seconds >= 0 && version.length <= 5, `${name}: unexpected version`);
    counts[stream]++;
  }
}
for (const [index, stream] of archive.streams.entries()) assert.equal(counts[index], stream.count, `${stream.videoId}: setlist count differs from song index`);
const performances = counts.reduce((sum, count) => sum + count, 0);
const recorded = archive.streams.find(stream => stream.count > 0);
assert.ok(recorded, 'No published setlist');
const sitemapResponse = await read('/sitemap.xml');
assert.equal(sitemapResponse.status, 200);
const sitemap = load(await sitemapResponse.text(), { xmlMode: true });
const urls = sitemap('loc').map((_, element) => sitemap(element).text()).get();
assert.equal(new Set(urls).size, urls.length, 'Duplicate sitemap entries');
for (const path of retiredPaths) {
  assert.ok(!urls.includes(canonicalOrigin + path), `Retired page in sitemap: ${path}`);
  const response = await read(path);
  assert.ok([307, 308].includes(response.status) && new URL(response.headers.get('location'), base).pathname === '/', `${path} must redirect to the home page`);
}
assert.ok(urls.every(url => (url === canonicalOrigin || url.startsWith(canonicalOrigin + '/')) && !/\/(admin|auth)(\/|$)/.test(new URL(url).pathname)), 'Invalid sitemap location');
for (const path of publicPaths) assert.ok(urls.includes(canonicalOrigin + (path === '/' ? '' : path)), `Missing sitemap page: ${path}`);
const [songName, artist, [[streamIndex, seconds]]] = archive.songs.find(([, , versions]) => versions.length);
const songPath = '/songs/' + encodeURIComponent(songName);
const canonicalSong = archive.songs.filter(([title]) => title === songName).length > 1 ? songPath + '?' + new URLSearchParams({ artist }) : songPath;
assert.ok(urls.includes(canonicalOrigin + canonicalSong), 'Song missing from sitemap');
const songResponse = await read(`${songPath}?video=${encodeURIComponent(archive.streams[streamIndex].videoId)}&t=${seconds}`);
assert.equal(songResponse.status, 200);
assert.equal(load(await songResponse.text())('link[rel=canonical]').attr('href'), canonicalOrigin + canonicalSong);
// Freshness is a data state, not a code defect: report it without failing the release check.
let channelMissing = null;
try {
  const feed = await fetch('https://www.youtube.com/feeds/videos.xml?channel_id=UCn1Zf28m6WbhMDjMjdIjOIA', { signal: AbortSignal.timeout(15000) });
  if (!feed.ok) throw new Error(String(feed.status));
  const $feed = load(await feed.text(), { xmlMode: true });
  const known = new Set(archive.streams.map(stream => stream.videoId));
  const missing = $feed('entry').toArray().map(entry => ({ videoId: $feed(entry).find('yt\\:videoId').text(), title: $feed(entry).find('title').first().text() }))
    .filter(entry => entry.title.includes('歌枠') && !known.has(entry.videoId));
  channelMissing = missing.length;
  if (missing.length) console.warn(`Freshness: ${missing.length} singing stream(s) in the channel feed are not in the archive`, missing);
} catch (error) { console.warn('Freshness: the channel feed could not be checked', error instanceof Error ? error.message : error); }
const robots = await read('/robots.txt');
assert.equal(robots.status, 200);
assert.match(await robots.text(), /Disallow: \/admin/);
console.log(JSON.stringify({ base: base.origin, streams: archive.streams.length, songs: archive.songs.length, performances, sitemapEntries: urls.length, checkedAt: archive.checkedAt, verifiedSetlist: recorded.videoId, channelMissing, result: 'passed' }, null, 2));
