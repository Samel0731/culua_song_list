// Hand-run companion to scripts/analysis/analyze.py. Usage:
//   archive-analysis.mjs queue <talent-id> [--validate]
//   archive-analysis.mjs calibrate --calibration <video_id>... --validation <video_id>...
//   archive-analysis.mjs submit <video_id>... | --all
// Results live in artifacts/stream-analysis/. Only submit writes, through archive_apply_analysis,
// which creates review candidates and never publishes.
import { readFile, readdir, writeFile, mkdir } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createClient } from '@supabase/supabase-js';
import { analysisCandidates, descriptionCandidates, calibrate, calibrationTotals, meetsThresholds, evidenceResult, CANDIDATE_RULES } from '../utils/archive/analysis.mjs';
import { parseDescriptionSetlist } from '../utils/archive/ingestion.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const base = path.join(root, 'artifacts/stream-analysis');
const resultsDir = path.join(base, 'results'), calibrationDir = path.join(base, 'calibration');
const env = name => { const value = process.env[name]; if (!value) { console.error(`Missing ${name}`); process.exit(1); } return value; };
const usage = () => { console.error('Usage: archive-analysis.mjs queue <talent-id> [--validate] | calibrate --calibration <id>... --validation <id>... | submit <id>... | --all'); process.exit(1); };
const db = () => createClient(env('NEXT_PUBLIC_SUPABASE_URL'), env('SUPABASE_SERVICE_ROLE_KEY'), {
  auth: { persistSession: false, autoRefreshToken: false },
  // Finite deadline per request; a timed-out submit is reported as unknown, never retried here.
  global: { fetch: (url, options = {}) => fetch(url, { ...options, signal: AbortSignal.timeout(60000) }) },
});
const check = async promise => { const response = await promise; if (response.error) throw Object.assign(new Error(response.error.message), { code: response.error.code }); return response.data; };
async function all(query, order) {
  const rows = [];
  for (let offset = 0; ; offset += 1000) { const page = await check(query().order(order).range(offset, offset + 999)); rows.push(...page); if (page.length < 1000) return rows; }
}
const readJson = async file => JSON.parse(await readFile(file, 'utf8'));
const readResult = id => readJson(path.join(resultsDir, `${id}.json`));
const resultIds = async () => (await readdir(resultsDir).catch(() => [])).filter(f => f.endsWith('.json')).map(f => f.slice(0, -5));
const seconds = value => value.split(':').reduce((total, part) => total * 60 + Number(part), 0);
const catalogOf = async client => [await all(() => client.from('archive_songs').select('id,name,artist'), 'id'), await all(() => client.from('archive_aliases').select('song_id,name,artist'), 'id')];

// Calibration approves one analyzer configuration; the analyzer commit and yt-dlp version may differ.
const sameSettings = (a, b) => ['whisper_model', 'tagger', 'smoothing', 'capture'].every(key => JSON.stringify(a?.[key]) === JSON.stringify(b?.[key]));

const [command, ...args] = process.argv.slice(2);
if (command === 'queue') {
  const [talent] = args;
  if (!talent) usage();
  const client = db();
  let ids;
  if (args.includes('--validate')) {
    // Validation streams: any listed value, with a duration and at least one comment candidate.
    const streams = await all(() => client.from('archive_streams').select('video_id').eq('talent_id', talent).not('duration', 'is', null), 'video_id');
    const commented = new Set((await all(() => client.from('archive_candidates').select('video_id').like('source_key', 'youtube:%'), 'id')).map(c => c.video_id));
    ids = streams.map(s => s.video_id).filter(id => commented.has(id));
  } else {
    const streams = await all(() => client.from('archive_streams').select('video_id,archive_comment_scan_finished').eq('talent_id', talent)
      .eq('listed', false).not('duration', 'is', null).eq('archive_comment_scan_finished', true), 'video_id');
    const analysed = new Set((await all(() => client.from('archive_evidence').select('video_id').eq('kind', 'media'), 'id')).map(e => e.video_id));
    // Any result file means analysed: an ok result goes to submit, an unavailable one is not retried.
    const written = new Set(await resultIds());
    ids = streams.map(s => s.video_id).filter(id => !analysed.has(id) && !written.has(id));
  }
  console.log(ids.join(' '));
} else if (command === 'calibrate') {
  const list = flag => { const at = args.indexOf(flag); if (at < 0) return []; const rest = args.slice(at + 1); const end = rest.findIndex(a => a.startsWith('--')); return end < 0 ? rest : rest.slice(0, end); };
  const calibrationIds = list('--calibration'), validationIds = list('--validation');
  if (!calibrationIds.length || !validationIds.length) usage();
  const site = env('ARCHIVE_SITE_URL');
  const thresholds = await readJson(path.join(calibrationDir, 'thresholds.json'));
  const csv = await readFile(path.join(calibrationDir, 'end-times.csv'), 'utf8').catch(() => 'video_id,position,end\n');
  const endRows = csv.trim().split(/\r?\n/).slice(1).filter(Boolean).map(line => { const [video_id, position, end] = line.split(','); return { video_id, position: Number(position), end: seconds(end) }; });
  const client = db();
  const [catalog, aliases] = await catalogOf(client);
  const truthFor = {
    // Calibration truth: the public setlist (published performances).
    async calibration(id) {
      const response = await fetch(new URL(`/api/archive/streams?video=${id}`, site), { signal: AbortSignal.timeout(15000) });
      if (!response.ok) throw new Error(`${id}: public setlist unavailable (${response.status})`);
      const { stream } = await response.json();
      if (!stream) throw new Error(`${id}: no public setlist`);
      return stream.songs.map(s => ({ position: s.position, name: s.name, artist: s.artist, song_id: null, timestamp_seconds: s.version.timestampSeconds }));
    },
    // Validation truth: comment candidates in review or published; rejected and conflict rows do not count.
    async validation(id) {
      const rows = await check(client.from('archive_candidates').select('position,name,artist,song_id,timestamp_seconds,status,source_key')
        .eq('video_id', id).like('source_key', 'youtube:%').in('status', ['review', 'published']).not('timestamp_seconds', 'is', null));
      return rows.map(({ position, name, artist, song_id, timestamp_seconds }) => ({ position, name, artist, song_id, timestamp_seconds }));
    },
  };
  const report = { settings: null, candidate_rules: CANDIDATE_RULES };
  for (const [set, ids] of [['calibration', calibrationIds], ['validation', validationIds]]) {
    const streams = {};
    for (const id of ids) {
      const result = await readResult(id);
      if (result.status !== 'ok') throw new Error(`${id}: result is ${result.status}`);
      report.settings ??= result.tool;
      if (!sameSettings(result.tool, report.settings)) throw new Error(`${id}: analysed with different settings from the other streams`);
      streams[id] = calibrate({ result, truth: await truthFor[set](id), endTimes: endRows.filter(r => r.video_id === id), catalog, aliases, endTolerance: thresholds.end_tolerance_seconds });
    }
    const totals = calibrationTotals(Object.values(streams));
    report[set] = { pass: meetsThresholds(totals, thresholds), totals, streams };
    console.log(`${set}: ${report[set].pass ? 'PASS' : 'FAIL'} ${JSON.stringify(totals)}`);
  }
  await mkdir(calibrationDir, { recursive: true });
  await writeFile(path.join(calibrationDir, 'report.json'), `${JSON.stringify(report, null, 2)}\n`);
} else if (command === 'submit') {
  const report = await readJson(path.join(calibrationDir, 'report.json')).catch(() => null);
  if (!report?.calibration?.pass || !report?.validation?.pass) { console.error('Refused: calibration/report.json must pass for both the calibration and validation sets.'); process.exit(1); }
  if (report.candidate_rules !== CANDIDATE_RULES) { console.error('Refused: the title rules changed since calibration/report.json was made; rerun calibrate.'); process.exit(1); }
  const ids = args.includes('--all') ? await resultIds() : args;
  if (!ids.length) usage();
  const client = db();
  const [catalog, aliases] = await catalogOf(client);
  let failed = false;
  for (const id of ids) {
    const result = await readResult(id).catch(() => null);
    if (result?.status !== 'ok') { if (!args.includes('--all')) console.log(`${id}: skipped (${result ? result.status : 'no result file'})`); continue; }
    if (!sameSettings(result.tool, report.settings)) { failed = true; console.log(`${id}: refused (analysed with settings other than the calibrated ones; rerun calibrate)`); continue; }
    try {
      const [stream] = await check(client.from('archive_streams').select('talent_id,duration').eq('video_id', id));
      if (!stream) { console.log(`${id}: refused (stream not in archive)`); continue; }
      if (stream.talent_id === 'culua') { console.log(`${id}: refused (CULUA streams are for calibration only)`); continue; }
      // A numbered description setlist gives titles and starts; the analyzer then gives ends and cross-checks.
      const described = parseDescriptionSetlist(result.description?.text || '');
      if (described.some(s => s.timestamp_seconds >= stream.duration)) { console.log(`${id}: refused (a description time is past the video length; check the description by hand)`); continue; }
      const candidates = described.length ? descriptionCandidates(result, described, catalog, aliases, stream.duration) : analysisCandidates(result, catalog, aliases, stream.duration);
      console.log(`${id}: titles from ${described.length ? `the description (read ${result.description.read_at})` : 'the analyzer'}`);
      const data = await check(client.rpc('archive_apply_analysis', { vid: id, analysis: { result: evidenceResult(result), candidates } }));
      console.log(`${id}: ${JSON.stringify(data)}`);
    } catch (error) {
      if (error.code === 'PT409') { console.log(`${id}: refused (${error.message})`); continue; }
      failed = true;
      // No automatic retry and no request ID: a rerun is safe (replaces before review, refused after).
      console.log(`${id}: ${error.message}. The outcome is unknown if this was a timeout; rerun submit for this stream.`);
    }
  }
  if (failed) process.exitCode = 1;
} else usage();
