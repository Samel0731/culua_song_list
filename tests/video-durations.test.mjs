import { test } from 'node:test';
import assert from 'node:assert/strict';
import { lookupVideoDurations, validateVideoIds } from '../utils/archive/videoDurations.mjs';

const ids = Array.from({ length: 143 }, (_, i) => `video${String(i).padStart(6, '0')}`);
const response = items => new Response(JSON.stringify({ items }), { status: 200 });
test('143 IDs use three sequential API batches and produce only video durations', async () => {
  const batches = [], checkpoints = []; let active = 0;
  const report = await lookupVideoDurations(ids, { key: 'test-key', checkpoint: r => checkpoints.push(structuredClone(r)), fetcher: async url => {
    assert.equal(++active, 1); assert.equal(url.origin, 'https://www.googleapis.com');
    assert.equal(url.searchParams.get('part'), 'contentDetails,liveStreamingDetails');
    const batch = url.searchParams.get('id').split(','); batches.push(batch.length); active--;
    return response(batch.map(id => ({ id, contentDetails: { duration: 'PT1H16M10S' } })));
  } });
  assert.deepEqual(batches, [50, 50, 43]); assert.equal(report.items.length, 143);
  assert.equal(report.items[0].duration, 4570); assert.equal(checkpoints.length, 4);
  assert.ok(!JSON.stringify(report).includes('test-key'));
});
test('a 429 or 403 stops immediately and retains completed batches and pending IDs', async () => {
  for (const status of [429, 403]) {
    let calls = 0, saved;
    const report = await lookupVideoDurations(ids, { key: 'test-key', checkpoint: r => { saved = structuredClone(r); }, fetcher: async url => {
      if (++calls === 2) return new Response('', { status, headers: { 'Retry-After': '120' } });
      return response(url.searchParams.get('id').split(',').map(id => ({ id, contentDetails: { duration: 'PT1M' } })));
    } });
    assert.equal(calls, 2); assert.equal(report.items.length, 50); assert.equal(report.requested.length - report.items.length, 93);
    assert.deepEqual(saved.stopped, { reason: 'http_error', status, retryAfter: '120' });
  }
});
test('missing, malformed, zero, and ongoing video durations remain unfilled', async () => {
  const report = await lookupVideoDurations(ids.slice(0, 5), { key: 'test-key', fetcher: async () => response([
    { id: ids[0], contentDetails: { duration: 'PT0S' } },
    { id: ids[1], contentDetails: { duration: 'unknown' } },
    { id: ids[2], contentDetails: { duration: 'PT1H' }, liveStreamingDetails: { actualStartTime: '2026-12-12T00:00:00Z' } },
    { id: ids[3], contentDetails: { duration: 'PT1M' } },
  ]) });
  assert.deepEqual(report.items.map(v => v.duration), [null, null, null, 60, null]);
  assert.equal(report.items[4].status, 'unavailable');
});
test('invalid input makes no requests, and transport errors cannot expose the API key', async () => {
  let calls = 0; const fetcher = async () => { calls++; throw new Error('secret-in-error'); };
  for (const input of [[], ids.concat(ids.slice(0, 8)), ['not-an-id']]) await assert.rejects(lookupVideoDurations(input, { key: 'secret-in-error', fetcher }));
  assert.equal(calls, 0); assert.equal(validateVideoIds([ids[0], ids[0]]).length, 1);
  const report = await lookupVideoDurations([ids[0]], { key: 'secret-in-error', fetcher });
  assert.equal(calls, 1); assert.ok(!JSON.stringify(report).includes('secret-in-error'));
  assert.deepEqual(report.stopped, { reason: 'request_failed' });
});
test('unexpected video IDs and duplicate API items stop before accepting the batch', async () => {
  for (const items of [[{ id: ids[1] }], [{ id: ids[0] }, { id: ids[0] }]]) {
    const report = await lookupVideoDurations([ids[0]], { key: 'test', fetcher: async () => response(items) });
    assert.deepEqual(report.stopped, { reason: 'invalid_response' }); assert.deepEqual(report.items, []);
  }
});
