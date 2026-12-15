'use client';
import { useLanguage } from '@/modules/i18n/LanguageContext';
import { importHealth } from '@/modules/archive/importHealth';
import type { Dashboard } from '@/modules/archive/types';
import ImportStatus from './ImportStatus';
import { Management, Migration } from './forms';
import { useAdminCopy, type Command, type Run } from './ui';
import { useState } from 'react';

export const settingKeys = ['jobs', 'talents', 'members', 'migration', 'history', 'unavailable'] as const;
export type SettingKey = typeof settingKeys[number];
const ownerOnly: SettingKey[] = ['talents', 'members'];
const settingsCopy: Record<'zh' | 'ja' | 'en', Record<SettingKey, [string, string]> & { late: string }> = {
  zh: {
    jobs: ['每日匯入', '每天自動找新歌枠、從留言整理出待發布的歌。新直播沒出現時看這裡。'], talents: ['收錄對象', '決定每日匯入要找哪些歌手的歌枠。'], members: ['成員', '邀請或移除能進入這個工作台的人。'],
    migration: ['匯出與備份', '下載一份資料保存；擁有者可備份與還原。'], history: ['修改歷史', '查看誰改了什麼，改錯時還原。'], unavailable: ['舊資料待補', '影片已非公開、還沒對應到直播的舊紀錄。找到影片時才需要處理。'], late: '需要查看',
  },
  ja: {
    jobs: ['毎日の取り込み', '毎日新しい歌枠を探し、コメントから公開待ちの曲を作ります。新しい配信が出てこないときに確認します。'], talents: ['収録対象', '毎日の取り込みで探す歌い手を決めます。'], members: ['メンバー', 'このワークスペースに入れる人を招待・削除します。'],
    migration: ['書き出しとバックアップ', 'データを保存用にダウンロードします。オーナーはバックアップと復元もできます。'], history: ['変更履歴', '誰が何を変えたかを確認し、間違いを元に戻します。'], unavailable: ['過去の未対応データ', '動画が非公開で、配信と結び付いていない古い記録です。動画が見つかったときだけ対応します。'], late: '確認が必要',
  },
  en: {
    jobs: ['Daily import', 'Finds new singing streams each day and prepares songs from comments. Check here when a new stream is missing.'], talents: ['Collected singers', 'Choose whose streams the daily import looks for.'], members: ['Members', 'Invite or remove people who can open this workspace.'],
    migration: ['Export and backup', 'Download a copy of the data. Owners can also back up and restore.'], history: ['Change history', 'See who changed what, and undo mistakes.'], unavailable: ['Unresolved legacy data', 'Old records whose video is no longer public and that match no stream. Only needed once a video turns up.'], late: 'Needs a look',
  },
};

export default function Settings({ data, tab, open, demo, recordKey, command, run }: { data: Dashboard; tab: SettingKey | ''; open: (tab: SettingKey) => void; demo: boolean; recordKey: (id: string, version: number) => string; command: Command; run: Run }) {
  const { lang } = useLanguage(); const { t } = useAdminCopy(); const s = settingsCopy[lang];
  const [now] = useState(() => Date.now());
  const waiting = data.unavailable.filter(u => !u.resolved_video_id).length;
  const note = (key: SettingKey) => key === 'jobs' ? importHealth(data.jobs, now).stale && s.late : key === 'unavailable' ? waiting > 0 && String(waiting) : false;
  return <div className="admin-rows">{settingKeys.filter(key => !ownerOnly.includes(key) || data.role === 'owner').map(key => <section key={key} aria-label={s[key][0]}>
    <button type="button" className="admin-row-open" aria-expanded={tab === key} onClick={() => open(key)}><span><strong>{s[key][0]}</strong><small>{s[key][1]}</small></span>{note(key) && <span className="admin-badge status-review">{note(key)}</span>}</button>
    {tab === key && <div className="admin-row-body">{key === 'jobs' && <ImportStatus jobs={data.jobs}/>}{key === 'migration' ? demo ? <p>{t('展示模式：所有操作只修改假資料，不會寫入正式後台。')}</p> : <Migration owner={data.role === 'owner'} run={run}/> : <Management recordKey={recordKey} tab={key} data={data} command={command} run={run}/>}</div>}
  </section>)}</div>;
}
