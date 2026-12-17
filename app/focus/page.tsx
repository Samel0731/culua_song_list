'use client';

import { useState, useEffect, useCallback, useRef } from 'react'; 
import { useLanguage } from '@/modules/i18n/LanguageContext';
import { usePlayer, useSongs } from '@/modules/player/PlayerContext';
import SongsStatus from '@/app/components/archive/SongsStatus';
import { SkipForward, LogOut } from 'lucide-react';
import Link from 'next/link';

export default function FocusPage() {
  const { t } = useLanguage();
  const { currentSong, currentVersion, playRandom } = usePlayer();
  const { songs: allSongs, loaded } = useSongs();
  const [time, setTime] = useState<Date | null>(null);
  
  // UI 顯示狀態 (預設顯示)
  const [showUI, setShowUI] = useState(true);
  const hideTimerRef = useRef<NodeJS.Timeout | null>(null);

  // 螢幕恆亮 (Screen Wake Lock)
  useEffect(() => {
    let wakeLock: WakeLockSentinel | null = null;
    let left = false;
    const requestWakeLock = async () => {
      if (document.visibilityState !== 'visible') return;
      try {
        if ('wakeLock' in navigator) {
          wakeLock = await navigator.wakeLock.request('screen');
          if (left) await wakeLock.release();
        }
      } catch (err) {
        console.log('Wake Lock not supported or rejected', err);
      }
    };
    requestWakeLock();
    // Browsers release the lock when the tab is hidden.
    document.addEventListener('visibilitychange', requestWakeLock);
    return () => {
      left = true;
      document.removeEventListener('visibilitychange', requestWakeLock);
      if (wakeLock) wakeLock.release();
    };
  }, []);

  // 自動隱藏 UI 邏輯
  const startHideTimer = useCallback(() => {
    if (hideTimerRef.current) clearTimeout(hideTimerRef.current);
    // 3秒無動作自動隱藏
    hideTimerRef.current = setTimeout(() => setShowUI(false), 3000);
  }, []);
  const resetInteraction = useCallback(() => {
    setShowUI(true);
    startHideTimer();
  }, [startHideTimer]);

  useEffect(() => {
    // 監聽滑鼠移動、點擊、觸控
    window.addEventListener('mousemove', resetInteraction);
    window.addEventListener('click', resetInteraction);
    window.addEventListener('touchstart', resetInteraction);
    window.addEventListener('keydown', resetInteraction);
    window.addEventListener('focusin', resetInteraction);
    
    // 初始啟動計時器
    startHideTimer();

    return () => {
      window.removeEventListener('mousemove', resetInteraction);
      window.removeEventListener('click', resetInteraction);
      window.removeEventListener('touchstart', resetInteraction);
      window.removeEventListener('keydown', resetInteraction);
      window.removeEventListener('focusin', resetInteraction);
      if (hideTimerRef.current) clearTimeout(hideTimerRef.current);
    };
  }, [resetInteraction, startHideTimer]);


  // 時間更新 (每秒)
  useEffect(() => {
    let timer = setTimeout(function tick() {
      setTime(new Date());
      timer = setTimeout(tick, 1000);
    });
    return () => clearTimeout(timer);
  }, []);

  const playRandomSong = playRandom;

  useEffect(() => {
    if (allSongs.length > 0 && !currentSong) {
      playRandomSong();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- start one random song when the list first arrives, not whenever the player changes
  }, [allSongs.length]);

  return (
    <div className={`relative isolate w-full min-h-[400px] h-full flex flex-col items-center justify-center overflow-hidden bg-indigo-900 ${!showUI ? 'cursor-none' : ''}`}>
      <div className="hero-beams" aria-hidden="true"><span/><span/><span/></div>

      {/* 核心內容 */}
      <div className="relative z-10 text-center space-y-6 px-4 w-full max-w-4xl">
        
        {/* 時間顯示 (UI 隱藏時變暗並放大) */}
        <div className={`h-24 md:h-40 flex items-center justify-center transition-opacity duration-700 ${showUI ? 'opacity-100' : 'opacity-70'}`}>
          {time ? (
            <div className="text-[6rem] md:text-[10rem] font-extrabold tracking-tight leading-none">
              {time.toLocaleTimeString(t.focus_time_format === 'en-US' ? 'en-US' : [], { 
                hour12: false, 
                hour: '2-digit', 
                minute: '2-digit' 
              })}
            </div>
          ) : (
            <div className="text-[6rem] md:text-[10rem] font-extrabold leading-none">--:--</div>
          )}
        </div>

        {/* 歌曲資訊 (UI 隱藏時變暗) */}
        <div className={`space-y-4 min-h-[120px] transition-opacity duration-700 ${showUI ? 'opacity-100' : 'opacity-70'}`}>
          {currentSong ? (
            <div>
              <h1 className="text-2xl md:text-3xl font-bold text-white leading-tight px-4 line-clamp-2" lang="ja">
                {currentSong.songName}
              </h1>
              <p className="text-lg md:text-xl text-blue-300 mt-3">
                {currentVersion?.artist || currentSong.artist}
              </p>
            </div>
          ) : !loaded ? <SongsStatus/> : (
            <p className="text-slate-200 text-xl">{t.select_song_prompt}</p>
          )}
        </div>

        {/* 控制按鈕區：根據 showUI 狀態顯示/隱藏 */}
        <div className={`flex flex-col sm:flex-row items-center justify-center gap-3 pt-8 transition-opacity duration-500 ${showUI ? 'opacity-100' : 'opacity-0 pointer-events-none'}`}>
          <Link 
            href="/" 
            className="stage-button"
          >
            <LogOut size={18} />{t.focus_exit}
          </Link>

          <button 
            onClick={playRandomSong}
            className="stage-button primary"
          >
            <SkipForward size={18} fill="currentColor" />{t.focus_next}
          </button>
        </div>
      </div>

      {/* 底部小提示 */}
      <div className={`absolute bottom-8 text-slate-200 text-sm transition-opacity duration-500 ${showUI ? 'opacity-100' : 'opacity-0'}`}>
        {t.focus_hint_ui}
      </div>
    </div>
  );
}