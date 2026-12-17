'use client';
import { useLanguage } from '@/modules/i18n/LanguageContext';
import { hubCopy } from '@/modules/i18n/hubCopy';
import { talents } from '@/modules/talents/talents';

/** Choose one cohort talent or all of them; the value is the talent name or 'all'. */
export default function TalentFilter({ value, onChange }: { value: string; onChange: (value: string) => void }) {
  const { lang } = useLanguage(); const c = hubCopy[lang];
  return <select className="artist-filter" aria-label={c.talent} value={value} onChange={e => onChange(e.target.value)}><option value="all">{c.every}</option>{talents.map(talent => <option key={talent.name} value={talent.name}>{talent.name}（{talent.reading}）</option>)}</select>;
}
