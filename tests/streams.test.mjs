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
const navigation = { useRouter: () => ({ push() {}, replace() {} }), usePathname: () => '/songs', useSearchParams: () => new URLSearchParams('view=streams') };
const cache = new Map();
function loadSource(relative) {
  const file = path.resolve(__dirname, '..', relative);
  if (cache.has(file)) return cache.get(file).exports;
  const sourceModule = { exports: {} };
  cache.set(file, sourceModule);
  const code = ts.transpileModule(fs.readFileSync(file, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020, jsx: ts.JsxEmit.ReactJSX, esModuleInterop: true } }).outputText;
  const localRequire = name => {
    if (name === 'next/navigation') return navigation;
    if (name === 'next/link') return { __esModule: true, default: ({ href, children, ...props }) => React.createElement('a', { href, ...props }, children) };
    if (name.startsWith('@/')) {
      const base = name.slice(2);
      const ext = fs.existsSync(path.resolve(__dirname, '..', `${base}.tsx`)) ? '.tsx' : '.ts';
      return loadSource(base + ext);
    }
    const sibling = ['.tsx', '.ts'].map(ext => path.resolve(path.dirname(file), name + ext)).find(fs.existsSync);
    if (name.startsWith('./') && sibling) return loadSource(path.relative(path.resolve(__dirname, '..'), sibling));
    if (name.startsWith('./') && name.endsWith('.mjs')) return loadSource(path.relative(path.resolve(__dirname, '..'), path.resolve(path.dirname(file), name)));
    return nativeRequire(name);
  };
  vm.runInThisContext(`(function(require,module,exports){${code}\n})`, { filename: file })(localRequire, sourceModule, sourceModule.exports);
  return sourceModule.exports;
}
const StreamSetlists = loadSource('app/components/archive/StreamSetlists.tsx').default;
const { PlayerProvider } = loadSource('context/PlayerContext.tsx');
const { LanguageProvider } = loadSource('context/LanguageContext.tsx');
const tree = props => React.createElement(LanguageProvider, null, React.createElement(PlayerProvider, null, React.createElement(StreamSetlists, props)));

const recorded = { videoId: 'GzB_HSosjw8', title: '【歌枠】新曲でました', date: '2026-08-31', talent: 'CULUA', count: 1 };
const version = { artist: 'CULUA', date: '2026-08-31', streamUrl: 'https://www.youtube.com/watch?v=GzB_HSosjw8', streamTitle: recorded.title, timestamp: '1:00', timestampSeconds: 60, songLink: '' };
const index = { streams: [recorded], songs: [], stale: false, checkedAt: '2026-12-01T00:00:00.000Z' };
const detail = { stream: { ...recorded, songs: [{ id: 'p1', position: 1, name: 'at dawn', artist: 'CULUA', version }] }, stale: false, checkedAt: index.checkedAt };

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
const serve = (failing = false) => { global.fetch = async url => failing ? { ok: false, json: async () => ({}) } : { ok: true, json: async () => String(url).includes('video=') ? detail : index }; };
const text = () => document.getElementById('root').textContent;

test('the first render says the setlists are loading, never that no stream matches', () => {
  const html = renderToString(tree({}));
  assert.match(html, /讀取中/);
  assert.doesNotMatch(html, /沒有符合條件的直播/);
});

test('archive upkeep notes are not shown to visitors', async () => {
  global.fetch = async url => ({ ok: true, json: async () => String(url).includes('video=') ? detail : { ...index, stale: true } });
  await act(async () => root.render(tree({})));
  await act(async () => {});
  assert.match(text(), /at dawn/);
  assert.doesNotMatch(text(), /官方頻道|尚未收錄|既有歌單資料|按直播日期排序/);
});

test('a failed archive read shows the error without claiming there are no matching streams', async () => {
  serve(true);
  await act(async () => root.render(tree({})));
  await act(async () => {});
  assert.match(text(), /無法讀取資料/);
  assert.doesNotMatch(text(), /沒有符合條件的直播/);
});

test('choosing a talent lists only that talent streams and opens its latest one', async () => {
  const neun = { videoId: 'NEUNsing001', title: '[ SINGING ] 神にちわ～ [ NEUN ]', date: '2026-12-03', talent: 'NEUN', count: 0 };
  global.fetch = async url => ({ ok: true, json: async () => String(url).includes('video=') ? { stream: { ...neun, songs: [] } } : { ...index, streams: [neun, recorded] } });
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
  global.fetch = async url => ({ ok: true, json: async () => String(url).includes('video=') ? detail : { ...index, songs, streams: [mv, recorded, old, neun] } });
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
  const { songsPerStream, artistRows } = loadSource('utils/archive/cohortStats.ts');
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

test('the server preview shows the first songs and true totals before the list loads, and never answers another search', async () => {
  const SongsContent = loadSource('app/components/archive/SongsContent.tsx').default;
  const { songPreview } = loadSource('utils/songPreview.ts');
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

test('grouping streams into songs keeps artists whose own name contains a separator', () => {
  const { songsFromStreams } = loadSource('utils/archive/publicStreams.ts');
  const stream = (id, artist) => ({ ...recorded, videoId: id, songs: [{ id, position: 1, name: '曲', artist, version }] });
  assert.equal(songsFromStreams([stream('1', 'A / B'), stream('2', 'A / B')])[0].artist, 'A / B');
  assert.equal(songsFromStreams([stream('1', 'Z'), stream('2', 'A')])[0].artist, 'A / Z');
});

test('the stream list and the song list write the same start time', () => {
  const { packSongs, unpackSongs } = loadSource('utils/archive/packedSongs.ts');
  const { projectStreams, songsFromStreams } = loadSource('utils/archive/publicStreams.ts');
  for (const [seconds, text] of [[0, '0:00:00'], [61, '0:01:01'], [7503, '2:05:03']]) {
    const streams = projectStreams([{ video_id: 'AAAAAAAAAAA', title: '歌枠', stream_date: '2026-01-02' }],
      [{ id: 'p', video_id: 'AAAAAAAAAAA', position: 1, song_id: 's', timestamp_seconds: seconds, song_link: '', published: true }], [{ id: 's', name: '夢追い人', artist: 'A' }]);
    const [song] = unpackSongs(packSongs(songsFromStreams(streams), streams));
    assert.deepEqual([streams[0].songs[0].version.timestamp, song.versions[0].timestamp], [text, text]);
  }
});
