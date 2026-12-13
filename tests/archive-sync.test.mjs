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

/** Runs the real worker once against stand-in services and returns every write to its job and talent rows. */
async function runWorker(name, refresh, { data = tables, api = resource => Response.json(youtube[resource]), database = () => {} } = {}) {
  const jobWrites = [], talentWrites = [], saved = globalThis.fetch, { exitCode } = process;
  globalThis.fetch = async (input, init) => {
    const url = new URL(input), resource = url.pathname.split('/').at(-1);
    if (url.origin === site) return refresh();
    if (url.hostname === 'www.googleapis.com') return api(resource);
    assert.ok(init.signal instanceof AbortSignal, `${resource} has no time limit`);
    const answer = database(resource, init);
    if (answer) return answer;
    if (resource === 'archive_job_claim') return Response.json('job');
    if (resource === 'archive_apply_scan') return Response.json(0);
    if (resource === 'archive_jobs') jobWrites.push(JSON.parse(init.body));
    if (resource === 'archive_talents' && init.method === 'PATCH') talentWrites.push([url.searchParams.get('id'), JSON.parse(init.body)]);
    return Response.json(init.method === 'GET' ? data[resource] ?? [] : []);
  };
  try { await import(`../scripts/archive-sync.mjs?${name}`); } finally { globalThis.fetch = saved; process.exitCode = exitCode; }
  return { jobWrites, talentWrites };
}

for (const [name, refresh, warning] of [
  ['answers', async () => Response.json({}), null],
  ['returns an error', async () => new Response('', { status: 503 }), /^HTTP 503: /],
  ['is unreachable', async () => { throw new TypeError('fetch failed'); }, /^fetch failed: /],
]) test(`an import whose data was saved is a success when the website ${name}`, async () => {
  const job = (await runWorker(encodeURIComponent(name), refresh)).jobWrites.at(-1);
  assert.equal(job.status, 'success');
  assert.equal(job.details.scanned, 1);
  assert.deepEqual(job.details.errors, []);
  assert.equal(job.details.warnings.length, warning ? 1 : 0);
  if (warning) assert.match(job.details.warnings[0], warning);
});

for (const [status, writes] of [[400, [['eq.culua', { discovery_cursor: null }]]], [404, []]]) test(`a saved page marker answered with ${status} is ${writes.length ? 'cleared' : 'kept'}`, async () => {
  const { jobWrites, talentWrites } = await runWorker(`marker-${status}`, async () => Response.json({}), {
    data: { archive_talents: [{ id: 'culua', name: 'CULUA', channel_id: 'channel', activation_at: '2026-12-01T00:00:00Z', discovery_cursor: 'expired' }] },
    api: resource => resource === 'channels'
      ? Response.json({ items: [{ contentDetails: { relatedPlaylists: { uploads: 'uploads' } } }] })
      : Response.json({ error: { errors: [{ reason: 'refused' }] } }, { status }),
  });
  assert.deepEqual(talentWrites, writes);
  assert.equal(jobWrites.at(-1).status, 'error');
  assert.deepEqual(jobWrites.at(-1).details.errors, [`discovery culua: YouTube ${status}: refused`]);
});

test('a database read that hangs is given up at the first time limit, not retried', async () => {
  const { timeout } = AbortSignal;
  let reads = 0;
  AbortSignal.timeout = () => { const limit = new AbortController(); setTimeout(() => limit.abort(new DOMException('timed out', 'TimeoutError')), 50); return limit.signal; };
  try {
    await assert.rejects(runWorker('hang', async () => Response.json({}), { database: (resource, { signal }) => {
      if (resource !== 'archive_songs') return;
      reads++;
      return new Promise((_, reject) => signal.addEventListener('abort', () => reject(signal.reason)));
    } }), /timed out/);
  } finally { AbortSignal.timeout = timeout; }
  assert.equal(reads, 1);
});
