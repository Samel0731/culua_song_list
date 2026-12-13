import { test } from 'node:test';
import assert from 'node:assert/strict';

const video = 'GzB_HSosjw8', site = 'https://site.example';
Object.assign(process.env, { NEXT_PUBLIC_SUPABASE_URL: 'https://db.example', SUPABASE_SERVICE_ROLE_KEY: 'test', YOUTUBE_API_KEY: 'test', ARCHIVE_SITE_URL: site, ARCHIVE_REVALIDATE_SECRET: 'test' });

const tables = {
  archive_talents: [{ id: 'CULUA', name: 'CULUA', channel_id: 'channel', activation_at: null }],
  archive_streams: [{ video_id: video, talent_id: 'CULUA', channel_id: 'channel', scan_cursor: null, scan_count: 0, retry_requested: true }],
};
const youtube = {
  videos: { items: [{ snippet: { channelId: 'channel' }, liveStreamingDetails: { actualEndTime: '2026-12-01T00:00:00Z' }, contentDetails: { duration: 'PT1H' } }] },
  commentThreads: { items: [] },
};

/** Runs the real worker once against stand-in services and returns every write to its job row. */
async function runWorker(name, refresh) {
  const jobWrites = [], saved = globalThis.fetch;
  globalThis.fetch = async (input, init) => {
    const url = new URL(input), resource = url.pathname.split('/').at(-1);
    if (url.origin === site) return refresh();
    if (url.hostname === 'www.googleapis.com') return Response.json(youtube[resource]);
    if (resource === 'archive_job_claim') return Response.json('job');
    if (resource === 'archive_apply_scan') return Response.json(0);
    if (resource === 'archive_jobs') jobWrites.push(JSON.parse(init.body));
    return Response.json(init.method === 'GET' ? tables[resource] ?? [] : []);
  };
  try { await import(`../scripts/archive-sync.mjs?${name}`); } finally { globalThis.fetch = saved; }
  return jobWrites;
}

for (const [name, refresh, warning] of [
  ['answers', async () => Response.json({}), null],
  ['returns an error', async () => new Response('', { status: 503 }), /^HTTP 503: /],
  ['is unreachable', async () => { throw new TypeError('fetch failed'); }, /^fetch failed: /],
]) test(`an import whose data was saved is a success when the website ${name}`, async () => {
  const job = (await runWorker(encodeURIComponent(name), refresh)).at(-1);
  assert.equal(job.status, 'success');
  assert.equal(job.details.scanned, 1);
  assert.deepEqual(job.details.errors, []);
  assert.equal(job.details.warnings.length, warning ? 1 : 0);
  if (warning) assert.match(job.details.warnings[0], warning);
});
