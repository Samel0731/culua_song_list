import { createServerClient } from '@supabase/ssr';
import { NextResponse, type NextRequest } from 'next/server';
import { originalArchive, primary, site } from './config/site.mjs';
import { boundedFetch } from './modules/archive/adminRequest.mjs';
export async function proxy(request: NextRequest) {
  const path = request.nextUrl.pathname;
  if (path === '/stage/culua-logo.png' || path === '/favicon.ico' || path.startsWith('/icon-') || path === '/manifest.json' || path === '/llms.txt') {
    if (originalArchive) return NextResponse.next();
    if (path === '/favicon.ico') {
      return new Response('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><rect width="32" height="32" rx="8" fill="#271843"/><path fill="#d4b7fa" d="M14 6h10v5h-7v10a5 5 0 1 1-3-4.6Z"/></svg>', { headers: { 'Content-Type': 'image/svg+xml' } });
    }
    if (path === '/llms.txt') return new Response(`# ${site.name}\n\n- [${primary.name}](${site.url}/songs)\n`);
    if (path === '/manifest.json') return NextResponse.json({ name: site.name, short_name: primary.name, start_url: '/', display: 'standalone' });
    return new Response(null, { status: 404 });
  }
  let response = NextResponse.next({ request });
  response.headers.set('Cache-Control', 'private, no-store');
  if (!process.env.NEXT_PUBLIC_SUPABASE_URL || !process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY) return response;
  const db = createServerClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY, {
    global:{fetch:(url,init)=>boundedFetch(url,init,5000)},
    cookies: { getAll: () => request.cookies.getAll(), setAll: values => {
      values.forEach(({ name, value }) => request.cookies.set(name, value));
      response = NextResponse.next({ request });
      values.forEach(({ name, value, options }) => response.cookies.set(name, value, options));
    } },
  });
  try {await db.auth.getUser();}catch {
    if(request.nextUrl.pathname.startsWith('/api/admin'))return NextResponse.json({error:'登入驗證暫時無法完成，請重新讀取後再操作。'},{status:503,headers:{'Cache-Control':'private, no-store'}});
  }
  response.headers.set('Cache-Control', 'private, no-store');
  return response;
}
export const config = { matcher: ['/stage/culua-logo.png', '/icon-192x192.png', '/icon-512x512.png', '/favicon.ico', '/manifest.json', '/llms.txt', '/admin/:path*', '/auth/:path*', '/api/admin/:path*'] };
