import type { Job } from './types';

export type ImportHealth = { lastSuccess: string | null; stale: boolean; latest: Job | null; warnings: string[] };

/** Daily import status from the job rows the database keeps (the last 30 days). */
export function importHealth(jobs: Job[], now: number): ImportHealth {
  const sorted = [...jobs].sort((a, b) => b.started_at.localeCompare(a.started_at));
  const lastSuccess = sorted.find(j => j.status === 'success')?.finished_at ?? null;
  const latest = sorted[0] ?? null;
  const notes = latest?.details?.warnings;
  const warnings = Array.isArray(notes) ? notes.filter((w): w is string => typeof w === 'string') : [];
  return { lastSuccess, stale: !lastSuccess || now - Date.parse(lastSuccess) > 48 * 3600000, latest, warnings };
}
