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
import * as three from 'three';

const require = createRequire(import.meta.url), repo = fileURLToPath(new URL('../', import.meta.url));
const cache = new Map();
function load(file) {
  file = path.resolve(repo, file);
  if (cache.has(file)) return cache.get(file).exports;
  const mod = { exports: {} }; cache.set(file, mod);
  const code = ts.transpileModule(fs.readFileSync(file, 'utf8'), { compilerOptions: { target: ts.ScriptTarget.ES2017, module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX, esModuleInterop: true } }).outputText;
  const resolver = name => {
    if (name === 'three') return three;
    if (name === 'next/navigation') return { usePathname: () => '/stage' };
    if (name === 'next/link') return { __esModule: true, default: ({ href, children, ...rest }) => React.createElement('a', { href, ...rest }, children) };
    if (name.startsWith('@/') || name.startsWith('.')) {
      const base = name.startsWith('@/') ? path.resolve(repo, name.slice(2)) : path.resolve(path.dirname(file), name);
      if (name.endsWith('.mjs')) return require(base);
      const target = ['.ts', '.tsx'].map(ext => base + ext).find(fs.existsSync);
      if (target) return load(target);
    }
    return require(name);
  };
  vm.runInThisContext(`(function(require,module,exports){${code}\n})`, { filename: file })(resolver, mod, mod.exports);
  return mod.exports;
}
const scenes = load('modules/lyric-stage/scenes.ts');
const timeline = load('modules/lyric-stage/timeline.ts');

test('lyric scenes use Japanese lyrics at ordered MV times, link official videos, and have copy in every language', () => {
  const names = scenes.lyricScenes.map(s => s.songName);
  assert.equal(new Set(names).size, names.length);
  for (const scene of scenes.lyricScenes) {
    assert.match(scene.officialVideoUrl, /^https:\/\/www\.youtube\.com\/watch\?v=[A-Za-z0-9_-]{11}$/);
    assert.ok(scene.zones.length >= 1);
    assert.equal(new Set(scene.zones.map(z => z.id)).size, scene.zones.length);
    for (const [i, line] of scene.lyrics.entries()) {
      assert.equal(typeof line.text, 'string');
      assert.ok(line.text.trim());
      assert.match(line.text, /[\p{Script=Hiragana}\p{Script=Katakana}]/u, `${scene.songName}: lyrics remain in Japanese`);
      assert.ok(Number.isFinite(line.seconds) && line.seconds >= 0 && line.seconds < scene.durationSeconds);
      assert.ok(i === 0 || line.seconds > scene.lyrics[i - 1].seconds, 'lyric times rise strictly');
    }
    assert.ok(scene.bpm === null || scene.bpm >= 40 && scene.bpm <= 260, `${scene.songName}: tempo is null or a real BPM`);
    assert.ok(Number.isFinite(scene.beatOffsetSeconds) && scene.beatOffsetSeconds >= 0 && scene.beatOffsetSeconds < scene.durationSeconds);
    if (scene.windows) {
      const { dawn, out } = scene.windows;
      assert.ok(dawn >= 0 && dawn < out && out <= scene.durationSeconds, `${scene.songName}: the city's windows go out within the song`);
    }
    for (const zone of scene.zones) {
      assert.ok(scenes.motifs.includes(zone.motif));
      assert.ok(zone.mvSeconds === null || Number.isInteger(zone.mvSeconds) && zone.mvSeconds >= 0 && zone.mvSeconds < scene.durationSeconds);
      for (const lang of ['zh', 'ja', 'en']) assert.ok(zone.title[lang] && zone.caption[lang], `${zone.id} ${lang} copy`);
    }
  }
  assert.equal(scenes.lyricSceneFor(' 同じ夜にいよう ').artist, 'CULUA');
  assert.equal(scenes.lyricSceneFor('missing'), undefined);
  assert.equal(scenes.stagePath('同じ夜にいよう'), `/stage/${encodeURIComponent('同じ夜にいよう')}`);
});

test('long lyric lines break into two rows at the space or comma nearest the middle, else after a particle', () => {
  assert.deepEqual(scenes.splitLine('ラベルの箱'), ['ラベルの箱']);
  assert.deepEqual(scenes.splitLine('あいうえおかきくけこ　さしすせそたち'), ['あいうえおかきくけこ', 'さしすせそたち'], 'the space itself is dropped');
  assert.deepEqual(scenes.splitLine('あいうえおかきく、けこさしすせそ'), ['あいうえおかきく、', 'けこさしすせそ'], 'the comma stays at the end of the first row');
  assert.deepEqual(scenes.splitLine('あいうえおかきくけこさしすせ'), ['あいうえおかき', 'くけこさしすせ']);
  assert.deepEqual(scenes.splitLine('しずかなよるをこえてあるいてゆく'), ['しずかなよるをこえて', 'あるいてゆく'], 'without punctuation it breaks after a particle');
  assert.deepEqual(scenes.splitLine('普通じゃないことを\n逆さまっていうなら、'), ['普通じゃないことを', '逆さまっていうなら、']);
  for (const scene of scenes.lyricScenes) for (const line of scene.lyrics) assert.ok(scenes.splitLine(line.text).length <= 2);
});

test('only characters from the lyric lines fall as rain, and no lines means no rain', () => {
  for (const scene of scenes.lyricScenes) {
    const lyrics = scene.lyrics.map(line => line.text).join('');
    const rain = scenes.rainCharacters(scene);
    assert.ok(rain.length <= 64);
    for (const char of rain) assert.ok(lyrics.includes(char) && !/[\s、。]/u.test(char), `${char} comes from a lyric line`);
    assert.deepEqual(scenes.rainCharacters({ ...scene, lyrics: [] }), []);
  }
});

test('all 51 owner-supplied cues select the right lyric before, at and after boundaries and backward seeks', () => {
  const scene = scenes.lyricScenes[0], { lyrics, durationSeconds: duration } = scene;
  assert.equal(scene.bpm, 150, 'owner-supplied tempo');
  assert.deepEqual(lyrics.map(line => line.seconds), [14, 20, 26, 33, 39, 42, 46, 49, 52, 58, 65, 71, 76, 79, 80, 83, 87, 91, 97, 100, 116, 120, 123, 126, 129, 132, 136, 139, 142,
    145, 152, 157, 164, 167, 174, 181, 187, 191, 194, 196, 199, 201, 206, 208, 211, 215, 219, 225, 232, 239, 241]);
  for (const [i, line] of lyrics.entries()) {
    assert.equal(timeline.lyricAt(lyrics, duration, line.seconds - .001)?.line ?? null, lyrics[i - 1] ?? null);
    const active = timeline.lyricAt(lyrics, duration, line.seconds);
    assert.equal(active.line, line);
    assert.equal(active.end, lyrics[i + 1]?.seconds ?? duration);
    assert.equal(timeline.lyricAt(lyrics, duration, active.end - .001).line, line);
  }
  for (const line of [...lyrics].reverse()) assert.equal(timeline.lyricAt(lyrics, duration, line.seconds).line, line);
  assert.equal(timeline.lyricAt(lyrics, duration, 0), null);
  assert.equal(timeline.lyricAt(lyrics, duration, duration), null);
  assert.equal(timeline.lyricAt([], duration, 40), null);
  assert.equal(timeline.lyricAt(lyrics, duration, 239).line.text, 'こんな夜がどうか、');
  assert.equal(timeline.lyricAt(lyrics, duration, 241).line.text, '君が君を許す理由になって。');
});

// Some Windows GPUs return NaN from GLSL pow() when the base dips a hair below zero, and bloom spreads one NaN pixel into a black frame.
// This has blacked out the stage twice, so every shader pow() base must be clamped at zero or be a variable assigned from clamp().
test('stage shaders only raise bases clamped at zero to a power', () => {
  for (const file of ['modules/lyric-stage/wordRain.ts', 'modules/lyric-stage/motifs.ts']) {
    const source = fs.readFileSync(path.join(repo, file), 'utf8');
    const shaders = [...source.matchAll(/`([^`]*)`/g)].map(match => match[1]).filter(code => /gl_FragColor|gl_Position/.test(code));
    for (const shader of shaders) {
      for (const [, base] of shader.matchAll(/(?<![.\w])pow\(\s*((?:[^(),]|\([^()]*(?:\([^()]*\)[^()]*)*\))+),/g)) {
        const trimmed = base.trim(), name = /^\w+$/.test(trimmed) ? trimmed : null;
        const safe = /^(max|clamp)\(/.test(trimmed) || (name !== null && new RegExp(`\\b${name}\\s*=\\s*clamp\\(`).test(shader));
        assert.ok(safe, `${file}: pow(${trimmed}, …) needs max(…, 0.) or clamp(…) around its base`);
      }
    }
  }
});

test('chapter times split the song evenly until every part has a rising MV time, then follow the MV', () => {
  const song = scenes.lyricScenes[0];
  assert.equal(timeline.hasMvTimeline(song), true, 'the published song has a full MV timeline');
  assert.deepEqual(timeline.chapterStarts(song), song.zones.map(z => z.mvSeconds));
  const base = { ...song, zones: song.zones.map(z => ({ ...z, mvSeconds: null })) }, n = base.zones.length, d = base.durationSeconds;
  assert.equal(timeline.hasMvTimeline(base), false);
  assert.deepEqual(timeline.chapterStarts(base), base.zones.map((_, i) => d * i / n));
  const timed = { ...base, zones: base.zones.map((z, i) => ({ ...z, mvSeconds: 10 + i * 40 })) };
  assert.equal(timeline.hasMvTimeline(timed), true);
  assert.deepEqual(timeline.chapterStarts(timed), timed.zones.map(z => z.mvSeconds));
  const partial = { ...timed, zones: timed.zones.map((z, i) => i === 2 ? { ...z, mvSeconds: null } : z) };
  assert.equal(timeline.hasMvTimeline(partial), false, 'one missing time keeps the even split');
  const unordered = { ...timed, zones: timed.zones.map((z, i) => i === 3 ? { ...z, mvSeconds: 5 } : z) };
  assert.equal(timeline.hasMvTimeline(unordered), false, 'times must rise');

  const starts = [10, 50, 90];
  assert.deepEqual(timeline.chapterAt(starts, 130, 0), { index: 0, progress: 0 }, 'before the first part is the first part');
  assert.deepEqual(timeline.chapterAt(starts, 130, 30), { index: 0, progress: .5 });
  assert.deepEqual(timeline.chapterAt(starts, 130, 50), { index: 1, progress: 0 });
  assert.deepEqual(timeline.chapterAt(starts, 130, 110), { index: 2, progress: .5 });
  assert.deepEqual(timeline.chapterAt(starts, 130, 999), { index: 2, progress: 1 });
  assert.deepEqual(timeline.chapterAt([], 130, 20), { index: 0, progress: 0 });

  assert.equal(timeline.beatAt({ bpm: null, beatOffsetSeconds: 0 }, 10), null, 'no beats until a tempo is entered');
  assert.deepEqual(timeline.beatAt({ bpm: 120, beatOffsetSeconds: 1 }, 3.25), { beat: 4, phase: .5 });
  assert.equal(timeline.beatAt({ bpm: 120, beatOffsetSeconds: 1 }, .5).beat, -1, 'before the first downbeat counts backwards');

  const { fanLogo } = load('modules/lyric-stage/motifs.ts'), png = fs.readFileSync(path.join(repo, 'public', fanLogo.src));
  assert.equal(png.toString('latin1', 1, 4), 'PNG', 'the fan logo is a PNG in public/');
  assert.equal(png[25], 6, 'the fan logo keeps its transparent background (RGBA)');
  assert.ok(Math.abs(png.readUInt32BE(16) / png.readUInt32BE(20) - fanLogo.aspect) < 1e-9, 'the logo plane keeps the image proportions');

  const sung = scenes.lyricScenes[0], keys = timeline.keyLines(sung);
  assert.deepEqual([...keys].map(i => sung.lyrics[i].seconds).sort((a, b) => a - b), [14, 76, 91, 100, 116, 145, 215, 219],
    'circles only on the first line of each part and the lines that sing the title');
  const formations = [];
  for (let chapter = 0; chapter < sung.zones.length; chapter++) for (const progress of [.25, .75]) formations.push(timeline.laserPatternAt(chapter, progress));
  for (let i = 1; i < formations.length; i++) assert.notEqual(formations[i].pattern, formations[i - 1].pattern, 'every half part changes the laser formation');
  assert.deepEqual([...new Set(formations.map(f => f.pattern))].sort(), [...timeline.laserPatterns].sort());
  assert.ok(formations.every(f => f.fade === 1), 'mid-way through a half the formation is fully shown');
  assert.equal(timeline.laserPatternAt(2, .5).fade, 0, 'a formation change fades through dark');

  // No lyric is ever cut off: desktop, tablet, the phone stage canvas and a tall phone, at the narrowest field of view the beat reaches.
  for (const aspect of [16 / 9, 4 / 3, 374 / 527, .46]) {
    const fovDeg = (aspect < .8 ? 68 : 50) - 3, visibleHeight = 2 * Math.tan(fovDeg * Math.PI / 360) * 20, visibleWidth = visibleHeight * aspect;
    for (const line of sung.lyrics) {
      const block = timeline.lyricBlock(line.text), fit = timeline.lyricFit(block, { fovDeg, aspect, distance: 20 });
      assert.ok(block.width * fit <= visibleWidth * timeline.lyricSafeArea.x + 1e-9, `${line.text} fits the width at ${aspect.toFixed(2)}`);
      assert.ok(block.height * fit <= visibleHeight * timeline.lyricSafeArea.y + 1e-9, `${line.text} fits the height at ${aspect.toFixed(2)}`);
      if (aspect > 1) assert.ok(block.size * fit / visibleHeight >= .05, `${line.text} stays readable on a wide screen`);
    }
  }
  assert.ok(timeline.lyricBlock('最低限、生きるための答えだけ持って、').width > 17 * 1.5 * .8 / 2, 'the outer width counts the last character in full');

  // Time stops for the two title lines only, and the camera swing returns to where it started.
  assert.deepEqual(timeline.bulletTimeAt(sung, 99.9), { amount: 0, turn: 0 });
  assert.ok(timeline.bulletTimeAt(sung, 100 + timeline.bulletSeconds / 2).amount === 1);
  assert.ok(timeline.bulletTimeAt(sung, 216).amount > 0, 'the second title line freezes too');
  assert.equal(timeline.bulletTimeAt(sung, 100 + timeline.bulletSeconds + .01).amount, 0);
  assert.ok(Math.abs(timeline.bulletTimeAt(sung, 100 + timeline.bulletSeconds - 1e-6).turn) < 1e-4, 'the camera is back on its path when time resumes');
  assert.equal(timeline.bulletTimeAt(sung, 30).amount, 0, 'ordinary lines never freeze');

  const night = scenes.lyricScenes[0], lit = at => timeline.litWindowsAt(night, at);
  assert.deepEqual(timeline.titleLineSeconds(night), [100, 215], 'the two lines that sing the song name');
  assert.equal(timeline.litWindowsAt({ ...night, windows: null }, 150), 0, 'a song without a city lights no windows');
  assert.ok(lit(10) > 0 && lit(10) < .2, 'only a few windows are lit at first');
  assert.ok(lit(99) > lit(40), 'more windows light up through the night');
  assert.ok(lit(100 + timeline.bulletSeconds) - lit(99.9) >= .24, 'the city lights up as the title is sung');
  assert.equal(lit(220), 1, 'every window is lit after the last title line');
  assert.equal(lit(night.durationSeconds), 0, 'all dark by sunrise');

  const lines = scenes.lyricScenes[0].lyrics.map((_, i) => timeline.entranceFor(i));
  for (let i = 1; i < lines.length; i++) assert.notEqual(lines[i], lines[i - 1], `line ${i + 1} enters differently from the line before`);
  assert.deepEqual([...new Set(lines)].sort(), [...timeline.entrances].sort(), 'every entrance style is used');
  assert.equal(timeline.entranceFor(-1), timeline.entrances.at(-1));
});

let dom, root, prior;
beforeEach(() => {
  prior = { window: global.window, document: global.document, IS_REACT_ACT_ENVIRONMENT: global.IS_REACT_ACT_ENVIRONMENT };
  dom = new JSDOM('<div id="root"></div>', { url: 'http://localhost:3000' });
  global.window = dom.window; global.document = dom.window.document; global.IS_REACT_ACT_ENVIRONMENT = true;
  root = createRoot(document.getElementById('root'));
});
afterEach(async () => {
  await act(async () => root.unmount()); dom.window.close(); Object.assign(global, prior);
});

test('without WebGL the stage explains the fallback, keeps attribution and still plays the official video', async () => {
  const { PlayerProvider, usePlayer } = load('modules/player/PlayerContext.tsx');
  const { LanguageProvider, useLanguage } = load('modules/i18n/LanguageContext.tsx');
  const LyricWorld = load('app/stage/[name]/LyricWorld.tsx').default;
  const scene = scenes.lyricScenes[0];
  let player, language;
  function Probe() { player = usePlayer(); language = useLanguage(); return null; }
  await act(async () => root.render(React.createElement(LanguageProvider, null,
    React.createElement(PlayerProvider, { initialSongs: [] }, React.createElement(Probe), React.createElement(LyricWorld, { scene, hasSongPage: false, fontFamily: 'serif' })))));
  await act(async () => new Promise(resolve => setImmediate(resolve)));
  assert.match(document.querySelector('.ls-status').textContent, /無法顯示 3D 舞台/);
  assert.equal(document.querySelector('.ls-play'), null, 'no stage transport without a stage');
  assert.equal(document.querySelector('h1').textContent, scene.songName);
  assert.equal(document.querySelector('h1').getAttribute('lang'), 'ja');
  assert.equal(document.querySelector('.ls-back').getAttribute('href'), '/songs', 'without a song page the back link goes to the archive');
  assert.ok([...document.querySelectorAll('.ls-footer a')].some(a => a.href === scene.officialVideoUrl));
  assert.match(document.querySelector('.ls-footer').textContent, /非官方粉絲作品/);

  await act(async () => document.querySelector('.ls-mv').click());
  assert.equal(player.currentSong.songName, scene.songName);
  assert.equal(player.currentVersion.streamUrl, scene.officialVideoUrl);
  assert.equal(player.currentVersion.timestampSeconds, 0);

  await act(async () => language.setLang('ja'));
  assert.match(document.querySelector('.ls-status').textContent, /3D ステージを表示できません/);
  assert.match(document.querySelector('.ls-footer').textContent, /非公式のファン作品/);
});

test('the stage plays the MV as its official work, so Next stays among the originals rather than archive covers', async () => {
  const { PlayerProvider, usePlayer } = load('modules/player/PlayerContext.tsx');
  const { LanguageProvider } = load('modules/i18n/LanguageContext.tsx');
  const LyricWorld = load('app/stage/[name]/LyricWorld.tsx').default;
  const scene = scenes.lyricScenes[0];
  const work = { sourceUrl: 'https://rkmusic.jp/release/onaji/', videoUrl: 'https://youtu.be/8nv2z9xC2CM' };
  const original = (songName, streamUrl, sourceUrl) => ({ songName, artist: 'CULUA', versions: [{ date: '', streamUrl, streamTitle: songName, timestamp: '0:00', timestampSeconds: 0, songLink: sourceUrl }] });
  const originals = [original('同じ夜にいよう MV', work.videoUrl, work.sourceUrl), original('Next original', 'https://youtu.be/next0000000', 'https://rkmusic.jp/release/next/')];
  const cover = { songName: 'Archive cover', artist: 'Other', versions: [{ date: '2026-01-01', streamUrl: 'https://youtu.be/cover000000', streamTitle: 'stream', timestamp: '1:00', timestampSeconds: 60, songLink: 'https://youtu.be/cover000000&t=60s' }] };
  let player;
  function Probe() { player = usePlayer(); return null; }
  await act(async () => root.render(React.createElement(LanguageProvider, null,
    React.createElement(PlayerProvider, { initialSongs: [cover], initialOriginals: originals }, React.createElement(Probe),
      React.createElement(LyricWorld, { scene, hasSongPage: false, officialWork: work, fontFamily: 'serif' })))));
  await act(async () => new Promise(resolve => setImmediate(resolve)));
  await act(async () => document.querySelector('.ls-mv').click());
  assert.equal(player.currentVersion.streamUrl, work.videoUrl);
  assert.equal(player.currentVersion.songLink, work.sourceUrl);
  await act(async () => player.playNext());
  assert.equal(player.currentSong.songName, 'Next original', 'Next moves to the next official work, not an archive cover');
});

test('shuffle from the stage MV does not pick the same MV again, nor a refreshed copy of the current song', async t => {
  const { PlayerProvider, usePlayer } = load('modules/player/PlayerContext.tsx');
  const { LanguageProvider } = load('modules/i18n/LanguageContext.tsx');
  const LyricWorld = load('app/stage/[name]/LyricWorld.tsx').default;
  const scene = scenes.lyricScenes[0];
  const work = { sourceUrl: 'https://rkmusic.jp/release/onaji/', videoUrl: 'https://youtu.be/8nv2z9xC2CM' };
  const original = (songName, streamUrl, sourceUrl) => ({ songName, artist: 'CULUA', versions: [{ date: '', streamUrl, streamTitle: songName, timestamp: '0:00', timestampSeconds: 0, songLink: sourceUrl }] });
  const originals = [original('同じ夜にいよう MV', work.videoUrl, work.sourceUrl), original('Other original', 'https://youtu.be/other000000', 'https://rkmusic.jp/release/other/')];
  const cover = name => ({ songName: name, artist: 'Other', versions: [{ date: '2026-01-01', streamUrl: `https://youtu.be/${name}`, streamTitle: 'stream', timestamp: '1:00', timestampSeconds: 60, songLink: `https://youtu.be/${name}&t=60s` }] });
  t.mock.method(Math, 'random', () => 0);
  let player;
  function Probe() { player = usePlayer(); return null; }
  await act(async () => root.render(React.createElement(LanguageProvider, null,
    React.createElement(PlayerProvider, { initialSongs: [cover('A'), cover('B')], initialOriginals: originals }, React.createElement(Probe),
      React.createElement(LyricWorld, { scene, hasSongPage: false, officialWork: work, fontFamily: 'serif' })))));
  await act(async () => new Promise(resolve => setImmediate(resolve)));
  await act(async () => document.querySelector('.ls-mv').click());
  await act(async () => { player.toggleMode(); player.toggleMode(); });
  assert.equal(player.playMode, 'shuffle');
  await act(async () => player.playNext());
  assert.equal(player.currentSong.songName, 'Other original', 'the stage MV is the current song even though it is a different object');

  // An archive refresh replaces song objects; the playing song must still count as current.
  await act(async () => player.playSong(player.library.get().songs[0]));
  const fetched = global.fetch;
  global.fetch = async () => new Response(JSON.stringify({ streams: [{ videoId: 'A', title: 'stream', date: '2026-01-01', talent: 'CULUA', count: 1 }], songs: [['A', 'Other', [[0, 60]]], ['B', 'Other', [[0, 60]]]] }));
  await act(async () => player.library.load());
  global.fetch = fetched;
  await act(async () => player.playNext());
  assert.equal(player.currentSong.songName, 'B');
});

test('the player clock reads the registered YouTube player and treats a destroyed one as nothing playing', async () => {
  const { PlayerProvider, usePlayer } = load('modules/player/PlayerContext.tsx');
  let player;
  function Probe() { player = usePlayer(); return null; }
  await act(async () => root.render(React.createElement(PlayerProvider, { initialSongs: [] }, React.createElement(Probe))));
  assert.equal(player.readPlayback(), null);
  const seeks = [];
  player.setPlaybackClock({ sample: () => ({ seconds: 12.5, playing: true, videoUrl: 'https://www.youtube.com/watch?v=8nv2z9xC2CM' }), seek: s => seeks.push(s) });
  assert.deepEqual(player.readPlayback(), { seconds: 12.5, playing: true, videoUrl: 'https://www.youtube.com/watch?v=8nv2z9xC2CM' });
  player.seekPlayback(40);
  assert.deepEqual(seeks, [40]);
  player.setPlaybackClock({ sample: () => { throw new Error('destroyed'); }, seek: () => { throw new Error('destroyed'); } });
  assert.equal(player.readPlayback(), null);
  assert.doesNotThrow(() => player.seekPlayback(3));
});
