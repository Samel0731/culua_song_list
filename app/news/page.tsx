import { site } from '@/config/site.mjs';
import HubPage from '@/app/components/HubPage';
import { pageMetadata } from '@/shared/seo';
export const metadata = !site.features.rkMusic ? pageMetadata(site.name, site.name, '/news') : pageMetadata('CULUA・NEUN・MEDA 官方新聞索引', '彙整 RK Music 的 CULUA、NEUN（ノイン）、MEDA（メダ）官方公告、演唱會與重要活動，附原文來源。', '/news');
export const revalidate = 1800;
export default function Page() { return <HubPage view="news"/>; }
