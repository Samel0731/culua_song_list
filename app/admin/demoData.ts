import type { Dashboard, Candidate } from '@/modules/archive/types';

export function demoDashboard(): Dashboard {
  return {
    role: 'editor', streams: [{ video_id: 'DEMOstream1', title: 'Sample 歌枠 · 示範直播', stream_date: '2026-10-10', duration: 3600, scan_status: 'ready', scan_complete: true, last_checked_at: null, last_error: null, version: 1, talent_id: 'culua', retry_requested: false }, { video_id: 'DEMOstream2', title: 'Sample 歌枠 · 重複候選示範', stream_date: '2026-10-03', duration: 3600, scan_status: 'ready', scan_complete: true, last_checked_at: null, last_error: null, version: 1, talent_id: 'culua' }, { video_id: 'DEMOstream3', title: 'Sample 歌枠 · 缺影片長度示範', stream_date: '2026-09-26', duration: null, scan_status: 'ready', scan_complete: true, last_checked_at: null, last_error: null, version: 1, talent_id: 'neun' }, { video_id: 'DEMObackfill1', title: 'Sample 歌枠 · 補抓示範', stream_date: '2025-06-01', duration: 3600, scan_status: 'pending', scan_complete: false, last_checked_at: null, last_error: null, version: 1, talent_id: 'meda', listed: false, retry_requested: true }, { video_id: 'DEMObackfill2', title: 'Sample 歌枠 · 留言關閉示範', stream_date: '2025-05-01', duration: 3600, scan_status: 'comments_disabled', scan_complete: false, last_checked_at: null, last_error: null, version: 1, talent_id: 'meda', listed: false, retry_requested: false }],
    songs: [{ id: 'demo-song', name: '深海少女', artist: 'ゆうゆ', version: 1 }], aliases: [],
    candidates: [{ id: 'demo-candidate', video_id: 'DEMOstream1', source_id: null, position: 1, name: '深海少女', artist: 'ゆうゆ', timestamp_seconds: 753, status: 'review', reasons: [], version: 1, human_edited: false }, { id: 'demo-duplicate', video_id: 'DEMOstream2', source_id: null, position: 1, name: '深海少女', artist: 'ゆうゆ', timestamp_seconds: 420, status: 'review', reasons: ['曲目存在衝突'], version: 1, human_edited: false }, { id: 'demo-ready', video_id: 'DEMOstream2', source_id: null, position: 2, name: 'メルト', artist: 'ryo', timestamp_seconds: 900, status: 'review', reasons: [], version: 1, human_edited: false }, { id: 'demo-check', video_id: 'DEMOstream2', source_id: null, position: 3, name: 'サンプル曲', artist: 'Sample artist', timestamp_seconds: 1320, status: 'review', reasons: ['時間差超過三秒'], version: 1, human_edited: false }, { id: 'demo-blocked', video_id: 'DEMOstream2', source_id: null, position: 4, name: 'ワールドイズマイン', artist: 'ryo', timestamp_seconds: null, status: 'review', reasons: [], version: 1, human_edited: false }, { id: 'demo-known', video_id: 'DEMOstream2', source_id: null, position: 5, name: '深海少女', artist: 'ゆうゆ', timestamp_seconds: 1900, status: 'review', reasons: ['曲目與開始時間取自一則觀眾留言，未經確認'], version: 1, human_edited: false }, { id: 'demo-new', video_id: 'DEMOstream2', source_id: null, position: 6, name: '新しい歌', artist: 'Sample artist', timestamp_seconds: 2200, status: 'review', reasons: ['曲目與開始時間取自一則觀眾留言，未經確認', '曲名或歌手尚未核准'], version: 1, human_edited: false }, { id: 'demo-length', video_id: 'DEMOstream3', source_id: null, position: 1, name: '千本桜', artist: '黒うさP', timestamp_seconds: 300, status: 'review', reasons: [], version: 1, human_edited: false }],
    evidence: [{ id: 'demo-media', video_id: 'DEMOstream1', kind: 'media', source_url: 'https://www.youtube.com/watch?v=DEMOstream1', storage_path: null, raw_text: null, status: 'ready', submitted_by: null,
      segments: { schema: 1, video_id: 'DEMOstream1', duration_seconds: 3600, status: 'ok', tool: { analyzer: 'demo' }, timing_seconds: {}, segments: [
        { start: 748.6, end: 1012.4, music_score: 0.92, intro_text: [], ocr_text: [] }, { start: 1500, end: 1745.2, music_score: 0.88, intro_text: [], ocr_text: [] }] } }], performances: [{ id: 'demo-performance', video_id: 'DEMOstream2', position: 1, song_id: 'demo-song', timestamp_seconds: 418, song_link: '', published: true, version: 1 }], members: [{ id: 'demo-member', user_id: null, email: 'collaborator@example.com', role: 'editor', active: true }], talents: [{ id: 'culua', name: 'CULUA', channel_id: 'UCn1Zf28m6WbhMDjMjdIjOIA', activation_at: '2026-10-10T00:00:00Z', coverage_since: null, version: 1 }, { id: 'neun', name: 'NEUN', channel_id: 'UCFWD2vvDJqjimIzhjEvogNQ', activation_at: null, coverage_since: null, version: 1 }, { id: 'meda', name: 'MEDA', channel_id: 'UC0HX1e5jJnhN5Xn0epV2wzA', activation_at: null, coverage_since: null, version: 1 }],
    revisions: [], jobs: [], unavailable: [], settings: { auto_publish: false, dry_run_started_at: '2026-10-10' },
  };
}
// This adapter is deliberately in-memory. No fetch, OAuth or storage calls.
export function demoCommand(data: Dashboard, command: string, input: Record<string, unknown>) {
  if (command === 'stream_save') {
    const old = data.streams.find(s => s.video_id === input.video_id);
    const stream = { video_id: String(input.video_id), title: String(input.title), stream_date: String(input.stream_date), duration: input.duration as number | null, version: (old?.version || 0) + 1, scan_status: 'ready', scan_complete: true, last_checked_at: null, last_error: null, talent_id: String(input.talent_id || old?.talent_id || 'culua') };
    data.streams = [...data.streams.filter(s => s.video_id !== input.video_id), stream];
    return stream;
  } else if (command === 'talent_activate') {
    const talent = data.talents?.find(t => t.id === input.id);
    if (!talent || talent.activation_at || talent.version !== input.version) throw Object.assign(new Error('Version conflict'), { status: 409 });
    const now = new Date();
    Object.assign(talent, { activation_at: now.toISOString(), coverage_since: new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Taipei' }).format(now), version: talent.version + 1 });
    return { ...talent };
  } else if (command === 'candidate_save') {
    const old = data.candidates.find(c => c.id === input.id);
    const candidate = { ...old, ...input, id: String(input.id), status: 'review', source_id: old?.source_id || null, reasons: [], human_edited: true, version: (old?.version || 0) + 1 } as Candidate;
    data.candidates = [...data.candidates.filter(c => c.id !== candidate.id), candidate];
    return candidate;
  } else if (command === 'source_ocr') {
    for (const song of input.songs as { name: string; artist: string; position: number }[]) data.candidates.push({ ...song, id: crypto.randomUUID(), video_id: String(input.video_id), source_id: null, timestamp_seconds: null, status: 'review', reasons: [], version: 1, human_edited: true });
  } else if (command === 'candidate_publish_batch') {
    const items = input.items as { id: string; version: number }[];
    for (const item of items) demoCommand(data, 'candidate_publish', item);
    return { published: items.map(item => item.id), skipped: [] };
  } else if (command === 'candidate_publish' || command === 'candidate_reject') {
    const c = data.candidates.find(c => c.id === input.id)!;
    c.status = command === 'candidate_publish' ? 'published' : 'rejected'; c.version++;
    if (command === 'candidate_publish') {
      let song = data.songs.find(s => s.name === c.name && s.artist === c.artist);
      if (!song) { song = { id: crypto.randomUUID(), name: c.name, artist: c.artist, version: 1 }; data.songs.push(song); }
      data.performances.push({ id: crypto.randomUUID(), video_id: c.video_id, position: c.position, song_id: song.id, timestamp_seconds: c.timestamp_seconds!, song_link: '', published: true, version: 1 });
    }
    return c;
  } else if (command === 'song_save') {
    const old = data.songs.find(s => s.id === input.id);
    const target = data.songs.find(s => s.id === input.merge);
    if (target) {
      for (const row of [...data.performances, ...data.aliases]) if (row.song_id === input.id) row.song_id = target.id;
      data.songs = data.songs.filter(s => s.id !== input.id);
      return target;
    }
    const song = { id: String(input.id || crypto.randomUUID()), name: String(input.name), artist: String(input.artist), version: (old?.version || 0) + 1 };
    data.songs = [...data.songs.filter(s => s.id !== input.id), song];
    return song;
  } else if (command === 'alias_add') data.aliases.push({ id: crypto.randomUUID(), song_id: String(input.song_id), name: String(input.name), artist: String(input.artist), route_alias: false });
  else if (command === 'alias_revoke') data.aliases = data.aliases.filter(a => a.id !== input.id);
  else if (command === 'member_invite') data.members.push({ id: crypto.randomUUID(), user_id: null, email: String(input.email), role: 'editor', active: true });
  else if (command === 'member_revoke') { const member = data.members.find(m => m.id === input.id); if (member) member.active = false; }
  else if (command === 'performance_save') { const p = data.performances.find(p => p.id === input.id); if (p) Object.assign(p, input, { version: p.version + 1 }); }
  else if (command === 'enable_auto_publish') throw new Error('需完成至少七天試運轉才能啟用自動發布。');
  return { ok: true };
}
