import { primary } from '@/config/site.mjs';
import { notFound, redirect } from 'next/navigation';
import { fetchArchiveCoverage, fetchSongsServer, resolveSongName } from '@/data/songs/fetchSongsServer';
import { pageMetadata, SITE_URL, jsonLd } from '@/shared/seo';
import { songPath, songNameFromParam } from '@/modules/songs/songLinks';
import { videoId } from '@/modules/content/featuredWorks';
import SongDetail from '@/app/components/SongDetail';
import { singersOf } from '@/modules/talents/talentScope';
import Link from 'next/link';
import { artistKey, originalArtist } from '@/modules/songs/songIdentity';

type Props = { params: Promise<{ name: string }>; searchParams: Promise<{ artist?: string; video?: string; t?: string }> };

async function resolvePage({ params, searchParams }: Props) {
  const [route, query, songs] = await Promise.all([params, searchParams, fetchSongsServer()]);
  const original = songNameFromParam(route.name);
  const name = await resolveSongName(original);
  const choices = songs.filter(s => s.songName.trim() === name);
  const matches = (v: typeof songs[number]['versions'][number]) =>
    videoId(v.streamUrl) === query.video && v.timestampSeconds === Number(query.t);
  const artist = typeof query.artist === 'string' ? query.artist : '';
  const named = artist ? choices.find(s => artistKey(s.artist) === artistKey(originalArtist(name, artist))) : undefined;
  // A shared link keeps the artist it was made with, which an editor may have corrected since: its exact performance comes first.
  const song = [named, ...choices].find(s => s?.versions.some(matches)) ?? named ?? (choices.length === 1 ? choices[0] : undefined);
  const path = songPath(name, undefined, choices.length > 1 ? song?.artist : undefined);
  return { original, name, choices, song, path, query, artist, matches };
}

export async function generateMetadata(props: Props) {
  const { name, song, path, choices } = await resolvePage(props);
  const singers = song ? singersOf(song).join('、') : '';
  const title = song && choices.length > 1 ? name + ' · ' + song.artist : name;
  return pageMetadata(`${title}｜${singers || primary.name} 歌回・翻唱紀錄`, song ? `${singers} 演唱 ${name}（原唱：${song.artist}）的 ${song.versions.length} 筆歌回紀錄。查看演唱日期與 YouTube 時間戳，直接播放並分享。` : `${name} 的歌回紀錄與演唱時間戳。`, path);
}

export default async function Page(props: Props) {
  const { original, name, choices, song, path, query, artist, matches } = await resolvePage(props);
  if (original !== name) {
    const search = new URLSearchParams();
    if (artist) search.set('artist', artist);
    if (query.video) search.set('video', query.video);
    if (query.t) search.set('t', query.t);
    redirect(songPath(name) + (search.size ? '?' + search : ''));
  }
  if (!song && choices.length > 1) {
    return <main className="hub-page song-detail">
      <h1>{name}</h1>
      <h2>選擇原唱 / 原曲アーティスト / Original artist</h2>
      <div className="song-version-grid">{choices.map(choice =>
        <article key={choice.artist}><Link className="text-link" href={songPath(name, undefined, choice.artist)}>
          {choice.artist} ({choice.versions.length}) →
        </Link></article>
      )}</div>
    </main>;
  }
  if (!song) {
    if (await fetchArchiveCoverage() === null) throw new Error('Song archive is temporarily unavailable');
    notFound();
  }
  const selected = Math.max(0, song.versions.findIndex(matches));
  const structured = { '@context': 'https://schema.org', '@type': 'WebPage', name: `${song.songName} — ${singersOf(song).join(', ')} performance archive`, url: SITE_URL + path, mainEntity: { '@type': 'ItemList', itemListElement: song.versions.map((v, i) => ({ '@type': 'ListItem', position: i + 1, name: `${v.streamTitle} · ${v.timestamp}`, url: v.streamUrl })) } };
  return <><script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLd(structured) }}/><SongDetail song={song} selected={selected}/></>;
}
