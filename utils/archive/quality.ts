import type { Candidate, Dashboard } from './types';

export const issueCodes = ['name', 'artist', 'time', 'duration', 'range', 'position', 'review', 'conflict', 'scan', 'legacy', 'empty'] as const;
export type IssueCode = typeof issueCodes[number];
export type QualityIssue = { id: string; entity: 'candidate' | 'stream' | 'unavailable'; video: string; title: string; streamTitle?: string; codes: IssueCode[] };
// A review candidate whose slot already holds a performance of the same song: rejecting it loses nothing.
export type DuplicateCandidate = { id: string; version: number; video: string; streamTitle?: string; position: number; name: string; artist: string; existing: { name: string; artist: string } };
export type ReviewCandidate = Omit<Candidate, 'source_id' | 'human_edited'>;
// ready: publishable. check: publishable, but matching left reasons a person should read. blocked: publishing would fail
// or pick one of several songs for the same slot. A hidden song has a performance that is not public.
export type OverviewSong = { id: string; position: number; state: 'ready' | 'check' | 'blocked' | 'published' | 'hidden'; codes: IssueCode[]; rival: boolean; candidate?: ReviewCandidate };
// backfill: a hidden past stream whose setlist search has not ended, so having no songs yet is expected.
export type OverviewStream = { video: string; title: string; date: string; talent?: string; duration: number | null; songs: OverviewSong[]; count: number; codes: IssueCode[]; backfill: boolean };
// streams are those with songs left to publish. others carry only a count of their performances, not the songs.
export type Overview = { streams: OverviewStream[]; others: OverviewStream[] };
export type QualityReport = { overview: Overview; items: QualityIssue[]; records: number; problems: number; counts: Record<IssueCode, number>; duplicates: DuplicateCandidate[]; complete: boolean; checkedAt: string };
/** What the workspace reads: every count, and every song still to publish, without the per-record issue list. */
export type WorkspaceReport = Omit<QualityReport, 'items'>;
export type QualityData = Pick<Dashboard, 'streams' | 'performances' | 'unavailable' | 'songs'> & { candidates: ReviewCandidate[] };

const sameName = (a: string, b: string) => a.normalize('NFKC').replace(/\s+/g, '').toLowerCase() === b.normalize('NFKC').replace(/\s+/g, '').toLowerCase();

const blocking: IssueCode[] = ['name', 'artist', 'time', 'duration', 'range', 'position'];
export const unpublished = (song: OverviewSong) => song.candidate !== undefined;
export const publishable = (song: OverviewSong) => song.state === 'ready' || song.state === 'check';

function streamOverview(data: QualityData, codes: Map<string, IssueCode[]>, streamCodes: Map<string, IssueCode[]>, duplicates: DuplicateCandidate[]): Overview {
  const songs = new Map<string, OverviewSong[]>(data.streams.map(s => [s.video_id, []]));
  const closed = new Set(duplicates.map(d => d.id));
  const open = data.candidates.filter(c => codes.has(c.id) && !closed.has(c.id));
  const slots = new Map<string, number>();
  for (const c of open) slots.set(`${c.video_id}:${c.position}`, (slots.get(`${c.video_id}:${c.position}`) || 0) + 1);
  for (const p of data.performances) songs.get(p.video_id)?.push({ id: p.id, position: p.position, state: p.published ? 'published' : 'hidden', codes: [], rival: false });
  for (const c of open) {
    const own = codes.get(c.id)!.filter(code => blocking.includes(code));
    const rival = slots.get(`${c.video_id}:${c.position}`)! > 1;
    songs.get(c.video_id)?.push({ id: c.id, position: c.position, state: own.length || rival ? 'blocked' : c.reasons?.length ? 'check' : 'ready', codes: own, rival, candidate: c });
  }
  const all = data.streams.map(s => ({ video: s.video_id, title: s.title, date: s.stream_date, talent: s.talent_id, duration: s.duration, songs: songs.get(s.video_id)!.sort((a, b) => a.position - b.position), count: songs.get(s.video_id)!.length, codes: (streamCodes.get(s.video_id) || []).filter(code => code !== 'empty'), backfill: s.listed === false && !['no_setlist', 'comments_disabled', 'error'].includes(s.scan_status) })).sort((a, b) => b.date.localeCompare(a.date));
  return { streams: all.filter(s => s.songs.some(unpublished)), others: all.filter(s => !s.songs.some(unpublished)).map(s => ({ ...s, songs: [] })) };
}

// A refresh must not unmount an unsaved form because its record was closed or fixed elsewhere.
export function keepDrafts(previous: Overview | undefined, fresh: Overview, dirty: Set<string>): Overview {
  const streams = [...fresh.streams];
  for (const old of previous?.streams || []) {
    const drafts = old.songs.filter(s => dirty.has(s.id));
    if (!drafts.length && !dirty.has(old.video)) continue;
    const index = streams.findIndex(s => s.video === old.video);
    const current = index < 0 ? { ...old, songs: [] } : streams[index];
    const lost = drafts.filter(d => !current.songs.some(s => s.id === d.id)).map(d => ({ ...d, state: 'blocked' as const }));
    const merged = { ...current, songs: [...current.songs, ...lost].sort((a, b) => a.position - b.position) };
    if (index < 0) streams.push(merged); else streams[index] = merged;
  }
  return { streams, others: fresh.others.filter(s => !streams.some(kept => kept.video === s.video)) };
}

export function inspectQuality(data: QualityData): QualityReport {
  const items: QualityIssue[] = [];
  const streams = new Map(data.streams.map(s => [s.video_id, s]));
  const occupied = new Map(data.performances.map(p => [`${p.video_id}:${p.position}`, p]));
  const songs = new Map(data.songs.map(s => [s.id, s]));
  const duplicates: DuplicateCandidate[] = [];
  const candidateCodes = new Map<string, IssueCode[]>();
  const publicVideos = new Set(data.performances.filter(p => p.published).map(p => p.video_id));
  for (const c of data.candidates) {
    if (c.status !== 'review') continue;
    const codes: IssueCode[] = [];
    const duration = streams.get(c.video_id)?.duration;
    if (!c.name.trim()) codes.push('name');
    if (!c.artist.trim()) codes.push('artist');
    if (c.timestamp_seconds === null || !Number.isInteger(c.timestamp_seconds) || c.timestamp_seconds < 0) codes.push('time');
    if (!duration || duration <= 0) codes.push('duration');
    else if (c.timestamp_seconds !== null && c.timestamp_seconds >= duration) codes.push('range');
    const holder = occupied.get(`${c.video_id}:${c.position}`);
    if (holder) {
      codes.push('position');
      const existing = songs.get(holder.song_id);
      if (holder.published && existing && sameName(existing.name, c.name)) duplicates.push({ id: c.id, version: c.version, video: c.video_id, streamTitle: streams.get(c.video_id)?.title, position: c.position, name: c.name, artist: c.artist, existing: { name: existing.name, artist: existing.artist } });
    }
    if (c.reasons?.some(r => /conflict|disagree|矛盾|衝突/i.test(r))) codes.push('conflict');
    codes.push('review');
    candidateCodes.set(c.id, codes);
    items.push({ id: c.id, entity: 'candidate', video: c.video_id, title: c.name, streamTitle: streams.get(c.video_id)?.title, codes });
  }
  const streamCodes = new Map<string, IssueCode[]>();
  for (const s of data.streams) {
    const codes: IssueCode[] = [];
    if (!s.duration) codes.push('duration');
    if (s.last_error || ['failed', 'error', 'incomplete'].includes(s.scan_status)) codes.push('scan');
    // Backfilled streams are tracked by the admin backlog line, not as empty public streams.
    if (!publicVideos.has(s.video_id) && s.listed !== false) codes.push('empty');
    streamCodes.set(s.video_id, codes);
    if (codes.length) items.push({ id: s.video_id, entity: 'stream', video: s.video_id, title: s.title, codes });
  }
  for (const u of data.unavailable) if (!u.resolved_video_id) items.push({ id: u.id, entity: 'unavailable', video: '', title: String(u.raw_data['曲名'] || '—'), codes: ['legacy'] });
  const counts = Object.fromEntries(issueCodes.map(c => [c, items.filter(i => i.codes.includes(c)).length])) as Record<IssueCode, number>;
  return { overview: streamOverview(data, candidateCodes, streamCodes, duplicates), items, records: items.length, problems: items.reduce((sum, i) => sum + i.codes.length, 0), counts, duplicates, complete: true, checkedAt: new Date().toISOString() };
}

type PackedOverviewSong = [id: string, position: number, state: OverviewSong['state'], codes?: IssueCode[], rival?: 0 | 1, name?: string, artist?: string, start?: number | null, end?: number | null, version?: number, reasons?: number];
type PackedReport = Omit<WorkspaceReport, 'overview'> & { reasons: string[][]; others: OverviewStream[]; streams: (Omit<OverviewStream, 'songs'> & { songs: PackedOverviewSong[] })[] };

/** The workspace report as sent to the browser: thousands of review songs without repeated field names or reason texts. */
export function packQuality({ overview, records, problems, counts, duplicates, complete, checkedAt }: QualityReport): PackedReport {
  const reasons = new Map<string, number>();
  const reasonIndex = (list: string[] | null) => { const key = JSON.stringify(list || []); if (!reasons.has(key)) reasons.set(key, reasons.size); return reasons.get(key)!; };
  const streams = overview.streams.map(stream => ({ ...stream, songs: stream.songs.map(({ id, position, state, codes, rival, candidate: c }): PackedOverviewSong => c
    ? [id, position, state, codes, rival ? 1 : 0, c.name, c.artist, c.timestamp_seconds, c.end_seconds ?? null, c.version, reasonIndex(c.reasons)]
    : [id, position, state]) }));
  return { records, problems, counts, duplicates, complete, checkedAt, streams, others: overview.others, reasons: [...reasons.keys()].map(key => JSON.parse(key)) };
}

/** Throws on anything but a complete report, so a failed or older response is never shown as an empty workspace. */
export function unpackQuality({ streams, others, reasons, ...report }: PackedReport): WorkspaceReport {
  if (!report.complete || ![streams, others, reasons, report.duplicates].every(Array.isArray)) throw new Error('讀取失敗');
  return { ...report, overview: { others, streams: streams.map(stream => ({ ...stream, songs: stream.songs.map(([id, position, state, codes = [], rival, name, artist = '', start = null, end = null, version = 0, reason = 0]): OverviewSong => ({
    id, position, state, codes, rival: rival === 1,
    ...(name !== undefined && { candidate: { id, video_id: stream.video, position, name, artist, timestamp_seconds: start, end_seconds: end, status: 'review', reasons: reasons[reason], version } }),
  })) })) } };
}
