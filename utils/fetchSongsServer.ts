import { splitArtists } from '@/modules/songs/songIdentity';
import { cache } from 'react';
import type { GroupedSong } from '@/modules/songs/dataProcessor';
import { parseSheet, groupSheetRows, SHEET_URL } from '@/utils/archive/sheet.mjs';
import { compressedCache } from '@/utils/archive/compressedCache';
import bundled from '@/utils/archive/legacy-snapshot.json';
import type { TalentCoverage } from '@/utils/talentScope';

// talents is absent only on the bundled fallback, whose coverage cannot be confirmed.
type Snapshot={songs:GroupedSong[];aliases:{from:string;to:string}[];talents?:TalentCoverage[]};
const culuaOnly: TalentCoverage[]=[{name:'CULUA',since:null}];
let lastSuccess: Snapshot | null=null;

async function readSnapshot(): Promise<Snapshot> {
    let snapshot: Snapshot;
    if(process.env.ARCHIVE_DATA_SOURCE==='supabase') {
      const url=process.env.NEXT_PUBLIC_SUPABASE_URL, key=process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
      if(!url || !key)throw new Error('Archive database configuration missing');
      const res=await fetch(`${url}/rest/v1/rpc/archive_public_snapshot`,{method:'POST',headers:{apikey:key,'Content-Type':'application/json'},body:'{}',cache:'no-store',signal:AbortSignal.timeout(15000)});
      if(!res.ok)throw new Error(`Archive snapshot unavailable (${res.status})`);
      snapshot=await res.json();
      // A database without the talents migration holds CULUA only.
      if(snapshot && !Array.isArray(snapshot.talents))snapshot.talents=culuaOnly;
    } else {
      const res=await fetch(SHEET_URL,{cache:'no-store',signal:AbortSignal.timeout(15000)});
      if(!res.ok)throw new Error(`Sheet unavailable (${res.status})`);
      const parsed=parseSheet(await res.text());
      if(parsed.errors.length)throw new Error('Sheet validation failed');
      if(!parsed.rows.length)throw new Error('Sheet contains no playable records');
      snapshot={songs:groupSheetRows(parsed.rows),aliases:[],talents:culuaOnly};
    }
    if(!snapshot || !Array.isArray(snapshot.songs) || !Array.isArray(snapshot.aliases))throw new Error('Published snapshot missing');
    lastSuccess=snapshot;
    return snapshot;
}

const readCached=compressedCache(readSnapshot,'song-archive-v5');
/** Decoded once per page render, however many of the helpers below it uses. */
const rawSnapshot = cache(async (): Promise<Snapshot> => {
  try { return await readCached(); } catch(error) {
    console.error('Song archive read failed; retaining successful snapshot:',error instanceof Error?error.message:error);
    if(lastSuccess)return lastSuccess;
    if(bundled.songs.length)return {songs:bundled.songs as GroupedSong[],aliases:bundled.aliases as Snapshot['aliases']};
    throw error;
  }
});
export const fetchArchiveSnapshot = cache(async () => {
  const snapshot = await rawSnapshot();
  return { ...snapshot, songs: splitArtists(snapshot.songs) };
});
export async function fetchSongsServer(): Promise<GroupedSong[]> {return (await fetchArchiveSnapshot()).songs;}
/** Collected talents, or null when only the bundled fallback could be read. */
export async function fetchArchiveCoverage(): Promise<TalentCoverage[] | null> {return (await fetchArchiveSnapshot()).talents ?? null;}
export async function resolveSongName(name: string) {
  const snapshot=await fetchArchiveSnapshot();
  if(snapshot.songs.some(s=>s.songName===name))return name;
  return snapshot.aliases.find(a=>a.from===name)?.to||name;
}
