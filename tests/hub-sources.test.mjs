import { test, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { gunzipSync } from 'node:zlib';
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
  const hub = await load('modules/content/fetchHubContent.ts').fetchHubContent();
  assert.deepEqual(hub.news.map(n => [n.title, n.artists]), [['CULUA ONE-MAN LIVE', ['CULUA']], ['RK Music 年末SPイベント', ['NEUN', 'MEDA']]]);
  assert.deepEqual(hub.timeline.filter(t => t.kind === 'event').map(t => t.date).sort(), ['2026-12-27', '2027-01-10']);
  assert.equal(hub.sources.find(s => s.name === 'RK Music · News').status, 'ready');
});

test('an unreadable event article keeps the other news but marks the source as failed', async () => {
  serve(['https://rkmusic.jp/info/3/']);
  const hub = await load('modules/content/fetchHubContent.ts').fetchHubContent();
  assert.equal(hub.news.length, 2);
  assert.equal(hub.timeline.filter(t => t.kind === 'event').length, 2);
  assert.equal(hub.sources.find(s => s.name === 'RK Music · News').status, 'error');
});

test('a failed YouTube read rejects before the cache can store it', async () => {
  const original = stubs['next/cache'];
  const stored = new Map();
  const videoUrl = 'https://www.youtube.com/feeds/videos.xml?channel_id=UCn1Zf28m6WbhMDjMjdIjOIA';
  stubs['next/cache'] = { unstable_cache: (fn, [key]) => async () => {
    if (!stored.has(key)) stored.set(key, await fn());
    return stored.get(key);
  } };
  serve();
  const fetchPage = global.fetch;
  let online = false;
  global.fetch = url => online && String(url) === videoUrl ? Promise.resolve(new Response('<feed><title>CULUA</title></feed>')) : fetchPage(url);
  try {
    const { fetchHubContent } = load('modules/content/fetchHubContent.ts');
    const source = async () => (await fetchHubContent()).sources.find(s => s.url === videoUrl);
    assert.equal((await source()).status, 'error');
    assert.equal([...stored.keys()].some(key => key.startsWith('culua-official-videos-')), false);
    online = true;
    assert.equal((await source()).status, 'ready');
  } finally { stubs['next/cache'] = original; }
});

test('a published archive over the 2 MB cache limit is stored compressed and read back intact', async () => {
  const songs = Array.from({ length: 20000 }, (_, i) => ({ songName: `夜に駆ける ${i}`, title: '【歌枠】お歌うたう "聴いて"', videoId: `v${(i * 2654435761 % 4294967296).toString(36)}`, timestamp: i * 37 }));
  const original = stubs['next/cache'];
  let stored;
  stubs['next/cache'] = { unstable_cache: fn => async () => (stored = await fn()) };
  try {
    const read = load('data/cache/compressedCache.ts').compressedCache(async () => ({ songs }), 'key');
    assert.deepEqual(await read(), { songs });
  } finally { stubs['next/cache'] = original; }
  const limit = 2 * 1024 * 1024;
  assert.ok(JSON.stringify(JSON.stringify({ songs })).length > limit, 'uncompressed, Next.js would refuse it');
  assert.ok(JSON.stringify(stored).length < limit);
});
test('the member export is compressed, so an archive of this size fits the 6 MB response limit',async()=>{
  const rows=Array.from({length:14000},(_,i)=>({id:`00000000-0000-4000-8000-${String(i).padStart(12,'0')}`,video_id:'GzB_HSosjw8',name:`夜に駆ける ${i}`,artist:'YOASOBI',reasons:['需要兩位不同作者'],source_key:`youtube:GzB_HSosjw8:${i}`}));
  const db={from:table=>({select:()=>({order:()=>({range:async(start,end)=>({data:['archive_candidates','archive_performances'].includes(table)?rows.slice(start,end+1):[],error:null})})})})};
  stubs['@/data/supabase/supabaseServer']={requireMember:async()=>({db})};stubs['@/modules/archive/api']={apiError:error=>{throw error;}};stubs['@/data/supabase/readAll']=load('data/supabase/readAll.ts');
  const response=await load('app/api/admin/export/route.ts').GET();
  assert.equal(response.headers.get('content-encoding'),'gzip');assert.equal(response.headers.get('cache-control'),'private, no-store');
  const bytes=Buffer.from(await response.arrayBuffer()),text=gunzipSync(bytes).toString('utf8');
  assert.deepEqual(JSON.parse(text).candidates,rows);
  const limit=6*1024*1024;assert.ok(Buffer.byteLength(text)>limit,'uncompressed it would be refused');assert.ok(bytes.toString('base64').length<limit);
});

test('disabled hub sources make no network requests, even with curation URLs configured', async t => {
  const config = await import('../config/site.mjs');
  const calls = [];
  global.fetch = async url => { calls.push(url); throw new Error('unexpected request'); };
  const key = '../../config/site.mjs';
  const urls = ['FANART_SHEET_CSV_URL', 'FEATURED_WORKS_SHEET_CSV_URL'];
  for (const name of urls) {
    const original = process.env[name];
    process.env[name] = 'https://docs.google.com/spreadsheets/d/e/test/pub?output=csv';
    t.after(() => {
      if (original === undefined) delete process.env[name];
      else process.env[name] = original;
    });
  }
  stubs[key] = { ...config, site: { ...config.site, features: { rkMusic: false, fanart: false } } };
  try {
    const hub = await load('modules/content/fetchHubContent.ts').fetchHubContent();
    assert.deepEqual(calls, []);
    assert.deepEqual(hub.sources, []);
    assert.deepEqual(hub.works, []);
  } finally { delete stubs[key]; }
});
