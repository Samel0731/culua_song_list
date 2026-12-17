import { createHash } from 'node:crypto';
import { site } from '../config/site.mjs';

export function archiveSource(env, settings = site) {
  const kind = env.ARCHIVE_DATA_SOURCE ?? 'sheet';
  if (kind !== 'sheet' && kind !== 'supabase') throw new Error('ARCHIVE_DATA_SOURCE must be sheet or supabase');
  const primary = settings.talents[0];
  if (!settings.name.trim() || !primary?.name.trim() || !primary.id || !primary.channelId) {
    throw new Error('Configure the site name and primary talent in config/site.mjs');
  }
  const endpoint = kind === 'sheet' ? settings.sheetUrl : env.NEXT_PUBLIC_SUPABASE_URL;
  if (kind === 'sheet') {
    const sheet = URL.parse(endpoint);
    if (sheet?.origin !== 'https://docs.google.com' || !/^\/spreadsheets\/d\/e\/[\w-]+\/pub$/.test(sheet.pathname)
        || sheet.searchParams.get('output') !== 'csv' || sheet.username || sheet.password) {
      throw new Error('Set site.sheetUrl to a published Google Sheets CSV URL');
    }
  } else if (!endpoint || !['https:', 'http:'].includes(URL.parse(endpoint)?.protocol) || !env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY?.trim()) {
    throw new Error('Supabase mode requires a project URL and publishable key');
  }
  const hash = value => createHash('sha256').update(value).digest('hex');
  const key = hash(JSON.stringify([kind, endpoint, settings.name, settings.url, settings.talents.map(t => [t.id, t.name, t.channelId])]));
  // Only the original deployment and its original endpoints can use the historical CULUA snapshot.
  const legacy = settings.name === 'CULUA Fan Archive' && settings.url === 'https://culuasonglist.netlify.app' && primary.id === 'culua' && primary.name === 'CULUA' && primary.channelId === 'UCn1Zf28m6WbhMDjMjdIjOIA'
    && hash(endpoint) === (kind === 'sheet'
      ? '3fd5841e38e3047997b828094478bee9fb3d03b3a4d95f8c3bc99588e8898d9b'
      : '5559ec7410b805089699422c547cad410bfd4bdcede70bdea2b90996e2795472');
  return { kind, key, legacy };
}
