import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto';
import { gzipSync, gunzipSync } from 'node:zlib';
const MAGIC=Buffer.from('CULUA1');
const MAX_JSON=100*1024*1024;
function key(value) {if(!/^[a-f\d]{64}$/i.test(value||''))throw new Error('ARCHIVE_BACKUP_KEY must be 64 hex characters');return Buffer.from(value,'hex');}
export function encryptBackup(data,secret) {
  const iv=randomBytes(12),cipher=createCipheriv('aes-256-gcm',key(secret),iv);
  const json=Buffer.from(JSON.stringify(data));
  if(json.length>MAX_JSON)throw new Error('Backup exceeds 100 MB and could not be restored; raise MAX_JSON first');
  const compressed=gzipSync(json);
  const bytes=Buffer.concat([cipher.update(compressed),cipher.final()]);
  return Buffer.concat([MAGIC,iv,cipher.getAuthTag(),bytes]);
}
export function decryptBackup(bytes,secret) {
  if(bytes.length<34||!bytes.subarray(0,6).equals(MAGIC))throw new Error('Invalid backup format');
  const decipher=createDecipheriv('aes-256-gcm',key(secret),bytes.subarray(6,18));decipher.setAuthTag(bytes.subarray(18,34));
  const compressed=Buffer.concat([decipher.update(bytes.subarray(34)),decipher.final()]);
  const data=JSON.parse(gunzipSync(compressed,{maxOutputLength:MAX_JSON}).toString('utf8'));
  if(data.format!==1||!Array.isArray(data.songs)||!Array.isArray(data.assets))throw new Error('Invalid backup contents');
  return data;
}
const ok=({data,error})=>{if(error)throw new Error(error.message);return data;};
// Continues after the last key, not by offset, so rows added meanwhile cannot shift a page.
// Only an empty page is the end: the server may return fewer rows than asked for.
async function readTable(db,table,key='id',filter=query=>query) {
  const rows=[];
  for(;;) {
    let query=filter(db.from(`archive_${table}`).select('*')).order(key).limit(1000);
    if(rows.length)query=query.gt(key,rows.at(-1)[key]);
    const page=ok(await query);
    if(!page.length)return rows;
    rows.push(...page);
  }
}
// Rows that refer to others come first, so a row added meanwhile cannot lack the row it refers to.
const TABLES=['candidates','performances','aliases','unavailable','evidence','streams','songs','talents'];
const lastRevision=async db=>ok(await db.from('archive_revisions').select('id').order('id',{ascending:false}).limit(1))[0]?.id??0;
// The references and the one key that a restore would reject when writes overlapped the read.
function restorable(data) {
  const keys=(table,key='id')=>new Set(data[table].map(row=>row[key]));
  const songs=keys('songs'),streams=keys('streams','video_id'),evidence=keys('evidence');
  const known=(set,value)=>value==null||set.has(value);
  return keys('candidates','source_key').size===data.candidates.length
    &&['candidates','performances','aliases','unavailable','evidence'].every(table=>data[table].every(row=>
      known(songs,row.song_id)&&known(streams,row.video_id??row.resolved_video_id)&&known(evidence,row.source_id)));
}
/** The same contents as archive_export_backup in short reads: a single read outgrows the database time limit as the history grows. */
async function readArchive(db) {
  for(let attempt=0;attempt<5;attempt++) {
    const last=await lastRevision(db),data={format:1,created_at:new Date().toISOString()};
    for(const table of TABLES)data[table]=await readTable(db,table,table==='streams'?'video_id':'id');
    // Every edit, merge and publication adds a revision; one made during the read may have mixed old and new rows.
    // Scans and analyses add none, so the rows must also fit together.
    if(await lastRevision(db)!==last||!restorable(data))continue;
    // Backups do not retain raw API comments, author identifiers or their URLs.
    data.evidence=data.evidence.map(e=>e.kind==='youtube'?{...e,raw_text:null,author_id:null,comment_id:null,source_url:null,scan_generation:null,expires_at:null}:e);
    data.revisions=await readTable(db,'revisions','id',query=>query.lte('id',last));
    return data;
  }
  throw new Error('The archive kept changing during the backup; run it again');
}
export async function collectBackup(db) {
  const data=await readArchive(db);
  const assets=[];let total=0;
  for(const source of data.evidence) {
    if(!source.storage_path)continue;
    const file=await db.storage.from('archive-evidence').download(source.storage_path);
    if(file.error)throw new Error(`Backup image unavailable: ${source.id}`);
    const bytes=Buffer.from(await file.data.arrayBuffer());total+=bytes.length;
    if(total>50*1024*1024)throw new Error('Backup exceeds 50 MB; export assets separately before increasing the limit');
    assets.push({path:source.storage_path,contentType:file.data.type,base64:bytes.toString('base64')});
  }
  return {...data,assets};
}
export async function restoreAssets(db,data) {
  const paths=new Set(data.evidence.filter(e=>e.storage_path).map(e=>e.storage_path));
  const supplied=new Set(data.assets.map(a=>a.path));
  if([...paths].some(p=>!supplied.has(p)))throw new Error('Backup missing image assets');
  for(const asset of data.assets) {
    if(!paths.has(asset.path)||!/^[-\w]{36}\/[\w-]{11}\/[-\w]{36}\.(png|jpg)$/.test(asset.path))throw new Error('Invalid backup image path');
    const bytes=Buffer.from(asset.base64,'base64');if(bytes.length>10*1024*1024)throw new Error('Image exceeds 10 MB');
    const {imageMime}=await import('../../modules/archive/ingestion.mjs');const mime=imageMime(bytes);
    const saved=await db.storage.from('archive-evidence').upload(asset.path,bytes,{contentType:mime,upsert:false});
    if(saved.error && !['409','Duplicate'].includes(String(saved.error.statusCode)) && !/already exists/i.test(saved.error.message))throw new Error(saved.error.message);
  }
}
