import { talentById, minimumStreamSeconds } from './talentRules.mjs';
import { isoDuration } from './youtube.mjs';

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
export function scanFailure(error) {
  if (error instanceof StreamProblem) return { status: 'error', retry: error.retry, fails: false, warn: true };
  if (permanentReasons.has(error?.reason)) {
    const disabled = error.reason === 'commentsDisabled';
    return { status: disabled ? 'comments_disabled' : 'error', retry: false, fails: false, warn: !disabled };
  }
  return { status: 'error', retry: null, fails: true, warn: false };
}
