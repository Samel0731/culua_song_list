import { site } from '@/config/site.mjs';
import { Noto_Serif_JP } from 'next/font/google';
import { notFound } from 'next/navigation';
import { videoId } from '@/modules/content/featuredWorks';
import { fetchHubContent } from '@/modules/content/fetchHubContent';
import { fetchSongsServer } from '@/data/songs/fetchSongsServer';
import { pageMetadata } from '@/shared/seo';
import { songNameFromParam } from '@/modules/songs/songLinks';
import { lyricSceneFor, stagePath } from '@/modules/lyric-stage/scenes';
import LyricWorld from './LyricWorld';
import '../lyric-stage.css';

// Japanese glyphs for the stage's canvas text; only the characters drawn are fetched, through unicode-range.
const serifJp = Noto_Serif_JP({ weight: '900', subsets: ['latin'], preload: false, display: 'swap' });

type Props = { params: Promise<{ name: string }> };
export async function generateMetadata({ params }: Props) {
  const scene = site.features.lyricStage && lyricSceneFor(songNameFromParam((await params).name));
  if (!scene) return {};
  return { ...pageMetadata(`${scene.songName}｜歌詞舞台`, `跟著 ${scene.artist}「${scene.songName}」的文字雨：和官方 MV 一起播放的非官方 3D 歌詞舞台。`, stagePath(scene.songName)), robots: { index: false, follow: true } };
}
export default async function Page({ params }: Props) {
  const scene = site.features.lyricStage && lyricSceneFor(songNameFromParam((await params).name));
  if (!scene) notFound();
  const [songs, content] = await Promise.all([fetchSongsServer().catch(() => []), fetchHubContent().catch(() => null)]);
  // The official work whose video is this MV, so the player treats the stage's MV like the one on the works page.
  const id = videoId(scene.officialVideoUrl);
  const work = content?.works.find(w => w.videos.some(v => videoId(v.url) === id));
  const officialWork = work ? { sourceUrl: work.sourceUrl, videoUrl: work.videos.find(v => videoId(v.url) === id)?.url ?? scene.officialVideoUrl } : null;
  return <LyricWorld scene={scene} hasSongPage={songs.some(s => s.songName.trim() === scene.songName)} officialWork={officialWork} fontFamily={serifJp.style.fontFamily}/>;
}
