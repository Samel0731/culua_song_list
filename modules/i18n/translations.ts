export type Language = 'zh' | 'ja' | 'en';

export interface Translation {
  // 通用導航與列表
  title: string;
  loading: string;
  no_results: string;
  search_approximate: string;
  nav_home: string;

  // 首頁區塊 (Home Sections)
  card_versions: string;
  
  // 首頁底部 CTA

  // Hero Section (首頁推薦區)
  hero_play_now: string;

  // Right Panel (播放器)
  mode_version_loop: string;
  mode_shuffle: string;
  mode_list_loop: string;
  original_link: string;
  versions: string;
  select_song_prompt: string;
  
  // 專注模式 (Focus Mode)
  focus_mode_btn: string;
  focus_exit: string;
  focus_next: string;
  focus_time_format: string;
  focus_hint_ui: string;

  // 權威描述 (SEO)
  songs_authority_desc_prefix: string;
  songs_authority_desc_suffix: string;
  songs_talent_empty: string;
  
  // 關於頁面 (About)
  about_title: string;
  about_subtitle: string;
  about_intro_title: string;
  about_intro_content_1: string;
  about_intro_content_2: string;
  about_source_title: string;
  about_source_1: string;
  about_source_2: string;
  about_source_fans: string;
  about_source_3: string;
  about_source_link: string;
  about_disclaimer_title: string;
  about_disclaimer_content: string;
  about_corrections: string;
  about_report: string;

  // Footer
  footer: string;

  // 分享功能
  share_btn: string;
  share_modal_title: string;
  share_card_desc: string;
  share_download: string;
  share_downloading: string;

}

export const translations: Record<Language, Translation> = {
  zh: {
    title: "Culua 歌單",
    loading: "載入中...",
    no_results: "沒有找到相關歌曲",
    search_approximate: "沒有完全符合的歌曲，以下是拼法相近的結果。",
    nav_home: "首頁",
    card_versions: "個版本",
    hero_play_now: "立即播放",
    mode_version_loop: "換直播",
    mode_shuffle: "隨機",
    mode_list_loop: "換歌",
    original_link: "原片連結",
    versions: "版本紀錄",
    select_song_prompt: "請選擇一首歌開始播放",
    focus_mode_btn: "開啟專注模式",
    focus_exit: "退出專注",
    focus_next: "切歌",
    focus_time_format: "zh-TW",
    focus_hint_ui: "移動游標顯示控制項",
    songs_authority_desc_prefix: "以下是本站已整理並公開的 {talent} 歌回紀錄，共",
    songs_authority_desc_suffix: "首。歌單由粉絲整理、經審核後公開，可能仍有缺漏或錯誤，歡迎回報。",
    songs_talent_empty: "這位藝人目前沒有已公開的歌回紀錄；收錄範圍請見上方說明。",
    about_title: "關於本站",
    about_subtitle: "CULUA 粉絲維護的非官方、非營利歌回資料庫。",
    about_intro_title: "找一首歌，或重聽一場歌回",
    about_intro_content_1: "記得歌名或原唱，可以搜尋歌曲，選一次演唱，直接從那一刻開始聽。只記得是哪一天的直播，也可以翻當天的歌單，照演唱順序找歌。",
    about_intro_content_2: "歌曲庫可依 CULUA、NEUN、MEDA 篩選。三人的收錄期間不同，查不到的歌也可能只是還沒整理到。演唱統計只計入本站已公開的紀錄。",
    about_source_title: "歌單從哪裡來",
    about_source_1: "維護者會參考官方 YouTube 直播和觀眾留言中的時間戳，核對歌名、原唱與演唱時間後再公開。新歌回可能要等一段時間才會出現在站上。",
    about_source_2: "三人的新聞、原創作品與活動時間軸取材自 RK Music 和官方發行頁。網站約每 30 分鐘在有人瀏覽時重新查詢，最新消息請以官方原文為準。",
    about_source_fans: "感謝早期在公開試算表逐場整理歌單的粉絲。本站沿用這些紀錄，持續補上新場次、修正舊歌單。這些歌單是粉絲整理的成果，不是官方資料。",
    about_source_3: "影片透過 YouTube 播放，無法在站內播放時可開啟原片。粉絲創作保留作者署名與 X 原帖連結。",
    about_source_link: "官方 YouTube 頻道",
    about_disclaimer_title: "聲明與勘誤",
    about_disclaimer_content: "本站由粉絲獨立維護，與三位藝人及 RK Music 無隸屬關係。音樂、影片、圖片與創作的權利歸各自的權利人所有。",
    about_corrections: "發現漏歌、歌名或時間有誤，歡迎附上直播連結、歌名與時間戳，方便我們核對。",
    about_report: "在 GitHub 回報",
    footer: "© 2026 CULUA DB | 非官方粉絲站",
    share_btn: "分享",
    share_modal_title: "分享這首神曲",
    share_card_desc: "我在聽這首神曲，你也來聽！",
    share_download: "下載推坑圖",
    share_downloading: "生成中...",
  },
  ja: {
    title: "Culua ソングリスト",
    loading: "読み込み中...",
    no_results: "該当する曲が見つかりません",
    search_approximate: "完全に一致する曲がないため、表記が近い曲を表示しています。",
    nav_home: "ホーム",
    card_versions: "バージョン",
    hero_play_now: "今すぐ再生",
    mode_version_loop: "同じ曲の別配信",
    mode_shuffle: "シャッフル",
    mode_list_loop: "次の曲",
    original_link: "元の動画",
    versions: "バージョン履歴",
    select_song_prompt: "曲を選択して再生を開始",
    focus_mode_btn: "作業用BGMモード",
    focus_exit: "終了",
    focus_next: "次へ",
    focus_time_format: "ja-JP",
    focus_hint_ui: "カーソルを動かしてコントロールを表示",
    songs_authority_desc_prefix: "本サイトで整理・公開している {talent} の歌枠記録は",
    songs_authority_desc_suffix: "曲です。セトリはファンが整理し、確認後に公開しています。漏れや誤りがあるかもしれません。お気づきの点はお知らせください。",
    songs_talent_empty: "このタレントの公開済みの歌枠記録はまだありません。収録範囲は上の説明をご覧ください。",
    about_title: "このサイトについて",
    about_subtitle: "CULUA のファンが運営する非公式・非営利の歌枠アーカイブです。",
    about_intro_title: "曲から探す、配信から聴き返す",
    about_intro_content_1: "曲名や原曲アーティストで検索して、聴きたい回を選ぶと、その曲の歌い出しから再生できます。配信日だけ覚えているときは、その日のセットリストを曲順にたどれます。",
    about_intro_content_2: "CULUA・NEUN・MEDA ごとに絞り込めます。収録期間はそれぞれ異なり、まだ記録できていない曲もあります。統計の対象は当サイトで公開中の記録のみです。",
    about_source_title: "セットリストができるまで",
    about_source_1: "公式 YouTube 配信や視聴者がコメントに残したタイムスタンプを参考に、管理者が曲名・原曲アーティスト・歌唱位置を確認してから公開します。配信から掲載まで時間がかかることがあります。",
    about_source_2: "3人のニュース、オリジナル作品、年表は RK Music や公式のリリース情報をもとにしています。約30分経過後のアクセス時に更新するため、最新情報は公式発表をご確認ください。",
    about_source_fans: "公開スプレッドシートに一枠ずつ記録を残してくださった皆さん、ありがとうございます。その記録を引き継ぎ、追加や修正を続けています。セットリストはファンがまとめたもので、公式データではありません。",
    about_source_3: "動画は YouTube の埋め込みプレーヤーで再生します。再生できない場合は元の動画を開けます。ファン作品には作者名と X の元投稿へのリンクを添えています。",
    about_source_link: "公式YouTubeチャンネル",
    about_disclaimer_title: "運営と訂正のご連絡",
    about_disclaimer_content: "当サイトはファンが独自に運営しており、3人のアーティストおよび RK Music とは関係ありません。楽曲、映像、画像、作品の権利は各権利者に帰属します。",
    about_corrections: "曲の抜けや表記、再生位置の誤りにお気づきの際は、配信の URL、曲名、タイムスタンプを添えてお知らせください。",
    about_report: "GitHub で報告する",
    footer: "© 2026 CULUA DB | 非公式ファンサイト",
    share_btn: "共有",
    share_modal_title: "この神曲を共有",
    share_card_desc: "この曲めっちゃいい！聴いてみて！",
    share_download: "画像を保存",
    share_downloading: "生成中...",
  },
  en: {
    title: "Culua Song List",
    loading: "Loading...",
    no_results: "No songs found",
    search_approximate: "No exact match. Showing songs with similar spelling.",
    nav_home: "Home",
    card_versions: "versions",
    hero_play_now: "Play Now",
    mode_version_loop: "Next Version",
    mode_shuffle: "Shuffle",
    mode_list_loop: "Next Song",
    original_link: "Original Video",
    versions: "Versions",
    select_song_prompt: "Select a song to start playback",
    focus_mode_btn: "Start Focus Mode",
    focus_exit: "Exit Focus",
    focus_next: "Next Song",
    focus_time_format: "en-US",
    focus_hint_ui: "Move cursor to show controls",
    songs_authority_desc_prefix: "This site has compiled and published",
    songs_authority_desc_suffix: "songs from {talent} streams. Setlists are compiled by fans and published after review; some may be missing or wrong. Please report anything you notice.",
    songs_talent_empty: "This talent has no published setlist records yet. See the scope above.",
    about_title: "About",
    about_subtitle: "An unofficial, non-commercial archive run by CULUA fans.",
    about_intro_title: "Find a song or revisit a stream",
    about_intro_content_1: "Search by title or original artist, then choose a performance to start listening where the song begins. If you only remember the date, open that stream’s setlist and browse the songs in order.",
    about_intro_content_2: "Filter by CULUA, NEUN or MEDA. The archive covers different periods for each singer, so a song may be missing even if they performed it. Statistics count only published entries.",
    about_source_title: "How we compile setlists",
    about_source_1: "We use official YouTube streams and timestamps left by viewers in the comments. We check titles, original artists and start times before publishing, so new streams may take time to appear.",
    about_source_2: "News, original releases and timeline entries for all three singers come from RK Music and official release pages. We check for updates on the first visit after about 30 minutes. Follow the source links for the latest announcements.",
    about_source_fans: "Thank you to the fans who documented each stream in a public spreadsheet. We continue to add performances and correct earlier entries. These fan-made setlists are not official data.",
    about_source_3: "Videos play through YouTube. If playback is unavailable here, you can open the original video. Fan works credit the creator and link to the original post on X.",
    about_source_link: "Official YouTube channel",
    about_disclaimer_title: "Independence and corrections",
    about_disclaimer_content: "Fans maintain this site independently of the three artists and RK Music. All music, videos, images and artwork belong to their respective rights holders.",
    about_corrections: "If a song is missing or a title or timestamp is wrong, please include the stream link, song title and timestamp so we can check it.",
    about_report: "Report an issue on GitHub",
    footer: "© 2026 CULUA DB | Fan-made Project",
    share_btn: "Share",
    share_modal_title: "Share this song",
    share_card_desc: "Listening to this masterpiece!",
    share_download: "Download Image",
    share_downloading: "Generating...",
  }
};
