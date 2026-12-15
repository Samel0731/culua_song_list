import { site } from '@/config/site.mjs';
import HubPage from '@/app/components/HubPage';
import { pageMetadata } from '@/shared/seo';
export const metadata = !site.features.rkMusic ? pageMetadata(site.name, site.name, '/discography') : pageMetadata('CULUA 原創曲・音樂作品｜Official MV / オリジナル曲', 'CULUA（カルア）與同期 NEUN、MEDA 的原創作品、發行日期與官方 MV，直接連結官方發行及串流平台。非官方音樂索引。', '/discography');
export const revalidate = 1800;
export default function DiscographyPage() { return <HubPage view="works"/>; }
