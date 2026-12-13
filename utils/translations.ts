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
    about_subtitle: "關於 CULUA 歌回資料庫",
    about_intro_title: "網站簡介",
    about_intro_content_1: "本網站是專為 <strong>VSinger CULUA</strong> 建立的非官方歌回資料庫。",
    about_intro_content_2: "歌回資料庫整理 CULUA 在 YouTube 直播中演唱的歌曲與翻唱。官方新聞、原創作品與活動時間軸另外涵蓋同期的 NEUN、MEDA；NEUN、MEDA 的歌單目前尚未收錄。",
    about_source_title: "資料來源",
    about_source_1: "歌回紀錄來自 <strong>CULUA 官方頻道</strong>的直播，由維護者整理並審核後才公開；新聞、作品與活動連結 RK Music 等官方來源原文。",
    about_source_2: "官方新聞與作品會快取，約 30 分鐘後有人瀏覽時才重新讀取，可能比官方公告晚一些；來源暫時無法讀取時會標示，不代表沒有資料。",
    about_source_fans: "早期歌單由粉絲在公開試算表中逐場整理，本站以這份紀錄為基礎繼續補充與審核。感謝每一位整理者；歌單是粉絲的成果，不是官方資料。",
    about_source_3: "影片播放使用 YouTube 官方嵌入播放器，可直接開啟官方原片。",
    about_source_link: "官方 YouTube 頻道",
    about_disclaimer_title: "免責聲明",
    about_disclaimer_content: "本網站為粉絲自行開發的非官方專案 (Fan-made Project)，與 CULUA 本人及其所屬營運單位無直接關聯。所有影音內容之版權歸原創作者及官方所有。如需聯絡開發者或回報問題，請透過 GitHub 或社群平台聯繫。",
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
    about_subtitle: "CULUA 歌枠データベースについて",
    about_intro_title: "サイト紹介",
    about_intro_content_1: "本サイトは <strong>VSinger CULUA</strong> のために作られた非公式歌枠データベースです。",
    about_intro_content_2: "歌枠アーカイブは CULUA の YouTube 配信で歌われた楽曲とカバーを整理しています。公式ニュース、オリジナル作品、タイムラインは同期の NEUN・MEDA も対象です。NEUN・MEDA のセトリはまだ収録していません。",
    about_source_title: "情報源",
    about_source_1: "歌枠の記録は <strong>CULUA 公式チャンネル</strong>の配信をもとに、管理者が整理・確認してから公開しています。ニュース、作品、イベントは RK Music などの公式記事へリンクします。",
    about_source_2: "公式ニュースと作品はキャッシュされ、約30分経過後のアクセス時に再取得するため、公式の発表より遅れることがあります。取得できない場合はその旨を表示し、情報がないという意味ではありません。",
    about_source_fans: "初期のセトリはファンが公開スプレッドシートに配信ごとにまとめたもので、本サイトはその記録をもとに追加・確認を続けています。まとめてくださった皆さんに感謝します。セトリはファンの成果であり、公式データではありません。",
    about_source_3: "動画再生にはYouTube公式の埋め込みプレーヤーを使用しており、公式の元動画にもアクセスできます。",
    about_source_link: "公式YouTubeチャンネル",
    about_disclaimer_title: "免責事項",
    about_disclaimer_content: "本サイトはファンによる非公式プロジェクト（Fan-made Project）であり、CULUA本人および所属運営元とは直接の関係はありません。すべての音声・映像コンテンツの著作権は原作者および公式に帰属します。開発者への連絡や問題の報告は、GitHubまたはSNSを通じてお願いします。",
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
    about_subtitle: "About CULUA Song Database",
    about_intro_title: "Introduction",
    about_intro_content_1: "This website is an unofficial song database dedicated to <strong>VSinger CULUA</strong>.",
    about_intro_content_2: "The song archive catalogs songs and covers CULUA has performed in YouTube streams. Official news, original music and the timeline also cover cohort members NEUN and MEDA; their setlists are not collected yet.",
    about_source_title: "Data Sources",
    about_source_1: "Performance records come from streams on the <strong>CULUA official channel</strong> and are published after maintainers review them. News, works and events link to the original official sources such as RK Music.",
    about_source_2: "Official news and works are cached and re-read on a visit after about 30 minutes, so they can lag behind official announcements. When a source cannot be read, the site says so; it does not mean nothing exists.",
    about_source_fans: "The early setlists were compiled stream by stream by fans in a public spreadsheet; this site builds on that record and keeps adding and reviewing. Thank you to everyone who compiled them. The setlists are fan work, not official data.",
    about_source_3: "Video playback uses the official YouTube embedded player, and links to the original videos are provided.",
    about_source_link: "Official YouTube channel",
    about_disclaimer_title: "Disclaimer",
    about_disclaimer_content: "This website is an unofficial fan-made project and is not directly affiliated with CULUA or her management. All copyright of audio and video content belongs to the original creators and officials. To contact the developer or report issues, please reach out via GitHub or social media.",
    footer: "© 2026 CULUA DB | Fan-made Project",
    share_btn: "Share",
    share_modal_title: "Share this song",
    share_card_desc: "Listening to this masterpiece!",
    share_download: "Download Image",
    share_downloading: "Generating...",
  }
};