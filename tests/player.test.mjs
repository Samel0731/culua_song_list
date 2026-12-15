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
import { createRoot, hydrateRoot } from 'react-dom/client';
import { renderToString } from 'react-dom/server';
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const nativeRequire = createRequire(import.meta.url);

// Compile the actual TS components; use React's real hooks and a local DOM.
const cache = new Map();
function loadSource(relative) {
  const file = path.resolve(__dirname, '..', relative);
  if (cache.has(file)) return cache.get(file).exports;
  const sourceModule = { exports: {} };
  cache.set(file, sourceModule);
  const code = ts.transpileModule(fs.readFileSync(file, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX, esModuleInterop: true } }).outputText;
  const localRequire = name => {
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
const { PlayerProvider, usePlayer } = loadSource('modules/player/PlayerContext.tsx');
const { LanguageProvider, useLanguage } = loadSource('modules/i18n/LanguageContext.tsx');
const YouTubePlayer = loadSource('app/components/YouTubePlayer.tsx').default;
const { videoId } = loadSource('modules/content/featuredWorks.ts');
let dom, root;
beforeEach(() => {
  dom = new JSDOM('<!doctype html><html><head></head><body><div id="root"></div></body></html>', { url: 'http://localhost:3000' });
  global.window = dom.window;
  global.document = dom.window.document;
  global.IS_REACT_ACT_ENVIRONMENT = true;
  window.dispatchEvent(new window.StorageEvent('storage', { key: null }));
  root = createRoot(document.getElementById('root'));
});
afterEach(async () => { await act(async () => root.unmount()); dom.window.close(); delete global.window; delete global.document; });
const version = (seconds, url = 'https://youtu.be/Hx1KAdapT1M') => ({ date: '2026/01/01', streamUrl: url, streamTitle: 'Live', timestamp: String(seconds), timestampSeconds: seconds, songLink: '' });
const track = (name, versions) => ({ songName: name, artist: 'CULUA', versions });

test('saved language hydrates without a server/client mismatch and switches immediately', async () => {
  let state;
  function Probe() {
    state = useLanguage();
    return React.createElement('span', null, state.lang);
  }
  const tree = React.createElement(LanguageProvider, null, React.createElement(Probe));
  window.localStorage.setItem('app-language', 'ja');
  const html = renderToString(tree);
  assert.equal(html, '<span>zh</span>');
  await act(async () => root.unmount());
  const container = document.getElementById('root');
  container.innerHTML = html;
  const errors = [];
  await act(async () => { root = hydrateRoot(container, tree, { onRecoverableError: error => errors.push(error) }); });
  assert.equal(container.textContent, 'ja');
  assert.equal(document.documentElement.lang, 'ja');
  assert.deepEqual(errors, []);
  await act(async () => state.setLang('en'));
  assert.equal(container.textContent, 'en');
  assert.equal(window.localStorage.getItem('app-language'), 'en');
});

test('language follows changes in other tabs and falls back for invalid or cleared storage', async () => {
  function Probe() { return React.createElement('span', null, useLanguage().lang); }
  await act(async () => root.render(React.createElement(LanguageProvider, null, React.createElement(Probe))));
  const update = async value => {
    if (value === null) window.localStorage.clear();
    else window.localStorage.setItem('app-language', value);
    await act(async () => window.dispatchEvent(new window.StorageEvent('storage', { key: value === null ? null : 'app-language' })));
  };
  await update('ja'); assert.equal(document.getElementById('root').textContent, 'ja');
  await update('unsupported'); assert.equal(document.getElementById('root').textContent, 'zh');
  await update('en'); assert.equal(document.documentElement.lang, 'en');
  await update(null); assert.equal(document.documentElement.lang, 'zh-Hant');
});

test('blocked storage still allows language switching', async () => {
  Object.defineProperty(window, 'localStorage', { get() { throw new Error('Storage blocked'); }, configurable: true });
  let state;
  function Probe() { state = useLanguage(); return React.createElement('span', null, state.lang); }
  await act(async () => root.render(React.createElement(LanguageProvider, null, React.createElement(Probe))));
  assert.equal(state.lang, 'zh');
  await act(async () => state.setLang('ja'));
  assert.equal(document.getElementById('root').textContent, 'ja');
  assert.equal(document.documentElement.lang, 'ja');
});

test('failed storage writes do not prevent a language change', async () => {
  window.localStorage.setItem('app-language', 'en');
  window.localStorage.__proto__.setItem = () => { throw new Error('Storage full'); };
  let state;
  function Probe() { state = useLanguage(); return React.createElement('span', null, state.lang); }
  await act(async () => root.render(React.createElement(LanguageProvider, null, React.createElement(Probe))));
  await act(async () => state.setLang('ja'));
  assert.equal(document.getElementById('root').textContent, 'ja');
});

const packed = { streams: [{ videoId: 'Hx1KAdapT1M', title: 'Live', date: '2026-01-01', talent: 'CULUA', count: 2 }], songs: [['A', 'CULUA', [[0, 90]]], ['B', 'CULUA', [[0, 200]]]], stale: false, checkedAt: null };
/** Counts requests; respond may be replaced to hold or fail them. */
function serveSongs(respond = async () => new Response(JSON.stringify(packed))) {
  const server = { calls: [], respond };
  global.fetch = async url => { server.calls.push(String(url)); return server.respond(); };
  return server;
}
const featuredWorks = [track("Official A", [version(0)]), track("Official B", [version(0, "https://youtu.be/tXPQo3HHAi4")])];
async function provider(songs, originals = featuredWorks) {
  let state;
  function Probe() { const value = usePlayer(); React.useEffect(() => { state = value; }); return null; }
  await act(async () => root.render(React.createElement(PlayerProvider, { initialSongs: songs, initialOriginals: originals }, React.createElement(Probe))));
  return { get state() { return state; }, async call(name, ...args) { await act(async () => state[name](...args)); } };
}

test('archive navigation starts one request shared with subscribers and later visits', async () => {
  const server = serveSongs();
  const { state: { library } } = await provider();
  assert.deepEqual(server.calls, []);
  library.warm();
  assert.deepEqual(server.calls, ['/api/archive/songs']);
  const close = library.open(() => {});
  await library.load();
  close();
  library.warm();
  assert.equal(library.get().songs.length, 2);
  assert.equal(server.calls.length, 1);
});

test('the player, share card and focus page show the selected version artist with a song fallback', async () => {
  const [RightPanel, FocusPage] = ['app/components/RightPanel.tsx', 'app/focus/page.tsx'].map(file => loadSource(file).default);
  const song = { ...track('Shared title', [{ ...version(12), artist: 'Artist B' }, version(30)]), artist: 'Artist A / Artist B' };
  let player;
  function Probe() { player = usePlayer(); return null; }
  await act(async () => root.render(React.createElement(LanguageProvider, null, React.createElement(PlayerProvider, { initialSongs: [] }, React.createElement(Probe), React.createElement(RightPanel), React.createElement(FocusPage)))));
  await act(async () => player.playSong(song, song.versions[0]));
  await act(async () => document.querySelector('.player-extra button').click());
  const labels = () => ['.player-track small', '.player-details-title p', '[role="dialog"] h2 + p', '.hero-beams + div h1 + p'].map(selector => document.querySelector(selector)?.textContent);
  assert.deepEqual(labels(), ['Artist B', 'Artist B · 2026/01/01', 'Artist B', 'Artist B']);
  await act(async () => player.playSong(song, song.versions[1]));
  assert.deepEqual(labels(), ['Artist A / Artist B', 'Artist A / Artist B · 2026/01/01', 'Artist A / Artist B', 'Artist A / Artist B']);
});

test('focus mode asks to keep the screen on again when its tab becomes visible, until it is left', async t => {
  const FocusPage = loadSource('app/focus/page.tsx').default;
  const released = [];
  let requests = 0, visibility = 'visible', granted = Promise.resolve();
  Object.defineProperty(navigator, 'wakeLock', { configurable: true, value: { request: async () => { const id = ++requests; await granted; return { release: async () => released.push(id) }; } } });
  t.after(() => delete navigator.wakeLock);
  Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => visibility });
  const show = async value => { visibility = value; await act(async () => document.dispatchEvent(new window.Event('visibilitychange'))); };
  const open = () => act(async () => root.render(React.createElement(LanguageProvider, null, React.createElement(PlayerProvider, { initialSongs: [] }, React.createElement(FocusPage)))));
  await open();
  assert.equal(requests, 1);
  await show('hidden'); assert.equal(requests, 1);
  await show('visible'); assert.equal(requests, 2);
  await act(async () => root.render(null));
  assert.deepEqual(released, [2]);
  await show('visible'); assert.equal(requests, 2);

  let grant;
  granted = new Promise(resolve => { grant = resolve; });
  await open();
  await act(async () => root.render(null));
  await act(async () => grant());
  assert.deepEqual(released, [2, 3]);
});

test('refreshing archive data preserves active playback and uses the refreshed queue', async () => {
  const a=track('A',[version(90)]);
  const p=await provider([a]);await p.call('playSong',a);
  const request=p.state.playbackRequest, active=p.state.currentVersion;
  serveSongs();
  await act(async()=>p.state.library.load());
  assert.equal(p.state.library.get().songs.length,2);assert.equal(p.state.currentVersion,active);
  assert.equal(p.state.playbackRequest,request);assert.equal(p.state.isPlaying,true);
  await p.call('playNext');assert.equal(p.state.currentSong.songName,'B');
});
test('the song list loads only when next is needed, once, and then advances a single time', async () => {
  let release;
  const server = serveSongs(() => new Promise(resolve => { release = () => resolve(new Response(JSON.stringify(packed))); }));
  const p = await provider(undefined);
  const song = track('A', [version(90), version(10)]);
  await p.call('playSong', song);
  await p.call('toggleMode'); await p.call('playNext');
  assert.equal(p.state.currentVersion.timestampSeconds, 10);
  assert.deepEqual(server.calls, [], 'playing a song and looping its versions need no list');
  await p.call('toggleMode'); await p.call('toggleMode');
  const request = p.state.playbackRequest;
  await p.call('playNext'); await p.call('playNext');
  assert.equal(p.state.queueStatus, 'loading');
  assert.equal(p.state.currentSong, song, 'the current song stays while the list loads');
  assert.deepEqual(server.calls, ['/api/archive/songs']);
  await act(async () => release());
  assert.equal(p.state.currentSong.songName, 'B');
  assert.equal(p.state.playbackRequest, request + 1);
  assert.equal(p.state.queueStatus, 'ready');
  await p.call('playNext');
  assert.equal(p.state.currentSong.songName, 'A');
  assert.equal(server.calls.length, 1);
});

test('a song chosen or the player closed while the list loads cancels the waiting step', async () => {
  let release;
  serveSongs(() => new Promise(resolve => { release = () => resolve(new Response(JSON.stringify(packed))); }));
  const p = await provider(undefined);
  await p.call('playSong', track('A', [version(90)]));
  await p.call('playNext');
  await p.call('playSong', track('Chosen', [version(5)]));
  assert.equal(p.state.queueStatus, 'ready');
  await act(async () => release());
  assert.equal(p.state.currentSong.songName, 'Chosen');
  const q = await (async () => { await act(async () => root.unmount()); root = createRoot(document.getElementById('root')); return provider(undefined); })();
  await q.call('playSong', track('A', [version(90)]));
  await q.call('playNext'); await q.call('closePlayer');
  await act(async () => release());
  assert.equal(q.state.currentSong, null);
});

test('the last of several steps asked for while the list loads is the one that happens', async () => {
  let release;
  const three = { ...packed, songs: [...packed.songs, ['C', 'CULUA', [[0, 300]]]] };
  serveSongs(() => new Promise(resolve => { release = () => resolve(new Response(JSON.stringify(three))); }));
  const p = await provider(undefined);
  await p.call('playSong', track('B', [version(200)]));
  await p.call('playNext'); await p.call('playPrev');
  await act(async () => release());
  assert.equal(p.state.currentSong.songName, 'A');
});

test('a failed list keeps the current song and retry performs the step that was asked for', async () => {
  const server = serveSongs(async () => new Response('{}', { status: 503 }));
  const p = await provider(undefined);
  await p.call('playSong', track('A', [version(90)]));
  const request = p.state.playbackRequest;
  await p.call('playPrev');
  assert.equal(p.state.queueStatus, 'failed');
  assert.equal(p.state.currentSong.songName, 'A');
  assert.equal(p.state.playbackRequest, request, 'playback is not restarted');
  server.respond = async () => new Response(JSON.stringify(packed));
  await p.call('retryQueue');
  assert.equal(p.state.queueStatus, 'ready');
  assert.equal(p.state.currentSong.songName, 'B');
});

test('a failed refresh keeps the last list, and an official work never needs it', async () => {
  const server = serveSongs();
  const p = await provider(undefined);
  await p.call('playSong', featuredWorks[0]);
  await p.call('playNext');
  assert.equal(p.state.currentSong, featuredWorks[1]);
  assert.deepEqual(server.calls, []);
  await act(async () => p.state.library.load());
  server.respond = async () => new Response(JSON.stringify({ ...packed, songs: [packed.songs[0]], stale: true }));
  await act(async () => p.state.library.load());
  assert.deepEqual([p.state.library.get().songs.length, p.state.library.get().failed], [2, true], 'older fallback data does not replace a current list');
  server.respond = async () => { throw new Error('offline'); };
  await act(async () => p.state.library.load());
  assert.deepEqual([p.state.library.get().songs.length, p.state.library.get().loaded, p.state.library.get().failed], [2, true, true]);
});

test('packed songs restore every version, custom link and artist, and send each stream once', () => {
  const { packSongs, unpackSongs } = loadSource('utils/archive/packedSongs.ts');
  const stream = (id, title, talent) => ({ videoId: id, title, date: '2026-01-02', talent, count: 1 });
  const streams = [stream('AAAAAAAAAAA', '【歌枠】一', 'CULUA'), stream('BBBBBBBBBBB', '歌枠 二', 'MEDA')];
  const sung = (s, seconds, timestamp, songLink, artist) => ({ artist, talent: s.talent, date: s.date, streamUrl: `https://www.youtube.com/watch?v=${s.videoId}`, streamTitle: s.title, timestamp, timestampSeconds: seconds, songLink });
  const songs = [
    { songName: '夢追い人', artist: 'A / B', versions: [
      sung(streams[1], 4385, '1:13:05', 'https://www.youtube.com/watch?v=BBBBBBBBBBB&t=4385s', 'A'),
      sung(streams[0], 0, '0:00:00', 'https://www.youtube.com/watch?v=AAAAAAAAAAA', 'B'),
      sung(streams[0], 61, '0:01:01', 'https://example.com/custom', 'A / B'), sung(streams[0], 90, '0:01:30', '', 'A / B')] },
    { songName: '"引用"<b>', artist: '', versions: [sung(streams[0], 5, '0:00:05', '', '')] },
  ];
  const text = JSON.stringify(packSongs(songs, streams));
  assert.deepEqual(unpackSongs(JSON.parse(text)), songs);
  assert.equal(text.split('【歌枠】一').length, 2);
});

test('the bundled fallback list survives packing, with one title per stream', () => {
  const { packSongs, unpackSongs } = loadSource('utils/archive/packedSongs.ts');
  const { videoId: id } = loadSource('modules/content/featuredWorks.ts');
  const { songs } = nativeRequire('../utils/archive/legacy-snapshot.json');
  const streams = [...new Map(songs.flatMap(s => s.versions).map(v => [id(v.streamUrl), { videoId: id(v.streamUrl), title: v.streamTitle, date: v.date, talent: 'CULUA', count: 0 }])).values()];
  const withTalent = songs.map(s => ({ ...s, versions: s.versions.map(v => ({ ...v, talent: 'CULUA', streamTitle: streams.find(stream => stream.videoId === id(v.streamUrl)).title })) }));
  const sent = packSongs(songs, streams);
  assert.deepEqual(unpackSongs(sent), withTalent);
  assert.ok(Buffer.byteLength(JSON.stringify(sent)) * 4 < Buffer.byteLength(JSON.stringify(songs)));
});

test('missing archive and official sources never substitute fabricated tracks', async () => {
  const p = await provider([], []);
  await p.call('playRandom');
  assert.equal(p.state.currentSong, null);
});

test('same stream with different timestamps selects the requested version, and one-version loops replay', async () => {
  const song = track('A', [version(30), version(90)]);
  const p = await provider([song]);
  await p.call('playSong', song);
  await p.call('playSong', song, song.versions[1]);
  assert.equal(p.state.currentVersion.timestampSeconds, 90);
  assert.equal(p.state.isPlaying, true);
  await p.call('toggleMode');
  await p.call('playNext');
  assert.equal(p.state.currentVersion.timestampSeconds, 30);
  await p.call('playPrev');
  assert.equal(p.state.currentVersion.timestampSeconds, 90);
  const only = track('Only', [version(0)]);
  await p.call('playSong', only);
  const request = p.state.playbackRequest;
  await p.call('playNext');
  assert.equal(p.state.playbackRequest, request + 1);
  assert.equal(p.state.isPlaying, true);
});

test('list loop wraps, shuffle avoids immediate repeats, pause and close reset state', async () => {
  const a = track('A', [version(0)]), b = track('B', [version(25)]);
  const p = await provider([a, b]);
  await p.call('playSong', b);
  await p.call('playNext');
  assert.equal(p.state.currentSong.songName, 'A');
  await p.call('playPrev');
  assert.equal(p.state.currentSong.songName, 'B');
  await p.call('toggleMode'); await p.call('toggleMode');
  await p.call('playNext');
  assert.equal(p.state.currentSong.songName, 'A');
  await p.call('togglePlay'); assert.equal(p.state.isPlaying, false);
  await p.call('toggleExpand'); await p.call('closePlayer');
  assert.equal(p.state.currentSong, null);
  assert.equal(p.state.currentVersion, null);
  assert.equal(p.state.isExpanded, false);
});

test('empty archive can play curated works, invalid songs are ignored', async () => {
  const p = await provider([]);
  await p.call('playSong', track('Empty', []));
  assert.equal(p.state.currentSong, null);
  await p.call('playRandom');
  assert.ok(featuredWorks.includes(p.state.currentSong));
  await p.call('playNext'); assert.ok(featuredWorks.includes(p.state.currentSong));
});

test('official works queue within their credited artists', async () => {
  const work = (name, artist, url) => ({ ...track(name, [{ ...version(0, url), songLink: `https://rkmusic.jp/release/${name}` }]), artist });
  const culua = work('C1', 'CULUA', 'https://youtu.be/c1'), neun1 = work('N1', 'NEUN', 'https://youtu.be/n1'), neun2 = work('N2', 'NEUN', 'https://youtu.be/n2'), duo = work('D', 'CULUA / MEDA', 'https://youtu.be/d');
  const p = await provider([track('Cover', [version(30)])], [culua, neun1, neun2, duo]);
  await p.call('playSong', { ...neun1, songName: 'N1 card' });
  await p.call('playNext'); assert.equal(p.state.currentSong, neun2);
  await p.call('playNext'); assert.equal(p.state.currentSong, neun1);
  await p.call('playSong', culua);
  await p.call('playNext'); assert.equal(p.state.currentSong, duo);
  await p.call('playNext'); assert.equal(p.state.currentSong, culua);
});

test('iframe stays mounted across rerenders; timestamp changes and repeated requests load accurately', async () => {
  const calls = [], instances = [], statuses = [], playing = [];
  class FakePlayer {
    constructor(mount, options) {
      this.options = options; instances.push(this);
      const iframe = document.createElement('iframe');
      mount.replaceWith(iframe);
      // The real API adds transport methods only once its iframe is ready.
      const play = this.playVideo.bind(this), pause = this.pauseVideo.bind(this);
      this.playVideo = undefined;
      this.pauseVideo = undefined;
      queueMicrotask(() => {
        this.playVideo = play; this.pauseVideo = pause;
        options.events.onReady({ target: this });
      });
    }
    loadVideoById(options) { calls.push(['load', options]); }
    cueVideoById(options) { calls.push(['cue', options]); }
    playVideo() { calls.push(['play']); }
    pauseVideo() { calls.push(['pause']); }
    destroy() { calls.push(['destroy']); }
  }
  window.YT = { Player: FakePlayer };
  let props = { url: 'https://youtu.be/Hx1KAdapT1M', startTime: 10, playbackRequest: 1, isPlaying: true, onEnd: () => {}, onPlayingChange: value => playing.push(value), onStatus: value => statuses.push(value) };
  const render = async () => { await act(async () => root.render(React.createElement(YouTubePlayer, props))); };
  await render();
  const iframe = document.querySelector('iframe');
  assert.deepEqual(calls.filter(c => c[0] === 'load'), [['load', { videoId: 'Hx1KAdapT1M', startSeconds: 10 }]]);
  await render();
  assert.equal(document.querySelector('iframe'), iframe);
  assert.equal(instances.length, 1);
  assert.equal(calls.filter(c => c[0] === 'load').length, 1);
  props = { ...props, startTime: 120, playbackRequest: 2 }; await render();
  assert.equal(calls.filter(c => c[0] === 'load').at(-1)[1].startSeconds, 120);
  props = { ...props, playbackRequest: 3 }; await render();
  assert.equal(calls.filter(c => c[0] === 'load').length, 3);
  props = { ...props, isPlaying: false }; await render();
  assert.equal(calls.at(-1)[0], 'pause');
  assert.equal(instances.length, 1);
  await act(async () => instances[0].options.events.onAutoplayBlocked());
  assert.equal(statuses.at(-1), 'blocked'); assert.equal(playing.at(-1), false);
  await act(async () => instances[0].options.events.onError());
  assert.equal(statuses.at(-1), 'error');
  await act(async () => root.unmount());
  assert.equal(calls.at(-1)[0], 'destroy');
});

test('reopening the player loads the YouTube script again after it failed', async () => {
  const statuses = [], scripts = () => [...document.querySelectorAll('script[src="https://www.youtube.com/iframe_api"]')];
  const props = { url: 'https://youtu.be/Hx1KAdapT1M', startTime: 10, playbackRequest: 1, isPlaying: true, onEnd: () => {}, onPlayingChange: () => {}, onStatus: value => statuses.push(value) };
  const open = () => act(async () => root.render(React.createElement(YouTubePlayer, props)));
  await open();
  const [failed] = scripts();
  await act(async () => failed.dispatchEvent(new window.Event('error')));
  assert.deepEqual(statuses, ['error']);
  await act(async () => root.render(null));
  await open();
  assert.equal(scripts().length, 1);
  assert.notEqual(scripts()[0], failed);
});

test('video URL formats reject unrelated hosts and support live, shorts, watch and embed', () => {
  assert.equal(videoId('https://youtu.be/Hx1KAdapT1M?t=20'), 'Hx1KAdapT1M');
  for (const url of ['https://www.youtube.com/watch?v=Hx1KAdapT1M', 'https://youtube.com/live/Hx1KAdapT1M', 'https://youtube.com/shorts/Hx1KAdapT1M', 'https://www.youtube-nocookie.com/embed/Hx1KAdapT1M']) assert.equal(videoId(url), 'Hx1KAdapT1M');
  assert.equal(videoId('https://example.com/watch?v=Hx1KAdapT1M'), '');
  assert.equal(videoId('invalid'), '');
});
