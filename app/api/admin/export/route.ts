import { gzipSync } from 'node:zlib';
import { requireMember } from '@/data/supabase/supabaseServer';
import { apiError } from '@/modules/archive/api';
import { readAll } from '@/data/supabase/readAll';
export async function GET() {
  try {
    const {db}=await requireMember();
    const data:Record<string,unknown>={format:1,exported_at:new Date().toISOString()};
    for(const table of ['songs','aliases','streams','candidates','performances','unavailable']) {
      data[table]=await readAll((start,end)=>db.from(`archive_${table}`).select('*').order(table==='streams'?'video_id':'id').range(start,end));
    }
    // Netlify refuses responses over 6 MB; browsers save the decompressed file.
    return new Response(new Uint8Array(gzipSync(JSON.stringify(data,null,2))),{headers:{'Content-Type':'application/json','Content-Encoding':'gzip','Content-Disposition':'attachment; filename="culua-export.json"','Cache-Control':'private, no-store'}});
  }catch(error){return apiError(error);}
}
