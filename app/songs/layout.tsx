import { primary } from '@/config/site.mjs';
import { pageMetadata } from '@/shared/seo';
export const metadata = pageMetadata(`${primary.name} 歌回資料庫｜歌枠セトリ・歌曲搜尋`, `搜尋 ${primary.name}${primary.reading && primary.reading !== primary.name ?`（${primary.reading}）` : ""} 歌回與翻唱紀錄，依曲名、原唱歌手找歌，直接播放 YouTube 演唱時間戳，查看歌手分類與演唱統計。`, '/songs');
export default function Layout({ children }: { children: React.ReactNode }) { return children; }
