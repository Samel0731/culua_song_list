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

const recorded = { videoId: 'GzB_HSosjw8', title: '【歌枠】新曲でました', date: '2026-08-31', count: 1 };
const version = { artist: 'CULUA', date: '2026-08-31', streamUrl: 'https://www.youtube.com/watch?v=GzB_HSosjw8', streamTitle: recorded.title, timestamp: '1:00', timestampSeconds: 60, songLink: '' };
const index = { streams: [recorded], songs: [], stale: false, checkedAt: '2026-12-01T00:00:00.000Z' };
const detail = { stream: { ...recorded, songs: [{ id: 'p1', position: 1, name: 'at dawn', artist: 'CULUA', version }] }, stale: false, checkedAt: index.checkedAt };
const ready = { status: 'ready', feedSize: 15, streams: [{ videoId: '_BXHlP4-C54', title: '【AceeeZ主催歌枠リレー】うたいます' }, { videoId: 'GzB_HSosjw8', title: recorded.title }] };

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
  const html = renderToString(tree({ channel: ready }));
  assert.match(html, /讀取中/);
  assert.doesNotMatch(html, /沒有符合條件的直播/);
  assert.doesNotMatch(html, /尚未收錄於本站/);
});

test('singing streams in the channel feed but not in the archive are listed with their scope', async () => {
  serve();
  await act(async () => root.render(tree({ channel: ready })));
  await act(async () => {});
  assert.match(text(), /官方頻道最近 15 部影片中，有 1 部標題含「歌枠」的影片尚未收錄於本站/);
  const links = [...document.querySelectorAll('.stream-channel-pending a')].map(a => a.getAttribute('href'));
  assert.deepEqual(links, ['https://www.youtube.com/watch?v=_BXHlP4-C54']);
  assert.match(text(), /at dawn/);
});

test('a current archive and an unreadable feed are stated, not left blank or counted as zero', async () => {
  serve();
  await act(async () => root.render(tree({ channel: { ...ready, streams: [ready.streams[1]] } })));
  await act(async () => {});
  assert.match(text(), /標題含「歌枠」的影片都已收錄/);
  await act(async () => root.render(tree({ channel: { status: 'error' } })));
  await act(async () => {});
  assert.match(text(), /暫時無法核對官方頻道/);
  assert.doesNotMatch(text(), /都已收錄/);
});

test('a failed archive read shows the error without claiming there are no matching streams', async () => {
  serve(true);
  await act(async () => root.render(tree({ channel: ready })));
  await act(async () => {});
  assert.match(text(), /無法讀取資料/);
  assert.doesNotMatch(text(), /沒有符合條件的直播/);
  assert.doesNotMatch(text(), /尚未收錄於本站/);
});
