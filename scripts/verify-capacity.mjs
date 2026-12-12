// Read-only: size, time and freshness of the pages that carry the song list. Usage: verify-capacity.mjs [origin]
// Fails above 3 MB decoded, half of Netlify's 6 MB buffered response limit. Run it after each publishing batch.
const base=process.argv[2]||'https://culuasonglist.netlify.app',limit=3*1024*1024;
const problems=[],distinct={};
for(const path of ['/','/songs','/songs?view=streams','/api/archive/streams']) {
  const started=Date.now();
  try {
    const response=await fetch(base+path,{signal:AbortSignal.timeout(30000)});
    const text=await response.text(),bytes=Buffer.byteLength(text);
    const row={path,status:response.status,megabytes:Number((bytes/1048576).toFixed(2)),ms:Date.now()-started};
    if(response.status!==200)problems.push(`${path}: HTTP ${response.status}`);
    else if(path.startsWith('/api/')) {
      const data=JSON.parse(text);
      Object.assign(row,{streams:data.streams.length,names:distinct.api=data.songs.length,songs:data.streams.reduce((n,s)=>n+s.count,0),stale:data.stale});
      if(data.stale)problems.push(`${path}: fallback data`);
    }
    if(path==='/songs')distinct.page=Number(text.match(/Song index \((?:<!-- -->)?(\d+)/)?.[1]);
    if(bytes>limit)problems.push(`${path}: over 3 MB; stop publishing until pages load songs on demand`);
    console.log(row);
  }catch(error){problems.push(`${path}: ${error.message}`);}
}
// The pages read a separate snapshot and can fall back to old data on their own.
if(distinct.page!==distinct.api)problems.push(`/songs shows ${distinct.page} songs, the API ${distinct.api}; check again in five minutes`);
if(problems.length){console.error(problems.join('\n'));process.exitCode=1;}
