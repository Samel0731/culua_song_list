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

// Compile the real component; only the Next.js router is replaced.
const navigation = { useRouter: () => ({ push() {}, replace() {} }), usePathname: () => '/songs', useSearchParams: () => new URLSearchParams('view=streams') };
const cache = new Map();
function loadSource(relative) {
  const file = path.resolve(__dirname, '..', relative);
  if (cache.has(file)) return cache.get(file).exports;
  const sourceModule = { exports: {} };
  cache.set(file, sourceModule);
  const code = ts.transpileModule(fs.readFileSync(file, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX, esModuleInterop: true } }).outputText;
  const localRequire = name => {
    if (name === 'next/navigation') return navigation;
    if (name.startsWith('@/')) {
      const base = name.slice(2);
      const ext = fs.existsSync(path.resolve(__dirname, '..', `${base}.tsx`)) ? '.tsx' : '.ts';
      return loadSource(base + ext);
    }
    return nativeRequire(name);
  };
  vm.runInThisContext(`(function(require,module,exports){${code}\n})`, { filename: file })(localRequire, sourceModule, sourceModule.exports);
  return sourceModule.exports;
}
const StreamSetlists = loadSource('app/components/archive/StreamSetlists.tsx').default;
const { PlayerProvider } = loadSource('context/PlayerContext.tsx');
const { LanguageProvider } = loadSource('context/LanguageContext.tsx');
const tree = props => React.createElement(LanguageProvider, null, React.createElement(PlayerProvider, { initialSongs: [] }, React.createElement(StreamSetlists, props)));

const recorded = { videoId: 'GzB_HSosjw8', title: '【歌枠】新曲でました', date: '2026-08-31', talent: 'CULUA', count: 1 };
const version = { artist: 'CULUA', date: '2026-08-31', streamUrl: 'https://www.youtube.com/watch?v=GzB_HSosjw8', streamTitle: recorded.title, timestamp: '1:00', timestampSeconds: 60, songLink: '' };
const index = { streams: [recorded], songs: [], stale: false, checkedAt: '2026-12-01T00:00:00.000Z' };
const detail = { stream: { ...recorded, songs: [{ id: 'p1', position: 1, name: 'at dawn', artist: 'CULUA', version }] }, stale: false, checkedAt: index.checkedAt };
const ready = { status: 'ready', talent: 'CULUA', feedSize: 15, streams: [{ videoId: '_BXHlP4-C54', title: '【AceeeZ主催歌枠リレー】うたいます' }, { videoId: 'GzB_HSosjw8', title: recorded.title }] };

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
  const html = renderToString(tree({ channels: [ready] }));
  assert.match(html, /讀取中/);
  assert.doesNotMatch(html, /沒有符合條件的直播/);
  assert.doesNotMatch(html, /尚未收錄於本站/);
});

test('singing streams in the channel feed but not in the archive are listed with their scope', async () => {
  serve();
  await act(async () => root.render(tree({ channels: [ready] })));
  await act(async () => {});
  assert.match(text(), /CULUA 官方頻道最近 15 部影片中，收錄範圍內有 1 部依標題判斷為歌回直播的影片尚未收錄於本站/);
  const links = [...document.querySelectorAll('.stream-channel-pending a')].map(a => a.getAttribute('href'));
  assert.deepEqual(links, ['https://www.youtube.com/watch?v=_BXHlP4-C54']);
  assert.match(text(), /at dawn/);
});

test('a current archive and an unreadable feed are stated, not left blank or counted as zero', async () => {
  serve();
  await act(async () => root.render(tree({ channels: [{ ...ready, streams: [ready.streams[1]] }] })));
  await act(async () => {});
  assert.match(text(), /依標題判斷為歌回直播的影片都已收錄/);
  await act(async () => root.render(tree({ channels: [{ status: 'error', talent: 'CULUA' }] })));
  await act(async () => {});
  assert.match(text(), /暫時無法核對 CULUA 官方頻道/);
  assert.doesNotMatch(text(), /都已收錄/);
});

test('a failed archive read shows the error without claiming there are no matching streams', async () => {
  serve(true);
  await act(async () => root.render(tree({ channels: [ready] })));
  await act(async () => {});
  assert.match(text(), /無法讀取資料/);
  assert.doesNotMatch(text(), /沒有符合條件的直播/);
  assert.doesNotMatch(text(), /尚未收錄於本站/);
});

test('choosing a talent lists only that talent streams and opens its latest one', async () => {
  const neun = { videoId: 'NEUNsing001', title: '[ SINGING ] 神にちわ～ [ NEUN ]', date: '2026-12-03', talent: 'NEUN', count: 0 };
  global.fetch = async url => ({ ok: true, json: async () => String(url).includes('video=') ? { stream: { ...neun, songs: [] } } : { ...index, streams: [neun, recorded] } });
  await act(async () => root.render(tree({ talent: 'CULUA', channels: [] })));
  await act(async () => {});
  const options = () => [...document.querySelectorAll('select option')].map(o => o.value).filter(Boolean);
  assert.deepEqual(options(), ['GzB_HSosjw8']);
  assert.match(document.querySelector('h3').textContent, /新曲でました/);
  await act(async () => root.render(tree({ talent: 'NEUN', channels: [] })));
  await act(async () => {});
  assert.deepEqual(options(), ['NEUNsing001']);
  assert.match(text(), /NEUN · /);
});

test('switching talent drops the other talent songs from a picked artist, and empty statistics say so', async () => {
  global.window.IntersectionObserver = global.IntersectionObserver = class { observe() {} disconnect() {} };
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
