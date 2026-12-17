'use client';
import { useState } from 'react';
import type { Job } from '@/modules/archive/types';
import { importHealth } from '@/modules/archive/importHealth';
import { adminCopy, type CopyKey } from './copy';
import { dateTime, Status, Technical, useAdminCopy } from './ui';

export function ImportAlert({ jobs, open }: { jobs: Job[]; open: () => void }) {
  const { t } = useAdminCopy();
  const [now] = useState(() => Date.now());
  return importHealth(jobs, now).stale && <p className="admin-import-alert">{t('超過 48 小時沒有完全成功的匯入，以下清單可能缺少新直播。')} <button type="button" onClick={open}>{t('查看每日匯入')}</button></p>;
}

export default function ImportStatus({ jobs }: { jobs: Job[] }) {
  const { t, lang } = useAdminCopy();
  const [now] = useState(() => Date.now());
  const health = importHealth(jobs, now);
  const failedRun = !!health.latest && health.latest.status !== 'success';
  const time = (value: string) => dateTime(lang, value);
  // Worker notes are "<video id>: <message>"; known messages are translated, YouTube error codes stay as written.
  const note = (text: string) => { const at = text.indexOf(': '), message = text.slice(at + 2); return at > 0 && message in adminCopy ? `${text.slice(0, at)}: ${t(message as CopyKey)}` : text; };
  return <section className="admin-import-status" aria-label={t('每日匯入')}>
    <p>{health.lastSuccess ? `${t('最後成功：')}${time(health.lastSuccess)}` : t('最近 30 天沒有成功紀錄')}</p>
    {failedRun && health.latest && <p>{t('最近一次執行：')}<Status value={health.latest.status}/> {time(health.latest.started_at)}</p>}
    {health.stale && <p className="admin-warning">{t('超過 48 小時沒有完全成功的匯入，新直播可能沒有被發現或掃描。請到 GitHub Actions 確認「Archive daily import」已啟用、帳戶沒有因帳單被鎖定，再查看最近一次執行的錯誤。')}</p>}
    {health.warnings.length > 0 && <><p>{t('最近一次匯入的提醒：')}</p><ul>{health.warnings.map(w => <li key={w}>{note(w)}</li>)}</ul></>}
    {(failedRun || health.warnings.length > 0) ? <Technical>{JSON.stringify(health.latest?.details, null, 2)}</Technical> : null}
  </section>;
}
