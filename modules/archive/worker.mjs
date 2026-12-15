import { talentById, minimumStreamSeconds } from '../talents/talentRules.mjs';
import { isoDuration, YouTubeError } from '../../integrations/youtube/youtube.mjs';
import { parseSetlist } from './ingestion.mjs';

/** Evidence rows for the comments on one commentThreads page that carry a setlist. */
export function commentEvidence(items, videoId, generation, now) {
  return items.map(item => ({ id: item.snippet.topLevelComment.id, ...item.snippet.topLevelComment.snippet }))
    .filter(c => c.authorChannelId?.value && parseSetlist(c.textOriginal || c.textDisplay).length >= 2)
    .map(c => ({ video_id: videoId, kind: 'youtube', status: 'ready', comment_id: c.id, author_id: c.authorChannelId.value,
      source_url: `https://www.youtube.com/watch?v=${videoId}&lc=${c.id}`, raw_text: c.textOriginal || c.textDisplay,
      expires_at: new Date(now.getTime() + 30 * 86400000).toISOString(), scan_generation: generation }));
}

/** A stream the worker cannot scan; `retry` says whether a later run may succeed on its own. */
export class StreamProblem extends Error {
  constructor(message, retry) { super(message); this.retry = retry; }
}

/** Streams added by hand may belong to another channel or not be a finished live archive. */
export function checkStreamVideo(video, channelId) {
  if (!video) throw new StreamProblem('影片不存在或已非公開', false);
  if (video.snippet?.channelId !== channelId) throw new StreamProblem('影片不屬於這位歌手的官方頻道，請人工整理', false);
  if (!video.liveStreamingDetails) throw new StreamProblem('不是直播存檔，請人工整理', false);
  if (!video.liveStreamingDetails.actualEndTime) throw new StreamProblem('直播尚未結束', true);
}

/** A finished singing stream on the talent's own channel, by that talent's title rule. */
export function isSingingStream(video, talentId) {
  const talent = talentById(talentId);
  return !!talent && video?.snippet?.channelId === talent.channelId && talent.singing(video.snippet.title || '')
    && !!video.liveStreamingDetails?.actualEndTime && isoDuration(video.contentDetails?.duration) >= minimumStreamSeconds;
}

const permanentReasons = new Set(['commentsDisabled', 'videoNotFound', 'forbidden']);

/**
 * How a failed scan is recorded. Only unexpected failures fail the daily run; a problem that
 * belongs to one stream stops its retry (a maintainer can request a new one) instead of failing
 * every run and blocking the successful days the auto-publish trial counts.
 */
export function scanFailure(error, cursor) {
  if (error instanceof StreamProblem) return { status: 'error', retry: error.retry, fails: false, warn: true };
  if (cursor && error instanceof YouTubeError && error.status === 400) return { status: 'error', retry: true, fails: false, warn: true };
  if (permanentReasons.has(error?.reason)) {
    const disabled = error.reason === 'commentsDisabled';
    return { status: disabled ? 'comments_disabled' : 'error', retry: false, fails: false, warn: !disabled };
  }
  return { status: 'error', retry: null, fails: true, warn: false };
}

/** YouTube refused the whole project (quota or rate limit), not one video: every further request would fail the same way. */
export const refusesProject = error => error instanceof YouTubeError && [403, 429].includes(error.status) && !permanentReasons.has(error.reason);

/** Taiwan-time `YYYY-MM-DD` of an instant; the daily worker and the backfill both date streams by it. */
export const streamDate = value => new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Taipei', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(value));

/** Columns reset when a scan starts. retry_requested stays set until the first page is stored, so a budget stop restarts it. */
export const freshScanState = (duration, generation) => ({ duration, scan_generation: generation, scan_count: 0, scan_complete: false, scan_status: 'incomplete', last_error: null });

/** Columns written after each comment page; the first page of a fresh scan clears the retry request. */
export function pageScanState(cursor, count, clearRetry, now) {
  const state = { scan_cursor: cursor, scan_count: count, scan_complete: !cursor, scan_status: !cursor ? 'ready' : 'incomplete', last_checked_at: now.toISOString() };
  return clearRetry ? { ...state, retry_requested: false } : state;
}

/** Columns written for a failed scan other than a budget stop. A stopped retry also drops a partial cursor so the stream is not reselected every run. */
export function failureState(failure, message, now) {
  const state = { scan_status: failure.status, last_error: message, last_checked_at: now.toISOString(), scan_complete: false, retry_requested: failure.retry === true };
  return failure.retry === null ? state : { ...state, scan_cursor: null };
}

/**
 * Backfill window over one uploads-playlist page (newest first): keeps items published in
 * [from, until) and says whether the walk is done because the page reaches before `from`.
 */
export function backfillPage(items, from, until) {
  const published = items.map(i => Date.parse(i.contentDetails.videoPublishedAt));
  return {
    keep: items.filter((_, n) => published[n] >= from && published[n] < until),
    done: published.some(at => at < from),
  };
}
