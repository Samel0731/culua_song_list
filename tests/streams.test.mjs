import { test, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';
import { JSDOM } from 'jsdom';
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { renderToString } from 'react-dom/server';
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const nativeRequire = createRequire(import.meta.url);

// Compile the real component; only the Next.js router and link are replaced.
const navigation = { notFound: nativeRequire('next/navigation').notFound, useRouter: () => ({ push() {}, replace() {} }), usePathname: () => '/songs', useSearchParams: () => new URLSearchParams('view=streams') };
const cache = new Map();
const songArchive = { fetchSongsServer: async () => [{ songName: 'bundled song' }], resolveSongName: async name => name, fetchArchiveCoverage: async () => null };
const publicArchive = { readPublicArchive: async () => ({ ...index, songs: [{ songName: 'at dawn', artist: 'CULUA', versions: [version] }] }) };
function loadSource(relative) {
  const file = path.resolve(__dirname, '..', relative);
  if (cache.has(file)) return cache.get(file).exports;
  const sourceModule = { exports: {} };
  cache.set(file, sourceModule);
  const code = ts.transpileModule(fs.readFileSync(file, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020, jsx: ts.JsxEmit.ReactJSX, esModuleInterop: true } }).outputText;
  const localRequire = name => {
    if (name === 'next/navigation') return navigation;
    if (name === '@/data/songs/fetchSongsServer') return songArchive;
    if (name === '@/data/songs/publicArchiveServer') return publicArchive;
    if (name === '@/app/components/SongDetail') return { default: () => null, __esModule: true };
    if (name === 'next/link') return { __esModule: true, default: ({ href, children, ...props }) => React.createElement('a', { href, ...props }, children) };
    if (name.endsWith('.mjs') && name.startsWith('.')) return nativeRequire(path.resolve(path.dirname(file), name));
    if (name.startsWith('@/')) {
      const base = name.slice(2);
      if (base.endsWith('.mjs')) return nativeRequire(path.resolve(__dirname, '..', base));
      const ext = fs.existsSync(path.resolve(__dirname, '..', `${base}.tsx`)) ? '.tsx' : '.ts';
      return loadSource(base + ext);
    }
    const sibling = ['.tsx', '.ts'].map(ext => path.resolve(path.dirname(file), name + ext)).find(fs.existsSync);
    if (name.startsWith('./') && sibling) return loadSource(path.relative(path.resolve(__dirname, '..'), sibling));
    return nativeRequire(name);
  };
  vm.runInThisContext(`(function(require,module,exports){${code}\n})`, { filename: file })(localRequire, sourceModule, sourceModule.exports);
  return sourceModule.exports;
}
const StreamSetlists = loadSource('app/components/archive/StreamSetlists.tsx').default;
const { PlayerProvider } = loadSource('modules/player/PlayerContext.tsx');
const { LanguageProvider } = loadSource('modules/i18n/LanguageContext.tsx');
const tree = props => React.createElement(LanguageProvider, null, React.createElement(PlayerProvider, null, React.createElement(StreamSetlists, props)));

const recorded = { videoId: 'GzB_HSosjw8', title: '【歌枠】新曲でました', date: '2026-08-31', talent: 'CULUA', count: 1 };
const version = { artist: 'CULUA', date: '2026-08-31', streamUrl: 'https://www.youtube.com/watch?v=GzB_HSosjw8', streamTitle: recorded.title, timestamp: '1:00', timestampSeconds: 60, songLink: '' };
const index = { streams: [recorded], songs: [['at dawn', 'CULUA', [[0, 60]]]], stale: false, checkedAt: '2026-12-01T00:00:00.000Z' };

let dom, root, originalFetch;
beforeEach(() => {
  dom = new JSDOM('<!doctype html><html><head></head><body><div id="root"></div></body></html>', { url: 'http://localhost:3000/songs?view=streams' });
  global.window = dom.window;
  global.document = dom.window.document;
  global.IS_REACT_ACT_ENVIRONMENT = true;
  originalFetch = global.fetch;
  root = createRoot(document.getElementById('root'));
});
afterEach(async () => { await act(async () => root.unmount()); global.fetch = originalFetch; dom.window.close(); delete global.window; delete global.document; });
const text = () => document.getElementById('root').textContent;

test('the first render says the setlists are loading, never that no stream matches', () => {
  const html = renderToString(tree({}));
  assert.match(html, /讀取中/);
  assert.doesNotMatch(html, /沒有符合條件的直播/);
});

test('selecting a stream uses the shared setlist and refresh requests the archive once', async () => {
  const second = { ...recorded, videoId: 'SECONDVIDEO', title: 'Second stream' };
  const packed = { ...index, streams: [recorded, second], songs: [...index.songs, ['Second song', 'Artist', [[1, 125]]]] };
  const calls = [];
  global.fetch = async url => { calls.push(url); return Response.json(packed); };
  const { useRouter, useSearchParams } = navigation;
  let params = new URLSearchParams('view=streams');
  navigation.useRouter = () => ({ push: url => { params = new URL(url, window.location.href).searchParams; } });
  navigation.useSearchParams = () => params;
  try {
    await act(async () => root.render(tree({})));
    assert.equal(document.querySelector('.stream-tracks time')?.textContent, '0:01:00');
    await act(async () => document.querySelector('[data-video="SECONDVIDEO"]').click());
    await act(async () => root.render(tree({})));
    assert.match(document.querySelector('.stream-tracks').textContent, /0:02:05Second songArtist/);
    assert.deepEqual(calls, ['/api/archive/songs']);
    await act(async () => document.querySelector('.stream-tracks button').click());
    await act(async () => document.querySelector('.stream-toolbar button').click());
    assert.deepEqual(calls, ['/api/archive/songs', '/api/archive/songs']);
    assert.equal(document.querySelector('.stream-tracks button').getAttribute('aria-pressed'), 'true');
  } finally { Object.assign(navigation, { useRouter, useSearchParams }); }
});

test('a missing song is unavailable on the bundled fallback and a 404 with confirmed coverage', async () => {
  const { default: Page } = loadSource('app/songs/[name]/page.tsx');
  const props = { params: Promise.resolve({ name: 'missing' }), searchParams: Promise.resolve({}) };
  const { fetchArchiveCoverage } = songArchive;
  try {
    await assert.rejects(Page(props), /^Error: Song archive is temporarily unavailable$/);
    songArchive.fetchArchiveCoverage = async () => [];
    await assert.rejects(Page(props), { digest: 'NEXT_HTTP_ERROR_FALLBACK;404' });
  } finally { songArchive.fetchArchiveCoverage = fetchArchiveCoverage; }
});

test('only a fresh public song response is cacheable', async () => {
  const { GET } = loadSource('app/api/archive/songs/route.ts');
  const { readPublicArchive } = publicArchive;
  const headers = response => ['cache-control', 'netlify-cdn-cache-control', 'netlify-cache-tag'].map(name => response.headers.get(name));
  try {
    const fresh = await GET();
    assert.equal(fresh.status, 200);
    assert.deepEqual(headers(fresh), ['public, max-age=0, must-revalidate', 'public, s-maxage=60', 'song-archive']);
    publicArchive.readPublicArchive = async () => ({ ...await readPublicArchive(), stale: true });
    const stale = await GET();
    assert.equal(stale.status, 200);
    assert.equal((await stale.json()).stale, true);
    assert.deepEqual(headers(stale), ['no-store', null, null]);
    publicArchive.readPublicArchive = async () => { throw new Error('offline'); };
    const failed = await GET();
    assert.equal(failed.status, 503);
    assert.deepEqual(headers(failed), ['no-store', null, null]);
  } finally { publicArchive.readPublicArchive = readPublicArchive; }
});

test('the release verifier allows optional duration and checks each packed setlist', async () => {
  const base = 'https://culuasonglist.netlify.app';
  const pages = ['/', '/songs', '/news', '/timeline', '/fanart', '/discography', '/about', '/songs/at%20dawn'];
  const second = { ...recorded, videoId: 'SECONDVIDEO', count: 0, duration: 3600 };
  const packed = { ...index, streams: [recorded, second] };
  const verifier = new URL('../scripts/verify-release.mjs', import.meta.url);
  global.fetch = async input => {
    const { pathname, hostname } = new URL(input);
    if (hostname === 'www.youtube.com') return new Response('<feed/>');
    if (pathname === '/api/archive/songs') return Response.json(packed, { headers: { 'Cache-Control': 'public, max-age=0, must-revalidate' } });
    if (pathname.startsWith('/api/admin')) return new Response(null, { status: 401, headers: { 'Cache-Control': 'private, no-store' } });
    if (pathname.startsWith('/admin')) return new Response('<meta name="robots" content="noindex">', { headers: { 'Cache-Control': 'private, no-store' } });
    if (pathname === '/live-house') return new Response(null, { status: 307, headers: { Location: '/' } });
    if (pathname === '/sitemap.xml') return new Response('<urlset>' + pages.map(page => '<url><loc>' + base + (page === '/' ? '' : page) + '</loc></url>').join('') + '</urlset>');
    if (pathname === '/robots.txt') return new Response('Disallow: /admin');
    assert.ok(pages.includes(pathname), pathname);
    return new Response('<title>Archive</title><link rel="canonical" href="' + base + (pathname === '/' ? '' : pathname) + '">');
  };
  await import(verifier.href);
  second.extra = true;
  await assert.rejects(import(verifier.href + '?extra'), /Expected values to be strictly deep-equal/);
  delete second.extra;
  packed.streams = [{ ...recorded, count: 0 }, { ...second, count: 1 }];
  await assert.rejects(import(verifier.href + '?count'), /setlist count differs from song index/);
  packed.streams = [recorded, second];
  packed.songs = [['at dawn', 'CULUA', [[0, -1]]]];
  await assert.rejects(import(verifier.href + '?timestamp'), /unexpected version/);
});

test('archive upkeep notes are not shown to visitors', async () => {
  global.fetch = async () => Response.json({ ...index, stale: true });
  await act(async () => root.render(tree({})));
  await act(async () => {});
  assert.match(text(), /at dawn/);
  assert.doesNotMatch(text(), /官方頻道|尚未收錄|既有歌單資料|按直播日期排序/);
});

test('a failed archive read shows the error without claiming there are no matching streams', async () => {
  global.fetch = async () => new Response(null, { status: 503 });
  await act(async () => root.render(tree({})));
  await act(async () => {});
  assert.match(text(), /無法讀取資料/);
  assert.doesNotMatch(text(), /沒有符合條件的直播/);
});

test('choosing a talent lists only that talent streams and opens its latest one', async () => {
  const neun = { videoId: 'NEUNsing001', title: '[ SINGING ] 神にちわ～ [ NEUN ]', date: '2026-12-03', talent: 'NEUN', count: 0 };
  global.fetch = async () => Response.json({ ...index, streams: [recorded, neun] });
  await act(async () => root.render(tree({ talent: 'CULUA' })));
  await act(async () => {});
  const options = () => [...document.querySelectorAll('.stream-rows [data-video]')].map(o => o.dataset.video);
  assert.deepEqual(options(), ['GzB_HSosjw8']);
  assert.match(document.querySelector('h1').textContent, /新曲でました/);
  await act(async () => root.render(tree({ talent: 'NEUN' })));
  await act(async () => {});
  assert.deepEqual(options(), ['NEUNsing001']);
  assert.match(text(), /NEUN · /);
});

test('streams are found by a sung song, and MVs or Shorts stay out of the list until asked for', async () => {
  const mv = { videoId: 'MVMVMVMVMV1', title: 'CULUA「脱色」Official Music Video', date: '2026-09-30', talent: 'CULUA', count: 1 };
  const old = { videoId: 'OLDstream01', title: '【歌枠】別の日', date: '2026-07-01', talent: 'CULUA', count: 1 };
  const neun = { videoId: 'NEUNsing001', title: 'NEUN 歌枠', date: '2026-06-28', talent: 'NEUN', count: 2 };
  const songs = [['at dawn', 'CULUA', [[1, 60]]]];
  global.fetch = async () => Response.json({ ...index, songs, streams: [mv, recorded, old, neun] });
  const listed = () => [...document.querySelectorAll('.stream-rows [data-video]')].map(o => o.dataset.video);
  await act(async () => root.render(tree({ talent: 'CULUA' })));
  await act(async () => {});
  assert.deepEqual(listed(), ['GzB_HSosjw8', 'OLDstream01']);
  assert.match(document.querySelector('h1').textContent, /新曲でました/, 'an MV is not opened as the latest stream');
  await act(async () => document.querySelector('.stream-option input').click());
  assert.deepEqual(listed(), ['MVMVMVMVMV1', 'GzB_HSosjw8', 'OLDstream01']);
  await act(async () => document.querySelector('.stream-option input').click());
  await act(async () => [...document.querySelectorAll('.stream-months button')].find(b => /7 月/.test(b.getAttribute('aria-label'))).click());
  assert.deepEqual(listed(), ['OLDstream01']);
  await act(async () => root.render(tree({ talent: 'NEUN' })));
  assert.deepEqual(listed(), ['NEUNsing001'], 'a month the new talent has no streams in is dropped');
  const params = navigation.useSearchParams;
  navigation.useSearchParams = () => new URLSearchParams('view=streams&streamQuery=ＡＴ ＤＡＷＮ');
  try {
    await act(async () => root.render(tree({ talent: 'CULUA' })));
    assert.deepEqual(listed(), ['GzB_HSosjw8']);
  } finally { navigation.useSearchParams = params; }
});

test('switching talent drops the other talent songs from a picked artist, and empty statistics say so', async () => {
  const ArtistsContent = loadSource('app/components/archive/ArtistsContent.tsx').default;
  const StatsContent = loadSource('app/components/archive/StatsContent.tsx').default;
  const songs = [{ songName: 'Lemon', artist: '米津玄師', versions: [{ ...version, talent: 'CULUA' }, { ...version, date: '2026-12-03', talent: 'NEUN' }] }, { songName: 'LOSER', artist: '米津玄師', versions: [{ ...version }] }];
  const view = (Component, talent) => React.createElement(LanguageProvider, null, React.createElement(PlayerProvider, { initialSongs: songs }, React.createElement(Component, { talent })));
  await act(async () => root.render(view(ArtistsContent, 'CULUA')));
  await act(async () => [...document.querySelectorAll('button')].find(b => b.textContent.includes('米津玄師')).click());
  assert.match(text(), /LOSER/);
  await act(async () => root.render(view(ArtistsContent, 'NEUN')));
  assert.match(text(), /Lemon/);
  assert.doesNotMatch(text(), /LOSER/, 'a CULUA-only song is no longer listed under NEUN');
  await act(async () => root.render(view(StatsContent, 'MEDA')));
  await act(async () => {});
  assert.match(text(), /這位藝人目前沒有已公開的歌回紀錄/);
});

const cohortSong = (songName, artist, ...sung) => ({ songName, artist, versions: sung.map(([talent, date, id = `${talent}${date}`]) => ({ ...version, talent, date, streamUrl: `https://www.youtube.com/watch?v=${id}` })) });

test('monthly lanes mark what was not collected, and the period narrows every talent list', async () => {
  const StatsContent = loadSource('app/components/archive/StatsContent.tsx').default;
  const songs = [cohortSong('Lemon', '米津玄師', ['NEUN', '2026-12-05'], ['CULUA', '2025-11-01']), cohortSong('LOSER', '米津玄師', ['CULUA', '2025-11-01'])];
  const coverage = [{ name: 'CULUA', since: null }, { name: 'NEUN', since: '2026-12-03' }];
  const view = props => React.createElement(LanguageProvider, null, React.createElement(PlayerProvider, { initialSongs: songs }, React.createElement(StatsContent, props)));
  await act(async () => root.render(view({ coverage })));
  const months = () => [...document.querySelectorAll('.lane-months button')];
  assert.equal(months().length, 14, 'months without records stay on the axis');
  assert.equal(months()[0].getAttribute('aria-label'), '2025 年 11 月\nCULUA 2 次\nNEUN 未收錄\nMEDA 未收錄');
  assert.match(months()[13].getAttribute('aria-label'), /CULUA 0 次\nNEUN 1 次\nMEDA 未收錄/);
  await act(async () => months()[13].click());
  const lists = () => [...document.querySelectorAll('.cohort-lists > section')].map(s => s.querySelectorAll('li').length);
  assert.deepEqual(lists(), [0, 1, 0]);
  await act(async () => root.render(view({ coverage: null })));
  assert.doesNotMatch(months()[0].getAttribute('aria-label'), /未收錄/, 'unknown coverage claims nothing');
  await act(async () => root.render(view({ coverage, talent: 'CULUA' })));
  assert.deepEqual(lists(), [2], 'a month CULUA has no records in is dropped');
  assert.equal(document.querySelector('.lights'), null, 'one talent has nothing to overlap');
});

test('months with backfilled streams show their counts instead of not collected', async () => {
  const StatsContent = loadSource('app/components/archive/StatsContent.tsx').default;
  const songs = [cohortSong('Lemon', '米津玄師', ['NEUN', '2026-12-05'], ['NEUN', '2026-11-01'], ['CULUA', '2026-10-01'])];
  const coverage = [{ name: 'CULUA', since: null }, { name: 'NEUN', since: '2026-12-03' }];
  await act(async () => root.render(React.createElement(LanguageProvider, null, React.createElement(PlayerProvider, { initialSongs: songs }, React.createElement(StatsContent, { coverage })))));
  assert.deepEqual([...document.querySelectorAll('.cohort-table tbody tr')].map(r => [...r.children].map(cell => cell.textContent)),
    [['2026-10', '1', '未收錄', '未收錄'], ['2026-11', '0', '1', '未收錄'], ['2026-12', '0', '1', '未收錄']]);
});

test('each stream bar places songs along that video length', async () => {
  const long = { videoId: 'LONGstream1', title: '歌枠 長', date: '2026-07-02', talent: 'CULUA', count: 1, duration: 7200 };
  const short = { ...long, videoId: 'SHORTstrea1', date: '2026-07-01', duration: 2400 };
  const unknown = { ...long, videoId: 'NOLENGTH001', date: '2026-06-30', duration: undefined };
  global.fetch = async () => Response.json({ ...index, songs: [['at dawn', 'CULUA', [[0, 1200], [1, 1200], [2, 1200]]]], streams: [long, short, unknown] });
  await act(async () => root.render(tree({ talent: 'CULUA' })));
  await act(async () => {});
  const lefts = [...document.querySelectorAll('.stream-marks i')].map(i => Math.round(parseFloat(i.style.left)));
  assert.deepEqual(lefts, [17, 50, 80]);
});

test('each light holds the songs of exactly its talents', async () => {
  const SharedLights = loadSource('app/components/archive/SharedLights.tsx').default;
  const songs = [cohortSong('a', 'x', ['CULUA', '2026-12-05']), cohortSong('b', 'x', ['CULUA', '2026-12-05'], ['MEDA', '2026-12-06']), cohortSong('c', 'x', ['CULUA', '2026-12-05'], ['NEUN', '2026-12-06'], ['MEDA', '2026-12-06'])];
  await act(async () => root.render(React.createElement(LanguageProvider, null, React.createElement(PlayerProvider, { initialSongs: songs }, React.createElement(SharedLights, { songs })))));
  const lights = Object.fromEntries([...document.querySelectorAll('.lights-pool button')].map(b => [b.getAttribute('aria-label'), b]));
  const shown = () => [...document.querySelectorAll('.lights-songs li strong')].map(s => s.textContent);
  assert.deepEqual(shown(), ['c'], 'opens on the songs everyone sang');
  await act(async () => lights['CULUA 和 MEDA 都唱過，1 首'].click());
  assert.deepEqual(shown(), ['b']);
  await act(async () => lights['NEUN 和 MEDA 都唱過，0 首'].click());
  assert.match(text(), /沒有這樣的歌/);
});

test('songs per stream leaves out MVs and Shorts and keeps talents apart', () => {
  const { songsPerStream, artistRows } = loadSource('modules/analytics/cohortStats.ts');
  const songs = ['a', 'b', 'c', 'd'].map(name => cohortSong(name, name === 'd' ? 'y' : 'x', ['CULUA', '2026-01-01', 'CULUAlive01'], ...(name === 'a' ? [['CULUA', '2026-01-02', 'CULUAshort1'], ['MEDA', '2026-12-05', 'MEDAlive001']] : [])));
  assert.deepEqual(songsPerStream(songs, 'CULUA'), { streams: 1, average: 4 });
  assert.deepEqual(songsPerStream(songs, 'MEDA'), { streams: 0, average: 0 });
  assert.deepEqual(artistRows(songs, ['CULUA', 'MEDA']).map(r => [r.name, r.counts]), [['x', [3, 1]], ['y', [1, 0]]]);
});

test('statistics, artists and songs say the list is loading, share one request and offer a retry in every language', async () => {
  const [StatsContent, ArtistsContent, SongsContent] = ['StatsContent', 'ArtistsContent', 'SongsContent'].map(name => loadSource(`app/components/archive/${name}.tsx`).default);
  const calls = [];
  let fail = true;
  global.fetch = async url => { calls.push(String(url)); return { ok: !fail, status: fail ? 503 : 200, json: async () => ({ streams: [recorded], songs: [['at dawn', 'CULUA', [[0, 60]]]] }) }; };
  const view = Component => React.createElement(LanguageProvider, null, React.createElement(PlayerProvider, null, React.createElement(Component)));
  assert.match(renderToString(view(StatsContent)), /正在載入歌單/);
  const all = React.createElement(LanguageProvider, null, React.createElement(PlayerProvider, null, [StatsContent, ArtistsContent, SongsContent].map((Component, key) => React.createElement(Component, { key }))));
  await act(async () => root.render(all));
  assert.equal(calls.length, 1);
  assert.equal(document.querySelectorAll('[role=alert]').length, 3);
  assert.doesNotMatch(text(), /目前沒有/, 'a failed load is not an empty archive');
  for (const [lang, label] of [['ja', '再試行'], ['en', 'Try again'], ['zh', '重試']]) {
    window.localStorage.setItem('app-language', lang);
    await act(async () => window.dispatchEvent(new window.StorageEvent('storage', { key: 'app-language' })));
    assert.equal(document.querySelector('[role=alert] button').textContent, label);
  }
  fail = false;
  await act(async () => document.querySelector('[role=alert] button').click());
  assert.equal(calls.length, 2);
  assert.equal(document.querySelector('[role=alert]'), null);
  assert.ok(document.querySelector('.lanes') && document.querySelector('.artist-row') && document.querySelector('.song-row'));
});

test('coverage finds both ends per singer regardless of song order and preserves earlier collection dates', () => {
  const { withRange } = loadSource('modules/talents/talentScope.ts');
  const coverage = [{name:'CULUA', since:'2020-01-01'}, {name:'NEUN', since:'2026-04-01'}, {name:'MEDA', since:null}];
  const songs = [{versions:[{date:'2026-01-03'}, {talent:'NEUN',date:'2025-12-01'}]},
    {versions:[{date:'2026-01-01'}, {date:'2026-01-04'}]}];
  assert.deepEqual(withRange(coverage, songs), [
    {name:'CULUA', since:'2020-01-01', from:'2026-01-01', until:'2026-01-04'},
    {name:'NEUN', since:'2025-12-01', from:'2025-12-01', until:'2025-12-01'},
    coverage[2],
  ]);
  assert.equal(withRange(null, songs), null);
});

test('the archive directory keeps crawlable artist-specific links in the initial HTML', () => {
  const Directory = loadSource('app/components/archive/SongDirectory.tsx').default;
  const html = renderToString(React.createElement(Directory, { entries: [['A/B', 'A & B'], ['A/B', '<other>']] }));
  const doc = new JSDOM(html).window.document;
  assert.deepEqual([...doc.querySelectorAll('.song-directory a')].map(a => a.getAttribute('href')),
    ['/songs/A%2FB?artist=A+%26+B', '/songs/A%2FB?artist=%3Cother%3E']);
  assert.equal(doc.querySelector('other'), null);
});

test('the server preview shows the first songs and true totals before the list loads, and never answers another search', async () => {
  const SongsContent = loadSource('app/components/archive/SongsContent.tsx').default;
  const { songPreview } = loadSource('modules/songs/songPreview.ts');
  const songs = Array.from({ length: 30 }, (_, i) => cohortSong(`Song ${String(i).padStart(2, '0')}`, 'x', ...Array.from({ length: 30 - i }, (_, n) => ['CULUA', '2026-01-01', `stream${String(n).padStart(5, '0')}`])));
  const view = React.createElement(LanguageProvider, null, React.createElement(PlayerProvider, null, React.createElement(SongsContent, { preview: songPreview(songs, '', 'all') })));
  const html = renderToString(view);
  assert.match(html, /從 30 首裡找/); assert.match(html, /Song 19/); assert.doesNotMatch(html, /Song 20/);
  global.fetch = async () => ({ ok: false });
  await act(async () => root.render(view));
  assert.equal(document.querySelectorAll('.song-row').length, 20);
  assert.match(text(), /歌單載入失敗/);
  await act(async () => [...document.querySelectorAll('.song-index button')].find(b => b.textContent === 'A–Z').click());
  assert.equal(document.querySelectorAll('.song-row').length, 0, 'a filter over 20 songs would look like a complete answer');
  assert.doesNotMatch(text(), /找不到/);
});

test('reviewed credits resolve only within a title and have no conflicting targets', () => {
  const { songCredits } = loadSource('modules/songs/songCredits.ts');
  const { originalArtist, splitArtists } = loadSource('modules/songs/songIdentity.ts');
  for (const [title, canonical, ...aliases] of songCredits) {
    for (const credit of [canonical, ...aliases]) assert.equal(originalArtist(title, credit), canonical);
  }
  assert.equal(originalArtist('天体観測', 'BUMP OF CHIKEN'), 'BUMP OF CHICKEN');
  assert.equal(originalArtist('別曲', 'BUMP OF CHIKEN'), 'BUMP OF CHIKEN');
  const credits = ['MARETU', '須田景凪', 'Mrs.  GREEN APPLE(初出しチャレンジ)', 'Mrs. GREEN APPLE(覚えたいVer.)'];
  const groups = splitArtists([{ songName: 'ダーリン', versions: credits.map(artist => ({ ...version, artist })) }]);
  assert.deepEqual(groups.map(s => s.versions.length).sort(), [1, 1, 2]);
  assert.equal(originalArtist('Rain', '秦基博(コラボwith過去のMEDA)'), '秦基博');
  assert.equal(originalArtist('Rain', '大江 千里'), '大江千里');
  for (const [title, credit, artist] of [['散花', '米津玄師/MEDA', 'MEDA'], ['Sing-ularity', '(初配信)', 'MEDA'], ['翼をください', '合唱 | [96.285]✨', '赤い鳥'],
    ['翼をください', '作詞:山上路夫、作曲・編曲:村井邦彦', '赤い鳥'], ['自傷無色', 'まふまふ)', 'まふまふ'], ['自傷無色', 'ねこぼーろ', 'ねこぼーろ']]) assert.equal(originalArtist(title, credit), artist);
});

test('月光 credit aliases retain the source artist without splitting either work', () => {
  const { splitArtists } = loadSource('modules/songs/songIdentity.ts');
  const credits = ['鬼塚ちひろ', '鬼束ちひろ', '鬼束ちひろ(コラボwith過去のMEDA)', 'キタニタツヤ feat.はるまきごはん', 'キタニタツヤ × はるまきごはん'];
  const groups = splitArtists([{ songName: '月光', versions: credits.map(artist => ({ ...version, artist })) }]);
  assert.deepEqual(groups.map(s => s.versions.length).sort(), [2, 3]);
  assert.deepEqual(groups.flatMap(s => s.versions.map(v => v.artist)).sort(), credits.sort());
});

test('same title gets separate artist counts, links and legacy timestamp selection', async () => {
  const { splitArtists } = loadSource('modules/songs/songIdentity.ts');
  const { timesSung } = loadSource('modules/analytics/cohortStats.ts');
  const { default: Page, generateMetadata } = loadSource('app/songs/[name]/page.tsx');
  const songs = splitArtists([{ songName: '月光', artist: 'A / B / Z', versions: [
    { ...version, artist: 'A / B' }, { ...version, artist: 'Ａ / b', timestampSeconds: 90 },
    { ...version, artist: 'Z', timestampSeconds: 120 },
  ] }]);
  assert.deepEqual(songs.map(s => timesSung(s, 'CULUA')), [2, 1]);
  const saved = songArchive.fetchSongsServer;
  songArchive.fetchSongsServer = async () => songs;
  const props = searchParams => ({ params: { name: '月光' }, searchParams });
  try {
    const chooser = await Page(props({}));
    assert.equal(chooser.type, 'main');
    const canonical = async q => (await generateMetadata(props(q))).alternates.canonical;
    assert.match(await canonical({ artist: 'A / B' }), /artist=A\+%2F\+B$/);
    assert.match(await canonical({ video: recorded.videoId, t: '120' }), /artist=Z$/);
    const detail = await Page(props({ video: recorded.videoId, t: '90' }));
    assert.equal(detail.props.children[1].props.selected, 1);
    assert.equal(detail.props.children[1].props.song.versions.length, 2);
  } finally { songArchive.fetchSongsServer = saved; }
});

test('a shared link with a since-corrected artist still opens the performance or the choice of artists', async () => {
  const { default: Page } = loadSource('app/songs/[name]/page.tsx');
  const song = (artist, timestampSeconds) => ({ songName: '曲', artist, versions: [{ ...version, artist, timestampSeconds }] });
  const open = searchParams => Page({ params: { name: '曲' }, searchParams: { artist: '舊名', ...searchParams } });
  const opened = page => page.props.children[1].props.song.artist;
  const saved = songArchive.fetchSongsServer;
  try {
    songArchive.fetchSongsServer = async () => [song('新名', 60)];
    assert.equal(opened(await open({})), '新名');
    songArchive.fetchSongsServer = async () => [song('別人', 60), song('新名', 90)];
    assert.equal(opened(await open({ video: recorded.videoId, t: '90' })), '新名');
    assert.equal(opened(await open({ artist: '別人', video: recorded.videoId, t: '90' })), '新名', 'the exact performance wins when it moved to another artist');
    assert.equal(opened(await open({ artist: '別人' })), '別人');
    assert.equal((await open({})).type, 'main');
  } finally { songArchive.fetchSongsServer = saved; }
});

test('grouping streams into songs keeps artists whose own name contains a separator', () => {
  const { songsFromStreams } = loadSource('data/songs/publicStreams.ts');
  const stream = (id, artist) => ({ ...recorded, videoId: id, songs: [{ id, position: 1, name: '曲', artist, version }] });
  assert.equal(songsFromStreams([stream('1', 'A / B'), stream('2', 'A / B')])[0].artist, 'A / B');
  assert.equal(songsFromStreams([stream('1', 'Z'), stream('2', 'A')])[0].artist, 'A / Z');
});

test('songs recorded at the same second keep their recorded order through the public payload', () => {
  const { packSongs, unpackSongs } = loadSource('data/songs/packedSongs.ts');
  const { projectStreams, songsFromStreams, streamsFromSongs } = loadSource('data/songs/publicStreams.ts');
  const names = ['C', 'A', 'B'];
  const streams = projectStreams([{ video_id: 'AAAAAAAAAAA', title: '歌枠', stream_date: '2026-01-02' }],
    names.map((name, i) => ({ id: name, video_id: 'AAAAAAAAAAA', position: i + 1, song_id: name, timestamp_seconds: 0, song_link: '', published: true })), names.map(name => ({ id: name, name, artist: 'X' })));
  const [stream] = streamsFromSongs(unpackSongs(packSongs(songsFromStreams(streams), streams)));
  assert.deepEqual(stream.songs.map(p => p.name), names);
});

test('the stream list and the song list write the same start time', () => {
  const { packSongs, unpackSongs } = loadSource('data/songs/packedSongs.ts');
  const { projectStreams, songsFromStreams } = loadSource('data/songs/publicStreams.ts');
  for (const [seconds, text] of [[0, '0:00:00'], [61, '0:01:01'], [7503, '2:05:03']]) {
    const streams = projectStreams([{ video_id: 'AAAAAAAAAAA', title: '歌枠', stream_date: '2026-01-02' }],
      [{ id: 'p', video_id: 'AAAAAAAAAAA', position: 1, song_id: 's', timestamp_seconds: seconds, song_link: '', published: true }], [{ id: 's', name: '夢追い人', artist: 'A' }]);
    const [song] = unpackSongs(packSongs(songsFromStreams(streams), streams));
    assert.deepEqual([streams[0].songs[0].version.timestamp, song.versions[0].timestamp], [text, text]);
  }
});

test('the song archive error page retries the server request instead of only resetting the boundary', async () => {
  const ErrorPage = loadSource('app/songs/error.tsx').default;
  let retries = 0;
  await act(async () => root.render(React.createElement(LanguageProvider, null, React.createElement(ErrorPage, { retry: () => { retries++; } }))));
  await act(async () => document.querySelector('main button').click());
  assert.equal(retries, 1);
});
