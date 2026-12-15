'use client';

import { site } from '@/config/site.mjs';
import Link from 'next/link';
import { hubCopy } from '@/modules/i18n/hubCopy';
import { browseCopy } from '@/modules/i18n/browseCopy';
import { ExternalLink, Github } from 'lucide-react';
import { stageCopy } from '@/modules/i18n/stageCopy';
import { useLanguage } from '@/modules/i18n/LanguageContext';
import { talents } from '@/modules/talents/talents';

export default function AboutPage() {
  const { t, lang } = useLanguage();

  const hub = hubCopy[lang];
  const links = [
    ['/songs', hub.songs],
    ['/songs?view=streams', browseCopy[lang].streams],
    ['/songs?tab=stats', hub.stats],
  ];

  if (!site.features.rkMusic) return <main className="hub-page">
    <h1>{site.name}</h1>
    <p>{stageCopy[lang].fan}</p>
    {links.map(([href, label]) => <p key={href}><Link href={href}>{label}</Link></p>)}
  </main>;

  return (
    <div className="flex flex-col w-full px-5 py-9 lg:py-14">
      <div className="max-w-3xl mx-auto w-full space-y-12">
        
        <div>
          <h1 className="page-title mb-3">
            {t.about_title}
          </h1>
          <p className="text-slate-400">{t.about_subtitle}</p>
        </div>

        <section className="space-y-3">
          <h2 className="text-2xl font-extrabold text-white flex items-center gap-2">
            {t.about_intro_title}
          </h2>
          <div className="border-t border-slate-700 pt-4 leading-relaxed text-slate-300">
            <p className="mb-3">{t.about_intro_content_1}</p>
            <p>{t.about_intro_content_2}</p>
            <div className="mt-4 flex flex-wrap gap-x-6 gap-y-2">
              {links.map(([href, label]) => (
                <Link key={href} href={href} className="text-purple-300 hover:underline">{label} →</Link>
              ))}
            </div>
          </div>
        </section>

        <section className="space-y-3">
          <h2 className="text-2xl font-extrabold text-white flex items-center gap-2">
            {t.about_source_title}
          </h2>
          <div className="border-t border-slate-700 pt-4 leading-relaxed text-slate-300">
            <ul className="list-disc pl-5 space-y-2">
              <li>{t.about_source_fans}</li>
              <li>{t.about_source_1}</li>

            </ul>
            <div className="mt-4 pt-4 border-t border-slate-700/50 flex flex-wrap gap-5">
              {talents.map(talent => <a key={talent.name} href={talent.youtube} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-2 text-blue-400 hover:text-blue-300 transition-colors">{talent.name} · {t.about_source_link} <ExternalLink size={14} /></a>)}
            </div>
          </div>
        </section>

        <section className="space-y-3">
          <h2 className="text-2xl font-extrabold text-white">{stageCopy[lang].source}</h2>
          <div className="border-t border-slate-700 pt-4 space-y-3 text-sm text-slate-300">
            <p>{t.about_source_2}</p>
            <p>{t.about_source_3}</p>
            <div className="flex flex-wrap gap-5">{talents.map(talent => <a key={talent.name} href={talent.rkMusic} target="_blank" rel="noopener noreferrer" className="text-purple-300">RK Music / {talent.name} ↗</a>)}<a href="https://rkmusic.jp/release/610/" target="_blank" rel="noopener noreferrer" className="text-purple-300">KALMIA / MV ↗</a><a href="https://rkmusic.jp/guideline/" target="_blank" rel="noopener noreferrer" className="text-purple-300">{lang === 'zh' ? '二次創作規範' : lang === 'ja' ? '二次創作ガイドライン' : 'Fan creation guidelines'} ↗</a></div>
          </div>
        </section>

        <section className="space-y-3">
          <h2 className="text-2xl font-extrabold text-white flex items-center gap-2">
            {t.about_disclaimer_title}
          </h2>
          <div className="border-t border-slate-700 pt-4 leading-relaxed text-slate-300 text-sm">
            <p>{t.about_disclaimer_content}</p>
            <p className="mt-3">{t.about_corrections}</p>
            <div className="mt-4 flex flex-wrap gap-5">
              <a href="https://github.com/Samel0731/culua_song_list/issues" target="_blank" rel="noopener noreferrer" className="flex items-center gap-2 text-purple-300 hover:underline">
                <Github size={16} /> {t.about_report}
              </a>
              <a href="https://github.com/Samel0731/culua_song_list" target="_blank" rel="noopener noreferrer" className="text-purple-300 hover:underline">
                {lang === 'zh' ? '原始碼' : lang === 'ja' ? 'ソースコード' : 'Source code'} ↗
              </a>
            </div>
          </div>
        </section>

      </div>
    </div>
  );
}