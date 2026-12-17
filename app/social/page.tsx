import { pageEnabled } from '@/config/site.mjs';
import { notFound, redirect } from 'next/navigation';
export default function Page() { if (!pageEnabled('/fanart')) notFound(); redirect('/fanart'); }
