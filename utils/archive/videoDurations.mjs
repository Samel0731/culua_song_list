import { isoDuration } from './youtube.mjs';

export function validateVideoIds(value) {
  if (!Array.isArray(value) || !value.length || value.length > 150 || value.some(id => typeof id !== 'string' || !/^[\w-]{11}$/.test(id))) throw new Error('Provide 1–150 YouTube video IDs.');
  return [...new Set(value)];
}

/** Read public metadata only. Any unsuccessful request stops this run without retries. */
export async function lookupVideoDurations(value, { key, fetcher = fetch, checkpoint = () => {} } = {}) {
  const ids = validateVideoIds(value);
  if (!key) throw new Error('YOUTUBE_API_KEY is not configured.');
  const report = { requested: ids, requests: 0, items: [], stopped: null };
  checkpoint(report);
  for (let offset = 0; offset < ids.length; offset += 50) {
    const batch = ids.slice(offset, offset + 50);
    const url = new URL('https://www.googleapis.com/youtube/v3/videos');
    url.search = new URLSearchParams({ part: 'contentDetails,liveStreamingDetails', id: batch.join(','), key }).toString();
    report.requests++;
    let response, data;
    try {
      response = await fetcher(url, { signal: AbortSignal.timeout(15000) });
      if (!response.ok) {
        report.stopped = { reason: 'http_error', status: response.status, retryAfter: response.headers.get('retry-after') };
        checkpoint(report);
        return report;
      }
      data = await response.json();
    } catch {
      report.stopped = { reason: 'request_failed' };
      checkpoint(report);
      return report;
    }
    if (!Array.isArray(data.items) || data.items.some(v => !batch.includes(v.id)) || new Set(data.items.map(v => v.id)).size !== data.items.length) {
      report.stopped = { reason: 'invalid_response' };
      checkpoint(report);
      return report;
    }
    const found = new Map(data.items.map(v => [v.id, v]));
    for (const video_id of batch) {
      const video = found.get(video_id);
      if (!video) { report.items.push({ video_id, status: 'unavailable', duration: null }); continue; }
      const seconds = isoDuration(video.contentDetails?.duration);
      const ongoing = video.liveStreamingDetails?.actualStartTime && !video.liveStreamingDetails.actualEndTime;
      const usable = !ongoing && Number.isSafeInteger(seconds) && seconds > 0;
      report.items.push({ video_id, status: usable ? 'found' : 'unknown_duration', duration: usable ? seconds : null });
    }
    checkpoint(report);
  }
  return report;
}
