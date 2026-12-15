import { test } from 'node:test';
import assert from 'node:assert/strict';
import { pageEnabled, site } from '../config/site.mjs';
import { archiveSource } from '../data/source.mjs';
import { ESLint } from 'eslint';

test('Sheet remains the public source during first import with Supabase configured', () => {
  const env = { NEXT_PUBLIC_SUPABASE_URL: 'https://example.supabase.co', NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: 'demo', SUPABASE_SERVICE_ROLE_KEY: 'test' };
  const sheet = archiveSource(env);
  assert.equal(sheet.kind, 'sheet');
  const db = archiveSource({ ...env, ARCHIVE_DATA_SOURCE: 'supabase' });
  assert.equal(db.legacy, false);
  assert.equal(archiveSource({ ARCHIVE_DATA_SOURCE: 'supabase', NEXT_PUBLIC_SUPABASE_URL: env.NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: 'demo' }).kind, 'supabase');
  assert.notEqual(db.key, sheet.key);
});

test('bad settings fail before the snapshot fallback can run', () => {
  assert.throws(() => archiveSource({ ARCHIVE_DATA_SOURCE: 'supbase' }), /ARCHIVE_DATA_SOURCE/);
  assert.throws(() => archiveSource({ ARCHIVE_DATA_SOURCE: 'supabase' }), /Supabase mode/);
  for (const sheetUrl of ['', 'https://example.org/pub?output=csv', 'https://docs.google.com/spreadsheets/d/e/id/edit']) {
    assert.throws(() => archiveSource({}, { ...site, sheetUrl }), /sheetUrl/);
  }
});

test('other sites, artists and Sheets cannot inherit the original cache or backup', () => {
  const original = archiveSource({});
  for (const override of [
    { url: 'https://another.example' },
    { talents: [{ ...site.talents[0], name: 'Example' }] },
    { sheetUrl: 'https://docs.google.com/spreadsheets/d/e/demo/pub?output=csv' },
  ]) {
    const other = archiveSource({}, { ...site, ...override });
    assert.equal(other.legacy, false);
    assert.notEqual(other.key, original.key);
  }
});

test('feature and configuration folders receive all project lint rules', async () => {
  const eslint = new ESLint();
  for (const file of ['modules/player/PlayerContext.tsx', 'config/site.mjs', 'data/source.mjs', 'integrations/youtube/youtube.mjs', 'shared/seo.ts']) {
    const { rules } = await eslint.calculateConfigForFile(file);
    const custom = Object.keys(rules).filter(name => name.startsWith('culua/'));
    assert.ok(custom.length >= 7);
    for (const name of custom) assert.equal(rules[name][0], 2);
  }
});

test('optional pages can be disabled without disabling songs or statistics', () => {
  const off = { rkMusic: false, fanart: false, lyricStage: false };
  for (const path of ['/news', '/timeline', '/discography', '/fanart', '/social', '/stage/song']) {
    assert.equal(pageEnabled(path, off), false);
  }
  for (const path of ['/', '/songs', '/stats', '/about']) assert.equal(pageEnabled(path, off), true);
  assert.equal(pageEnabled('/fanart', { ...off, fanart: true }), true);
});
