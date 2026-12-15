import { site } from '@/config/site.mjs';
import AboutClient from './AboutClient';
import { pageMetadata } from '@/shared/seo';

export const metadata = !site.features.rkMusic ? pageMetadata(site.name, site.name, '/about') : pageMetadata('關於本站與資料來源', '了解 CULUA 非官方粉絲站如何整理歌回與時間戳、查詢 CULUA、NEUN、MEDA 的演唱紀錄，以及如何回報歌單錯誤。', '/about');

export default function AboutPage() {
  return <AboutClient />;
}
