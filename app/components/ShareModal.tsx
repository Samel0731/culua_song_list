'use client';
import { originalArchive, primary, site } from '@/config/site.mjs';

import Image from 'next/image';
import React, { useRef, useState, useEffect } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import { toPng } from 'html-to-image';
import { X, Download } from 'lucide-react';
import { GroupedSong, SongVersion } from '@/modules/songs/dataProcessor';
import { stageCopy } from '@/modules/i18n/stageCopy';
import { useLanguage } from '@/modules/i18n/LanguageContext';
import ShareSiteLink from './ShareSiteLink';
import { songPath } from '@/modules/songs/songLinks';

interface ShareModalProps {
  isOpen: boolean;
  onClose: () => void;
  song: GroupedSong;
  version: SongVersion;
}

export default function ShareModal({ isOpen, onClose, song, version }: ShareModalProps) {
  const { t, lang } = useLanguage();
  const cardRef = useRef<HTMLDivElement>(null);
  const [isGenerating, setIsGenerating] = useState(false);

  const dialogRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!isOpen) return;
    const previous = document.activeElement as HTMLElement | null;
    const controls = () => Array.from(dialogRef.current?.querySelectorAll<HTMLElement>('button, a[href], input, select, [tabindex="0"]') || []);
    controls()[0]?.focus();
    const handleKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
      if (event.key === 'Tab') {
        const items = controls();
        const first = items[0], last = items[items.length - 1];
        if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last?.focus(); }
        else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first?.focus(); }
      }
    };
    document.addEventListener('keydown', handleKey);
    return () => { document.removeEventListener('keydown', handleKey); previous?.focus(); };
  }, [isOpen, onClose]);
  if (!isOpen) return null;

  // QR Code 指向原片連結 (streamUrl)，而非網站首頁
  let shareUrl = version.streamUrl;

  // 附加功能：如果有時間戳記 (timestampSeconds)，自動加到網址後方 (?t=120)
  // 這樣掃描 QR Code 就會精準跳到唱歌的時間點
  if (version.timestampSeconds && version.timestampSeconds > 0) {
    const separator = shareUrl.includes('?') ? '&' : '?';
    shareUrl = `${shareUrl}${separator}t=${version.timestampSeconds}`;
  }

  const handleDownload = async () => {
    if (!cardRef.current) return;
    setIsGenerating(true);

    try {
      await new Promise(resolve => setTimeout(resolve, 100));

      const dataUrl = await toPng(cardRef.current, {
        cacheBust: true,
        pixelRatio: 2,
        backgroundColor: '#121019'
      });

      const link = document.createElement('a');
      link.download = `${originalArchive ? primary.name : primary.id}-Share-${song.songName}.png`;
      link.href = dataUrl;
      link.click();

      setTimeout(onClose, 1000);
    } catch (err) {
      console.error('Failed to generate image', err);
    } finally {
      setIsGenerating(false);
    }
  };

  return (
    <div className="dialog-backdrop fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/70">

      <div ref={dialogRef} role="dialog" aria-modal="true" aria-label={t.share_modal_title} className="dialog-panel relative w-full max-w-md max-h-full bg-slate-800 overflow-y-auto flex flex-col">

        <div className="flex items-center justify-between py-2 pl-5 pr-2">
          <h3 className="text-lg font-bold text-white">
            {t.share_modal_title}
          </h3>
          <button aria-label={stageCopy[lang].collapse} onClick={onClose} className="icon-button">
            <X size={20} />
          </button>
        </div>

        <div className="flex flex-col items-center bg-slate-900 py-6">
          <div className="overflow-hidden">
             <div
               ref={cardRef}
               className="w-[300px] bg-indigo-900 p-6 text-left text-white"
             >
                {originalArchive ? <Image width={56} height={56} unoptimized src="/icon-512x512.png" alt={primary.name} className="mb-6" /> : <p className="mb-6">{site.name}</p>}

                <div className="mb-5">
                  <h2 className="text-2xl font-extrabold leading-tight mb-1 line-clamp-2" lang="ja">
                    {song.songName}
                  </h2>
                  <p className="text-sm text-blue-300">
                    {version.artist || song.artist}
                  </p>
                </div>

                <div className="my-5">
                  <p className="text-sm text-slate-200">
                    &ldquo;{t.share_card_desc}&rdquo;
                  </p>
                </div>

                <div className="bg-white p-2 inline-block">
                  <QRCodeSVG
                    value={shareUrl}
                    size={90} //稍微加大一點點方便掃描
                    bgColor="#ffffff"
                    fgColor="#000000"
                    level="Q" // 提高容錯率，讓 QR Code 稍微密集一點但更穩
                    imageSettings={originalArchive ? {
                        src: "/icon-192x192.png",
                        x: undefined,
                        y: undefined,
                        height: 20,
                        width: 20,
                        excavate: true,
                    } : undefined}
                  />
                </div>
                <p className="text-xs text-slate-200 mt-1">
                  Scan to listen
                </p>
             </div>
          </div>
        </div>

        <div className="p-5 flex flex-wrap items-start gap-3">
          <ShareSiteLink path={songPath(song.songName, version, song.artist)} title={song.songName}/>
          <button
            onClick={handleDownload}
            disabled={isGenerating}
            className="stage-button primary"
          >
            {isGenerating ? (
              <>
                 <div className="w-4 h-4 border-2 border-current/30 border-t-current rounded-full animate-spin" />
                 {t.share_downloading}
              </>
            ) : (
              <>
                <Download size={18} />
                {t.share_download}
              </>
            )}
          </button>
        </div>

      </div>
    </div>
  );
}
