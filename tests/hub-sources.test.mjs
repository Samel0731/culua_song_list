import { test, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';

const require = createRequire(import.meta.url), repo = fileURLToPath(new URL('../', import.meta.url));
// The real fetcher with Next's cache layers reduced to plain calls; the network is faked below.
const stubs = { 'server-only': {}, 'next/cache': { unstable_cache: fn => fn }, react: { cache: fn => fn } };
function load(file, cache = new Map()) {
  file = path.resolve(repo, file);
  if (cache.has(file)) return cache.get(file).exports;
  const mod = { exports: {} }; cache.set(file, mod);
  const code = ts.transpileModule(fs.readFileSync(file, 'utf8'), { compilerOptions: { target: ts.ScriptTarget.ES2020, module: ts.ModuleKind.CommonJS, esModuleInterop: true } }).outputText;
  const resolver = name => stubs[name] || (name.endsWith('.mjs') ? require(path.resolve(path.dirname(file), name)) : name.startsWith('.') ? load(path.resolve(path.dirname(file), `${name}.ts`), cache) : require(name));
  vm.runInThisContext(`(function(require,module,exports){${code}\n})`, { filename: file })(resolver, mod, mod.exports);
  return mod.exports;
}

const listing = rows => `<ul class="cmn_info_list">${rows.map(([id, title]) => `<li><a class="cmn_info_rack" href="https://rkmusic.jp/info/${id}/"><div class="cmn_date_tag_box"><span class="c_fill_white">EVENT</span><span>2026.10.30</span></div><h2 class="title">${title}</h2></a></li>`).join('')}</ul>`;
const article = (date, cast) => `<main><h1>Event</h1><h3>日時</h3><p>${date}</p><h3>出演者</h3><p>${cast}</p></main>`;
const pages = {
  'https://rkmusic.jp/info/': listing([[1, 'CULUA ONE-MAN LIVE'], [2, 'RK Music 年末SPイベント'], [3, 'HACHI ONE-MAN LIVE']]),
  'https://rkmusic.jp/info/?tag=culua': listing([]), 'https://rkmusic.jp/info/?tag=meda': listing([]),
  'https://rkmusic.jp/info/1/': article('2027年1月10日', 'CULUA'), 'https://rkmusic.jp/info/2/': article('2026年12月27日(日)', 'MEDA<br>NEUN<br>XIDEN'),
  'https://rkmusic.jp/info/3/': article('2027年2月1日', 'HACHI'),
};
const originalFetch = global.fetch;
afterEach(() => { global.fetch = originalFetch; });
const serve = (failing = []) => { global.fetch = async url => {
  const body = pages[String(url)];
  return failing.includes(String(url)) || body === undefined ? { ok: false, status: 500, text: async () => '' } : { ok: true, status: 200, text: async () => body };
}; };

test('shared events found through their cast reach the news list and timeline', async () => {
  serve();
  const hub = await load('utils/fetchHubContent.ts').fetchHubContent();
  assert.deepEqual(hub.news.map(n => [n.title, n.artists]), [['CULUA ONE-MAN LIVE', ['CULUA']], ['RK Music 年末SPイベント', ['NEUN', 'MEDA']]]);
  assert.deepEqual(hub.timeline.filter(t => t.kind === 'event').map(t => t.date).sort(), ['2026-12-27', '2027-01-10']);
  assert.equal(hub.sources.find(s => s.name === 'RK Music · News').status, 'ready');
});

test('an unreadable event article keeps the other news but marks the source as failed', async () => {
  serve(['https://rkmusic.jp/info/3/']);
  const hub = await load('utils/fetchHubContent.ts').fetchHubContent();
  assert.equal(hub.news.length, 2);
  assert.equal(hub.timeline.filter(t => t.kind === 'event').length, 2);
  assert.equal(hub.sources.find(s => s.name === 'RK Music · News').status, 'error');
});
