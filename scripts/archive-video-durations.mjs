import fs from 'node:fs';
import path from 'node:path';
import { lookupVideoDurations } from '../utils/archive/videoDurations.mjs';

const input = process.argv[2] || 'scripts/duration-video-ids.json';
const output = 'artifacts/video-durations/report.json';
fs.mkdirSync(path.dirname(output), { recursive: true });
try {
  const report = await lookupVideoDurations(JSON.parse(fs.readFileSync(input, 'utf8')), {
    key: process.env.YOUTUBE_API_KEY,
    checkpoint: value => fs.writeFileSync(output, JSON.stringify(value, null, 2)),
  });
  console.log(JSON.stringify({ requests: report.requests, found: report.items.filter(x => x.status === 'found').length, unavailable: report.items.filter(x => x.status === 'unavailable').length, pending: report.requested.length - report.items.length, stopped: report.stopped }));
  if (report.stopped) process.exitCode = 1;
} catch {
  console.error('Duration lookup could not start. Check the ID file and YOUTUBE_API_KEY configuration.');
  process.exitCode = 1;
}
