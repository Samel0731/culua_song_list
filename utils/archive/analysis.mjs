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
    else if (!s.scan_complete && !capped) counts.stopped++;
  }
  return counts;
}
