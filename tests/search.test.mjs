import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import { createRequire } from 'node:module';
import ts from 'typescript';

const require = createRequire(import.meta.url);
const code = ts.transpileModule(fs.readFileSync(new URL('../shared/searchText.ts', import.meta.url), 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020, esModuleInterop: true } }).outputText;
const loaded = { exports: {} }; vm.runInThisContext(`(function(require,module,exports){${code}
})`)(require, loaded, loaded.exports);
const { foldText, matchesText, searchSongs } = loaded.exports;

const songs = [
  { songName: 'Shadow Shadow', artist: 'Azari' },
  { songName: '花に亡霊', artist: 'ヨルシカ' },
  { songName: 'Value', artist: 'Ado' },
  { songName: '夜に駆ける', artist: 'YOASOBI' },
  { songName: 'ヴァンパイア', artist: 'DECO*27' },
  { songName: 'Lemon', artist: '米津玄師' },
  { songName: 'ないない', artist: 'ReoNa' },
];
const names = result => result.items.map(s => s.songName);

test('folding ignores width, case, kana script, spaces and punctuation', () => {
  assert.equal(foldText('ＹＯＡＳＯＢＩ'), 'yoasobi');
  assert.equal(foldText('ヨルシカ'), foldText('よるしか'));
  assert.equal(foldText('ヴァンパイア'), foldText('ゔぁんぱいあ'));
  assert.equal(foldText('DECO*27'), 'deco27');
  assert.equal(foldText('2026-11-23'), '20261123');
});

test('fans find songs however they type the title or artist', () => {
  assert.deepEqual(names(searchSongs(songs, 'よるしか')), ['花に亡霊']);
  assert.deepEqual(names(searchSongs(songs, 'ＹＯＡＳＯＢＩ')), ['夜に駆ける']);
  assert.deepEqual(names(searchSongs(songs, '米津 lemon')), ['Lemon'], 'every word must match');
  assert.equal(searchSongs(songs, 'よるしか').approximate, false);
});

test('an exact artist match outranks a title that only contains the letters', () => {
  assert.deepEqual(names(searchSongs(songs, 'ado')), ['Value', 'Shadow Shadow']);
});

test('ties keep the caller order so the chosen sort still applies', () => {
  const sorted = [{ songName: 'B', artist: 'X' }, { songName: 'A', artist: 'X' }];
  assert.deepEqual(names(searchSongs(sorted, 'x')), ['B', 'A']);
});

test('fuzzy results appear only when nothing matches and are marked approximate', () => {
  const typo = searchSongs(songs, 'yoasbi');
  assert.equal(typo.approximate, true);
  assert.deepEqual(names(typo), ['夜に駆ける']);
  const exact = searchSongs(songs, 'Lemon');
  assert.equal(exact.approximate, false);
  assert.deepEqual(names(exact), ['Lemon'], 'unrelated fuzzy matches are not mixed into exact results');
});

test('an empty query returns everything; a symbol-only query does not match by accident', () => {
  assert.equal(searchSongs(songs, '  ').items.length, songs.length);
  assert.deepEqual(names(searchSongs(songs, '♪')), []);
  assert.equal(matchesText('11/23', '歌枠', '2026-11-23'), true);
  assert.equal(matchesText('', 'anything'), true);
});

test('a song is found by the artist credited on one of its performances', () => {
  const credited = [{ songName: '夏祭り', artist: 'JITTERIN’JINN', versions: [{ artist: 'JITTERIN’JINN' }, { artist: 'Whiteberry' }] }];
  assert.deepEqual(searchSongs(credited, 'whiteberry'), { items: credited, approximate: false });
  assert.deepEqual(searchSongs(credited, 'whitebery'), { items: credited, approximate: true });
});
