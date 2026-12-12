import { parseDescriptionSetlist, parseSetlist } from './ingestion.mjs';
import { COMMENT_ONLY_REASON, DESCRIPTION_ONLY_REASON, writtenSetlistCandidates } from './analysis.mjs';
import { commentEvidence, scanFailure } from './worker.mjs';
import { isoDuration } from './youtube.mjs';

const commentLimit = 1000;

/** Rows to collect: streams not in the archive yet, and ones an earlier backfill run inserted but never finished. */
export function needsBackfill(existing) {
  return !existing || (existing.listed === false && !existing.last_checked_at);
}

/** videos.list sometimes leaves videos out without an error. Ask again for those, and report the ones that never arrive. */
export async function readVideos(yt, ids) {
  const videos = [];
  let missing = ids;
  for (let attempt = 0; attempt < 3 && missing.length; attempt++) {
    const page = await yt.get('videos', { part: 'snippet,contentDetails,liveStreamingDetails', id: missing.join(',') });
    videos.push(...page.items);
    const found = new Set(page.items.map(v => v.id));
    missing = missing.filter(id => !found.has(id));
  }
  return { videos, missing };
}

// Viewers decorate rows with emoji, "1曲目:", a second timestamp, numbers such as 001. an end time, and karaoke scores like "| [84.122]".
const prefix = /^(?:[\p{Extended_Pictographic}\uFE0F\u200D\s]+|\d+曲目\s*:\s*|\d{1,3}:\d{2}(?::\d{2})?\s+|\d{1,3}\.\s+)+/u;
const suffix = /\s*\|?\s*\[\d[\d:.]*(?:\s[^\]]*)?\]\s*$|\s+\d{1,3}:\d{2}(?::\d{2})?$/;

/**
 * The songs of the fullest single comment. Lists by different viewers are never merged: their rows do not line up.
 * Viewers also time-stamp talk, so in a list that names artists, lines without one are not songs.
 */
export function bestCommentSetlist(texts) {
  const lists = texts.map(text => {
    const rows = parseSetlist(text), named = rows.filter(row => row.artist);
    const seen = new Set();
    return (named.length ? named : rows)
      .map(row => ({ ...row, name: row.name.replace(prefix, '') || row.name, artist: row.artist.replace(suffix, '') }))
      .sort((a, b) => a.timestamp_seconds - b.timestamp_seconds)
      .filter(row => !seen.has(row.timestamp_seconds) && seen.add(row.timestamp_seconds));
  }).filter(list => list.length >= 2);
  const named = list => list.filter(row => row.artist).length;
  const best = lists.reduce((a, b) => named(b) > named(a) || (named(b) === named(a) && b.length > a.length) ? b : a, []);
  return best.map((row, i) => ({ ...row, number: i + 1 }));
}

/**
 * Setlist of one past stream from YouTube text only. The numbered setlist in the description comes first and
 * needs no comment request; otherwise the comments are read; with neither, the stream keeps no songs.
 * Failures that belong to one video are returned as its state. Quota, network and server failures throw.
 */
export async function collectSetlist(yt, video, { catalog, aliases, generation, now }) {
  const duration = isoDuration(video.contentDetails.duration);
  const state = { duration, scan_generation: generation, scan_cursor: null, retry_requested: false, last_error: null, last_checked_at: now.toISOString() };
  const songs = parseDescriptionSetlist(video.snippet.description || '');
  if (songs.length >= 2) {
    // scan_complete stays false: no comment was read.
    return { source: 'description', evidence: [], candidates: writtenSetlistCandidates(songs, catalog, aliases, duration, DESCRIPTION_ONLY_REASON),
      state: { ...state, scan_count: 0, scan_complete: false, scan_status: 'ready' } };
  }
  const found = new Map();
  let cursor = null, count = 0;
  try {
    do {
      const page = await yt.get('commentThreads', { part: 'snippet', videoId: video.id, maxResults: 100, textFormat: 'plainText', order: 'time', pageToken: cursor });
      // A comment posted while reading shifts the pages, so the same one can arrive twice.
      for (const row of commentEvidence(page.items, video.id, generation, now)) found.set(row.comment_id, row);
      count += page.items.length; cursor = page.nextPageToken || null;
    } while (cursor && count < commentLimit);
  } catch (error) {
    const failure = scanFailure(error);
    if (failure.fails) throw error;
    return { source: failure.status, evidence: [], candidates: [], state: { ...state, scan_count: 0, scan_complete: false, scan_status: failure.status, last_error: error.message } };
  }
  const evidence = [...found.values()], complete = !cursor;
  const candidates = writtenSetlistCandidates(bestCommentSetlist(evidence.map(e => e.raw_text)), catalog, aliases, duration, COMMENT_ONLY_REASON);
  return { source: candidates.length ? 'comments' : 'none', evidence, candidates,
    state: { ...state, scan_count: count, scan_complete: complete, scan_status: complete ? (candidates.length ? 'ready' : 'no_setlist') : 'incomplete' } };
}
