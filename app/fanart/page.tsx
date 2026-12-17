import { site } from '@/config/site.mjs';
import HubPage from '@/app/components/HubPage';
import { pageMetadata } from '@/shared/seo';
export const metadata = !site.features.rkMusic ? pageMetadata(site.name, site.name, '/fanart') : pageMetadata('CULUA・NEUN・MEDA 粉絲創作｜Fan Art', 'CULUA、NEUN（ノイン）、MEDA（メダ）的粉絲創作，以 X 原帖嵌入保留作者與出處。', '/fanart');
export const revalidate = 1800;
export default function Page() { return <HubPage view="fanart"/>; }
