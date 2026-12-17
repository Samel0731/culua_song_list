import { normalizeName } from '../archive/ingestion.mjs';

/**
 * Comment-scan progress of backfilled (listed=false) streams, for the admin backlog line.
 * Each stream lands in at most one bucket; finished and capped scans count only in total.
 */
export function backfillBacklog(streams) {
  const counts = { waiting: 0, commentsDisabled: 0, stopped: 0, total: 0 };
  for (const s of streams) {
    if (s.listed !== false) continue;
    counts.total++;
    const capped = (s.scan_count ?? 0) >= 1000;
    if (s.retry_requested || (s.scan_cursor && !capped)) counts.waiting++;
    else if (s.scan_status === 'comments_disabled') counts.commentsDisabled++;
    // ready without a comment scan: the setlist came from the description.
    else if (!s.scan_complete && !capped && s.scan_status !== 'ready') counts.stopped++;
  }
  return counts;
}

// ---- Machine analysis (local analyzer results). Pure: no I/O, safe for client and server. ----

export const MACHINE_REASON = '機器分析，未經留言確認';
export const OCR_ONLY_REASON = '只有畫面文字，未確認';
export const UNKNOWN_REASON = '未能辨識歌名';
export const SHARED_TITLE_REASON = '同名歌曲有多位歌手';
export const UNKNOWN_NAME = '未辨識的歌曲';

/** The segment whose start is closest to startSeconds; ties go to the earlier segment. */
export function nearestSegment(startSeconds, segments) {
  if (startSeconds == null || !segments?.length) return null;
  let best = null;
  for (const segment of segments) {
    const difference = startSeconds - segment.start;
    if (!best || Math.abs(difference) < Math.abs(best.difference) || (Math.abs(difference) === Math.abs(best.difference) && segment.start < best.segment.start)) best = { segment, difference };
  }
  return best;
}

/** Mirrors archive_comment_scan_finished (minus the 14-day age, which cannot regress): a rescan reopens the scan. */
export const canAdoptEnd = (candidate, stream) => candidate.status === 'review' && stream?.retry_requested === false
  && (stream.scan_complete === true || (stream.scan_count ?? 0) >= 1000 || stream.scan_status === 'comments_disabled');

/** True when the machine start and the candidate start differ by more than 3 s. */
export const startFlag = (candidate, segment) => candidate.timestamp_seconds != null && segment?.start != null && Math.abs(candidate.timestamp_seconds - segment.start) > 3;

const fold = value => normalizeName(value).toLowerCase().replace(/\s+/g, '');

/** Name-only index: folded title → the distinct catalog songs it can mean (aliases resolve to their song). */
export function titleIndex(catalog, aliases) {
  const byId = new Map(catalog.map(s => [s.id, s]));
  const index = new Map();
  const add = (name, song) => {
    const key = fold(name);
    if (!key || !song) return;
    const songs = index.get(key) || [];
    if (!songs.some(s => s.id === song.id)) songs.push(song);
    index.set(key, songs);
  };
  for (const s of catalog) add(s.name, s);
  for (const a of aliases) add(a.name, byId.get(a.song_id));
  return index;
}

/** Index matches in a segment's intro lines, then its OCR lines; at most one per line (longest key, then earliest). */
export function titleGuesses(segment, index) {
  const guesses = [];
  for (const [source, lines] of [['intro', segment.intro_text || []], ['ocr', segment.ocr_text || []]]) {
    for (const line of lines) {
      const text = fold(line.text || '');
      let best = null;
      for (const [key, songs] of index) {
        const at = key.length >= 3 ? text.indexOf(key) : text === key ? 0 : -1;
        if (at >= 0 && (!best || key.length > best.key.length || (key.length === best.key.length && at < best.at))) best = { key, at, songs };
      }
      if (best) guesses.push({ source, songs: best.songs });
    }
  }
  return guesses;
}

/**
 * Ids of every catalog song named anywhere in a segment's text, not only each line's best match.
 * A title found only inside a longer matched title (シンデレラ in ロミオとシンデレラ) is not counted.
 */
function songsNamedIn(segment, index) {
  const ids = new Set();
  for (const line of [...(segment.intro_text || []), ...(segment.ocr_text || [])]) {
    const text = fold(line.text || '');
    const found = [];
    for (const [key, songs] of index) {
      if (key.length < 3) { if (text === key) found.push({ at: 0, end: key.length, songs }); continue; }
      for (let at = text.indexOf(key); at >= 0; at = text.indexOf(key, at + 1)) found.push({ at, end: at + key.length, songs });
    }
    for (const m of found) {
      if (!found.some(o => o !== m && o.end - o.at > m.end - m.at && o.at <= m.at && m.end <= o.end)) m.songs.forEach(song => ids.add(song.id));
    }
  }
  return ids;
}

/**
 * Bump when analysisCandidates or descriptionCandidates changes how titles are chosen: a calibration report only
 * approves the rules it was made under. Description titles come from the channel and are not scored by calibrate.
 */
export const CANDIDATE_RULES = 3;

/**
 * One review candidate per segment, in start order; the RPC assigns positions. A title found anywhere
 * in the previous segment's text is skipped (the screen and the talk still name the song just sung),
 * and so is an on-screen title already given to an earlier segment (overlays list songs already sung).
 */
export function analysisCandidates(result, catalog, aliases, duration) {
  const index = titleIndex(catalog, aliases);
  const assigned = new Set();
  let previous = new Set();
  return [...(result.segments || [])].sort((a, b) => a.start - b.start).map(segment => {
    const guesses = titleGuesses(segment, index);
    const first = guesses.find(g => !g.songs.some(song => previous.has(song.id)) && (g.source !== 'ocr' || !g.songs.some(song => assigned.has(song.id))));
    first?.songs.forEach(song => assigned.add(song.id));
    previous = songsNamedIn(segment, index);
    const reasons = [MACHINE_REASON];
    let name = UNKNOWN_NAME, artist = '', song_id = null;
    if (!first) reasons.push(UNKNOWN_REASON);
    else {
      name = first.songs[0].name;
      if (first.songs.length > 1) reasons.push(SHARED_TITLE_REASON);
      else artist = first.songs[0].artist;
      if (first.source === 'ocr') reasons.push(OCR_ONLY_REASON);
      else if (first.songs.length === 1) song_id = first.songs[0].id;
    }
    return { name, artist, song_id, timestamp_seconds: Math.round(segment.start), end_seconds: Math.min(Math.round(segment.end), duration), reasons };
  });
}

export const DESCRIPTION_REASON = '曲目與開始時間取自影片說明欄，結束時間為機器分析，未經確認';
export const UNAPPROVED_REASON = '曲名或歌手尚未核准';
export const NO_SEGMENT_REASON = '機器分析找不到這首歌，結束時間暫定為下一首開始';
export const START_DIFF_REASON = '說明欄與機器分析的開始時間相差超過 3 秒';
export const EXTRA_SEGMENT_REASON = '機器分析在這首歌之後找到說明欄沒有的音樂段落';
export const EARLY_SEGMENT_REASON = '機器分析在第一首之前找到說明欄沒有的音樂段落';
export const ORDER_REASON ='說明欄的編號或時間順序不連續';

/** For each start, in order, the index of the nearest unused segment start within 60 s, or -1. */
export function pairStarts(starts, segments) {
  const used = new Set();
  return starts.map(start => {
    let pick = -1;
    segments.forEach((segment, i) => {
      const d = Math.abs(start - segment.start);
      if (!used.has(i) && d <= 60 && (pick < 0 || d < Math.abs(start - segments[pick].start))) pick = i;
    });
    if (pick >= 0) used.add(pick);
    return pick;
  });
}

/**
 * Review candidates from a description setlist (parseDescriptionSetlist): titles and starts from the
 * description, ends from the paired segment, never past the next described song. The analyzer cross-checks:
 * a song with no segment, a start more than 3 s off, and a segment with no described song (flagged on the
 * song before it, so positions stay the description's numbers) each add a reason. Songs must start before duration.
 */
export function descriptionCandidates(result, songs, catalog, aliases, duration) {
  const key = (name, artist) => `${normalizeName(name)}\0${normalizeName(artist)}`;
  const lookup = new Map();
  for (const s of catalog) lookup.set(key(s.name, s.artist), s.id);
  for (const a of aliases) lookup.set(key(a.name, a.artist), a.song_id);
  const segments = [...(result.segments || [])].sort((a, b) => a.start - b.start);
  const pairs = pairStarts(songs.map(s => s.timestamp_seconds), segments);
  const candidates = songs.map((song, i) => {
    const segment = segments[pairs[i]];
    // The RPC orders candidates by start, so the cap is the next later start, not the next row.
    const limit = Math.min(duration, ...songs.map(s => s.timestamp_seconds).filter(t => t > song.timestamp_seconds));
    const reasons = [DESCRIPTION_REASON];
    if (song.number !== i + 1 || (i > 0 && song.timestamp_seconds <= songs[i - 1].timestamp_seconds)) reasons.push(ORDER_REASON);
    const song_id = lookup.get(key(song.name, song.artist)) ?? null;
    const canonical = catalog.find(s => s.id === song_id);
    if (!song_id) reasons.push(UNAPPROVED_REASON);
    if (!segment) reasons.push(NO_SEGMENT_REASON);
    else if (startFlag(song, segment)) reasons.push(START_DIFF_REASON);
    return { name: canonical?.name || song.name, artist: canonical?.artist ?? song.artist, song_id, timestamp_seconds: song.timestamp_seconds,
      end_seconds: segment && Math.round(segment.end) > song.timestamp_seconds ? Math.min(Math.round(segment.end), limit) : limit, reasons };
  });
  segments.forEach((segment, i) => {
    if (pairs.includes(i) || !candidates.length) return;
    // By time, not row order: the description's rows may be out of order.
    const before = candidates.filter(c => c.timestamp_seconds <= segment.start);
    const [target, reason] = before.length ? [before.reduce((a, b) => b.timestamp_seconds > a.timestamp_seconds ? b : a), EXTRA_SEGMENT_REASON]
      : [candidates.reduce((a, b) => b.timestamp_seconds < a.timestamp_seconds ? b : a), EARLY_SEGMENT_REASON];
    if (!target.reasons.includes(reason)) target.reasons.push(reason);
  });
  return candidates;
}

export const DESCRIPTION_ONLY_REASON = '曲目與開始時間取自影片說明欄，未經確認';
export const COMMENT_ONLY_REASON = '曲目與開始時間取自一則觀眾留言，未經確認';
export const TIME_REASON = '時間超出影片或長度未知';

/** Review candidates for archive_apply_scan from one written setlist alone, with no machine analysis and no end times. */
export function writtenSetlistCandidates(songs, catalog, aliases, duration, source) {
  return descriptionCandidates({ segments: [] }, songs, catalog, aliases, duration).map(({ name, artist, song_id, timestamp_seconds, reasons }, i) => ({
    position: i + 1, name, artist, song_id, timestamp_seconds, auto_publish: false, votes: [],
    reasons: [source, ...reasons.filter(r => r !== DESCRIPTION_REASON && r !== NO_SEGMENT_REASON), ...(timestamp_seconds >= duration ? [TIME_REASON] : [])],
  }));
}

/** The result as stored in media evidence: the per-second score curves stay on the owner's PC. */
export function evidenceResult(result) {
  const stored = { ...result };
  delete stored.scores;
  return stored;
}

const median = values => {
  if (!values.length) return null;
  const sorted = [...values].sort((a, b) => a - b), mid = sorted.length >> 1;
  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
};
const rate = (count, total) => total ? count / total : null;

/**
 * Compares one result with a known setlist. Each truth song pairs with the nearest unused segment
 * start within 60 s. Counts are returned with the rates so several streams can be totalled.
 */
export function calibrate({ result, truth, endTimes = [], catalog, aliases, endTolerance }) {
  const segments = [...(result.segments || [])].sort((a, b) => a.start - b.start);
  const candidates = analysisCandidates({ segments }, catalog, aliases, result.duration_seconds ?? Infinity);
  const pairs = pairStarts(truth.map(song => song.timestamp_seconds), segments), used = new Set(pairs.filter(p => p >= 0)), errors = [];
  let within3 = 0, hits = 0, wrong = 0, endsChecked = 0, endsWithin = 0, missed = 0;
  truth.forEach((song, t) => {
    const pick = pairs[t];
    if (pick < 0) { missed++; return; }
    const error = Math.abs(song.timestamp_seconds - segments[pick].start);
    errors.push(error);
    if (error <= 3) within3++;
    const guess = candidates[pick];
    const hit = song.song_id ? guess.song_id === song.song_id : fold(guess.name) === fold(song.name);
    if (hit) hits++;
    else if (guess.name !== UNKNOWN_NAME) wrong++;
    const end = endTimes.find(e => e.position === song.position);
    if (end) { endsChecked++; if (Math.abs(segments[pick].end - end.end) <= endTolerance) endsWithin++; }
  });
  // A titled guess on a segment with no real song is a wrong title too.
  candidates.forEach((guess, i) => { if (!used.has(i) && guess.name !== UNKNOWN_NAME) wrong++; });
  return {
    truth: truth.length, start_errors: errors, title_hits: hits, wrong_titles: wrong, ends_checked: endsChecked, ends_within: endsWithin,
    starts_within_3s: rate(within3, truth.length), median_start_error: median(errors), ends_within_tolerance: rate(endsWithin, endsChecked),
    title_hit_rate: rate(hits, truth.length), wrong_title_rate: rate(wrong, truth.length), missed, extra: segments.length - used.size,
  };
}

/** Totals over several calibrate() results, with the same metric names. */
export function calibrationTotals(streams) {
  const sum = key => streams.reduce((n, s) => n + s[key], 0);
  const errors = streams.flatMap(s => s.start_errors), truth = sum('truth');
  return {
    truth, starts_within_3s: rate(errors.filter(e => e <= 3).length, truth), median_start_error: median(errors),
    ends_within_tolerance: rate(sum('ends_within'), sum('ends_checked')), title_hit_rate: rate(sum('title_hits'), truth),
    wrong_title_rate: rate(sum('wrong_titles'), truth), missed: sum('missed'), extra: sum('extra'),
  };
}

/** min_* pass when the metric is >= the threshold, max_* when <=. Every threshold is required; a metric with no data fails. */
export function meetsThresholds(totals, thresholds) {
  if (!totals.truth) return false;
  const checks = {
    min_starts_within_3s: totals.starts_within_3s, max_median_start_error: totals.median_start_error,
    min_ends_within_tolerance: totals.ends_within_tolerance, min_title_hit_rate: totals.title_hit_rate, max_wrong_title_rate: totals.wrong_title_rate,
  };
  return Object.entries(checks).every(([key, value]) => typeof thresholds[key] === 'number' && (value != null && (key.startsWith('min_') ? value >= thresholds[key] : value <= thresholds[key])));
}
