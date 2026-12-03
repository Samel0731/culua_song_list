'use client';

import { useMemo, useState, useEffect, useRef } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import StreamSetlists from './StreamSetlists';
import type { ChannelCheck } from '@/utils/contentTypes';
import { experienceCopy } from '@/utils/archive/experienceCopy';
import { Music, Search, SortAsc, SortDesc, User } from 'lucide-react';
import { useLanguage } from '@/context/LanguageContext';
import { usePlayer } from '@/context/PlayerContext';
import { searchSongs } from '@/utils/searchText';
import { songsBy, versionTalent } from '@/utils/talentScope';
import { stageCopy } from '@/utils/stageCopy';
import { jsonLd as serializeJsonLd } from '@/utils/seo';

// 骨架屏組件
const SongSkeleton = () => (
  <div className="flex items-center justify-between p-3 rounded-lg border border-slate-700/50 bg-slate-800/30 mb-2">
    <div className="flex-1 mr-2 space-y-2">
      <div className="h-4 bg-slate-700 rounded w-1/3 animate-pulse"></div>
      <div className="h-3 bg-slate-700/50 rounded w-1/4 animate-pulse"></div>
    </div>
    <div className="shrink-0">
      <div className="h-5 w-8 bg-slate-700 rounded-full animate-pulse"></div>
    </div>
  </div>
);

// 音頻跳動條組件
const AudioEqualizer = () => (
  <div className="flex gap-0.5 items-end h-4 w-4 justify-center pb-1">
    <div className="equalizer-bar"></div>
    <div className="equalizer-bar"></div>
    <div className="equalizer-bar"></div>
  </div>
);

export default function SongsPage({ initialQuery = "", talent = 'all', channels }: { initialQuery?: string; talent?: string; channels?: ChannelCheck[] }) {
  const { t, lang } = useLanguage();
  const params = useSearchParams(); const c = experienceCopy[lang];
  const streamView = params.get('view') === 'streams';
  const { allSongs: everySong, loading, playSong, currentSong } = usePlayer();
  const allSongs = useMemo(() => songsBy(everySong, talent), [everySong, talent]);
  const singers = talent !== 'all' ? talent : [...new Set(everySong.flatMap(s => s.versions.map(versionTalent)))].join('・') || 'CULUA';

  const [searchTerm, setSearchTerm] = useState(initialQuery);
  const [sortBy, setSortBy] = useState<'name' | 'count'>('name');
  const [visibleCount, setVisibleCount] = useState(20);
  const loaderRef = useRef<HTMLDivElement>(null);

  // The chosen sort orders songs within each match tier; the best matches stay on top.
  const { items: filteredSongs, approximate } = useMemo(() => searchSongs([...allSongs].sort((a, b) =>
    sortBy === 'name' ? a.songName.localeCompare(b.songName, 'ja') : b.versions.length - a.versions.length
  ), searchTerm), [allSongs, searchTerm, sortBy]);
  const changeSearch = (value: string) => {
    setSearchTerm(value); setVisibleCount(20);
    const next = new URLSearchParams(window.location.search);
    if (value.trim()) next.set('q', value); else next.delete('q');
    window.history.replaceState(null, '', `${window.location.pathname}${next.size ? `?${next}` : ''}`);
  };

  useEffect(() => {
    const observer = new IntersectionObserver((entries) => {
      const target = entries[0];
      if (target.isIntersecting) {
        setVisibleCount((prev) => Math.min(prev + 20, filteredSongs.length));
      }
    }, {
      root: null,
      rootMargin: '100px',
      threshold: 0.1,
    });

    if (loaderRef.current) {
      observer.observe(loaderRef.current);
    }

    return () => {
      observer.disconnect();
    };
  }, [filteredSongs.length]);

  const displayedSongs = filteredSongs.slice(0, visibleCount);

  // Schema.org JSON-LD 資料
  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "ItemList",
    "name": "CULUA・NEUN・MEDA 歌回演唱歌曲列表",
    "description": "粉絲整理的 YouTube 直播演唱紀錄；各藝人的收錄範圍不同，以頁面上的說明為準。",
    "numberOfItems": allSongs.length,
    "itemListElement": allSongs.slice(0, 100).map((song, index) => ({
      "@type": "ListItem",
      "position": index + 1,
      "item": {
        "@type": "MusicRecording",
        "name": song.songName,
        "byArtist": {
          "@type": "MusicGroup",
          "name": song.artist
        }
      }
    }))
  };

  return (
    <div className="flex flex-col h-full w-full bg-slate-900 text-slate-100 overflow-hidden">

      <nav className="stream-view-tabs" aria-label={c.streams}><Link href={talent === 'all' ? '/songs' : `/songs?talent=${encodeURIComponent(talent)}`} aria-current={!streamView ? 'page' : undefined}>{c.all}</Link><Link href={`/songs?view=streams${talent === 'all' ? '' : `&talent=${encodeURIComponent(talent)}`}`} aria-current={streamView ? 'page' : undefined}>{c.streams}</Link></nav>
      {streamView && <StreamSetlists talent={talent} channels={channels}/>}
      <div hidden={streamView} className="songs-all-content">
      {/* 注入 JSON-LD */}
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: serializeJsonLd(jsonLd) }}
      />

      <div className="p-3 lg:p-4 border-b border-slate-800 bg-slate-950/50 backdrop-blur space-y-3 shrink-0 z-10">
        <h1 className="flex items-center gap-3 text-3xl lg:text-4xl font-medium text-slate-100">
          <Music className="w-6 h-6 text-purple-400" /> {t.nav_songs}
        </h1>

        <p className="text-xs text-slate-400 leading-relaxed">
           {t.songs_authority_desc_prefix.replace('{talent}', singers)} <span className="text-slate-200 font-bold">{allSongs.length}</span> {t.songs_authority_desc_suffix.replace('{talent}', singers)}
        </p>

        <div className="flex gap-2">
          <div className="relative flex-1">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-500" size={16} />
            <input
              aria-label={t.search_placeholder}
              placeholder={t.search_placeholder}
              className="w-full bg-slate-800 border border-slate-700 rounded-lg pl-9 pr-4 py-2 text-sm focus:outline-none focus:border-purple-500 transition-colors"
              value={searchTerm}
              type="search"
              onChange={(e) => changeSearch(e.target.value)}
            />
          </div>

          <button
            onClick={() => { setSortBy(prev => prev === 'name' ? 'count' : 'name'); setVisibleCount(20); }}
            className="flex items-center gap-2 px-3 py-2 bg-slate-800 border border-slate-700 rounded-lg text-sm hover:bg-slate-700 transition-colors shrink-0 active:scale-95"
            title={sortBy === 'name' ? t.sort_name : t.sort_count}
          >
            {sortBy === 'name' ? <SortAsc size={16} /> : <SortDesc size={16} />}
            <span className="hidden sm:inline">{sortBy === 'name' ? t.sort_name : t.sort_count}</span>
          </button>
        </div>
      </div>

      {/* 列表內容區 */}
      <div className="flex-1 w-full overflow-y-auto scrollbar-thin scrollbar-thumb-slate-700 p-2 lg:p-4">
        {!loading && approximate && filteredSongs.length > 0 && <p role="status" className="text-xs text-slate-400 mb-2">{t.search_approximate}</p>}
        {loading ? (
           <div className="grid grid-cols-1 gap-2">
             {[...Array(10)].map((_, i) => <SongSkeleton key={i} />)}
           </div>
        ) : displayedSongs.length > 0 ? (
          <div className="grid grid-cols-1 gap-2">
            {displayedSongs.map((song) => {
              const isPlaying = currentSong?.songName === song.songName;
              return (
                <button
                  key={song.songName}
                  onClick={() => playSong(song)}
                  className={`w-full text-left flex items-center justify-between p-3 rounded-lg cursor-pointer transition-all active:scale-95 border ${
                    isPlaying
                      ? 'bg-purple-600/20 border-purple-500/50'
                      : 'bg-slate-800 border-slate-700 hover:bg-slate-750'
                  }`}
                >
                  <div className="min-w-0 flex-1 mr-2">
                    <div className={`font-bold truncate ${isPlaying ? 'text-purple-300' : 'text-slate-200'}`}>
                      {song.songName}
                    </div>
                    <div className="text-xs text-slate-400 flex items-center gap-1">
                      <User size={10} /> {song.artist}
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    {isPlaying ? (
                      <AudioEqualizer />
                    ) : (
                      <span className="text-xs bg-slate-900 text-slate-400 px-2 py-1 rounded-full border border-slate-700">
                        {song.versions.length}
                      </span>
                    )}
                  </div>
                </button>
              );
            })}

            {visibleCount < filteredSongs.length && (
               <div ref={loaderRef} className="py-4 flex justify-center w-full">
                 <div className="w-6 h-6 border-2 border-slate-600 border-t-purple-500 rounded-full animate-spin" />
               </div>
            )}
          </div>
        ) : (
          <div className="text-center text-slate-500 py-10">{allSongs.length ? t.no_results : everySong.length ? t.songs_talent_empty : stageCopy[lang].empty}</div>
        )}
      </div>
      </div>
    </div>
  );
}
