import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import { createRequire } from 'node:module';
import ts from 'typescript';

const nativeRequire = createRequire(import.meta.url);
function load(name) {
  const code = ts.transpileModule(fs.readFileSync(new URL(`../${name}.ts`, import.meta.url), 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020, esModuleInterop: true } }).outputText;
  const loaded = { exports: {} };
  vm.runInThisContext(`(function(require,module,exports){${code}\n})`)(id => id.startsWith('@/') ? load(id.slice(2)) : nativeRequire(id), loaded, loaded.exports);
  return loaded.exports;
}
const { songIndexKey, songIndexKeys } = load('modules/songs/songIndex');

test('titles are indexed by kana row, kanji, letters, digits or other', () => {
  const expected = { アイデンティティ: 'あ', 'ヴァンパイア': 'あ', ガーネット: 'か', プロポーズ: 'は', ベビ・デビ: 'は', ゃ: 'や', わたしのアール: 'わ', '(恋は)百年戦争': 'kanji', 夜に駆ける: 'kanji', 'ＹＥＳ': 'A–Z', '1000年生きてる': '0–9', '/ / // / /': 'other', '': 'other' };
  for (const [title, key] of Object.entries(expected)) {
    assert.equal(songIndexKey(title), key, title);
    assert.ok(songIndexKeys.includes(key));
  }
});
