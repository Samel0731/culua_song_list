# CULUA Song List

CULUA 的非官方、非營利歌回資料庫，提供歌曲搜尋、直播歌單、共用播放器，以及 CULUA／NEUN／MEDA 的官方消息與活動整理。

CULUA の非公式・非営利の歌枠アーカイブです。曲・配信のセットリストを検索できます。

An unofficial, non-commercial CULUA music archive with searchable songs and stream setlists. Interface languages: Traditional Chinese, Japanese and English.

[正式網站](https://culuasonglist.netlify.app) · [操作與維護](PRODUCT_SETUP.md) · [開發規範](AGENTS.md)

## 本機啟動與檢查

使用 Node.js 22+、npm。保留既有 `.env.local`；需要設定時參考 `.env.example`，不要覆蓋或提交金鑰。

```sh
npm ci
npm run dev
```

開啟 `http://localhost:3000`。`/admin/demo` 是假資料展示，可切換協作者／擁有者、重設及模擬儲存失敗情境；不會寫入正式資料。`/admin` 需要受邀 Google 帳號。

```sh
npm test
npm run lint
npx tsc --noEmit
npm run build
git diff --check
```

正式模式啟動後，以 `node scripts/verify-release.mjs http://localhost:3000` 檢查頁面、公開歌單、時間連結及匿名後台權限；部署後將網址換成正式站。手機 Codex Cloud 的環境與接手步驟見 [操作與維護](PRODUCT_SETUP.md#手機-codex-cloud-接手)。

若測試子程序遭 `EPERM` 阻擋，使用 `node --test --test-isolation=none tests/*.test.mjs`。正式預覽用 `npm run build` 後接 `npm start`。本機檢查不會部署。

Next.js 16.5.1 App Router、React 19.2.8、TypeScript strict、Tailwind 4、Supabase。開發與 build 使用 Webpack。

`ARCHIVE_DATA_SOURCE` 未設定時使用公開 Sheet；Supabase 模式需設定伺服器與公開金鑰。官方消息與策展按需快取 30 分鐘，歌單快取 1 小時（後台寫入與每日工作會立即更新）；每日 YouTube 工作是獨立排程。細節見維護文件。

## 為其他藝人架站（個人版，只用 Sheet）

個人版不需要 Supabase，也不需要後台。歌單直接從一份公開的 Google Sheet 讀取。

1. **建立 Sheet。** 在 Google Sheets 匯入 [`templates/sheet-template.csv`](templates/sheet-template.csv)，第一列的欄位名稱不要改。每一列填一首歌：
   - `日付`：直播日期，`2026-09-08` 或 `2026/9/8`。
   - `配信URL`：YouTube 直播網址，`watch?v=`、`youtu.be/`、`/live/` 都可以。填 `非公開` 的列不會顯示在網站上，但發佈後的 CSV 任何人都讀得到，不要在 Sheet 放任何不能公開的資料。
   - `タイムスタンプ`：開始唱的時間，`12:33` 或 `1:02:03`。
   - `曲名`、`アーティスト`：曲名與原唱，保留原文。
   - `配信タイトル`、`曲リンク`：可空白。`曲リンク` 只接受 `https://` 開頭的網址。
2. **發佈成 CSV。** 檔案 → 共用 → 發佈到網路，選該工作表與「逗號分隔值 (.csv)」。複製產生的網址，網址格式為 `https://docs.google.com/spreadsheets/d/e/…/pub?…output=csv`，其他格式的網址會被拒絕，歌單不會載入。
3. **修改 [`config/site.mjs`](config/site.mjs)。** 改 `name`、`url`（你的網站網址）、`sheetUrl`，以及 `talents`：只留一位藝人，刪除其餘項目（否則原站的 NEUN、MEDA 會出現在篩選、統計與頁尾），再填入名稱、讀音、連結與 `channelId`。`features` 三個選配功能都設為 `false`，因為它們依賴 RK Music 官方來源與原站內容。原站專屬的圖示、署名修正和內建歌單會依這些設定自動停用，不必手動刪檔。
4. **本機確認。** 執行 `npm ci`、`npm run build`、`npm start`，開 `http://localhost:3000` 檢查歌單。請用 `localhost`，不要用 `127.0.0.1`：YouTube 會拒絕部分直播存檔嵌入在 IP 位址網址上。
5. **部署。** 在 Netlify 匯入你 fork 的倉庫，Build command 用 `npm run build`。`netlify.toml` 只建置正式分支。環境變數全部留空，或只設 `ARCHIVE_DATA_SOURCE=sheet`。

GitHub Actions 的每日收錄工作只有設了 `ARCHIVE_ENABLED=true` 才會執行，而且需要 Supabase，個人版不要開啟。Netlify、GitHub 與 YouTube 的額度和費用依各服務方案計算，與本專案授權無關。

## 授權範圍

[MIT License](LICENSE) 只涵蓋本專案的原始碼。下列內容不在 MIT 授權範圍內，權利屬原作者與權利人，fork 時請移除或自行取得授權：

- 藝人名稱、頻道資料與連結（`config/site.mjs` 的 `talents`）。
- 歌詞：`modules/lyric-stage/scenes.ts` 中的歌詞與歌曲資訊。目前收錄 CULUA「同じ夜にいよう」（作詞・作曲・編曲：rinri，[官方 MV](https://www.youtube.com/watch?v=8nv2z9xC2CM)），權利屬作詞作曲者與藝人。本站不是權利人，也無權授權歌詞；歌詞只在歌詞舞台搭配官方 MV 非營利顯示。轉載或其他用途請自行向權利人取得許可。
- 原站歌單與署名資料：`data/songs/legacy-snapshot.json`、`modules/songs/songCredits.ts`，來自粉絲維護的 Sheet 與人工核對。
- 圖像：`public/stage/culua-logo.png`（粉絲標誌，作者尚未提供）、`public/icon-192x192.png`、`public/icon-512x512.png`。
- 透過 YouTube、RK Music、TuneCore／LinkCore 與 X 顯示的影片、縮圖、文章及作品。

## 內容來源與聲明

本站不是 CULUA 或經紀公司的官方網站，未獲官方背書。音樂、影片、圖片及創作權利屬原作者與權利人；保留原始來源及作者署名。

- [RK Music CULUA](https://rkmusic.jp/artist/284/)：人物資料以三語摘要呈現；消息與發行頁連回官方，不複製文章全文。
- [RK Music](https://rkmusic.jp/)、TuneCore／LinkCore 官方發行頁、CULUA 官方 YouTube 頻道 `UCn1Zf28m6WbhMDjMjdIjOIA`：發行、日期、原創 MV 與影片資訊。精選不是完整官方目錄。
- YouTube 縮圖隨對應影片顯示，使用官方 iframe API 播放，不抽取音訊、不下載重包裝官方美術。禁止嵌入時仍提供原片連結。
- 歌回資料來自既有粉絲維護 Sheet 與經審核的資料庫。歌曲保留原名、原唱及演唱時間；無法確認的資料不編造補齊。
- 粉絲作品使用經策展的 X 原帖嵌入、作者署名與原帖外連，不將圖片複製到專案。
- 首頁與分享圖使用程式繪製的文字和燈光；未將官方角色圖或標誌當成可任意使用素材。[RK Music 二次創作規範](https://rkmusic.jp/guideline/)於 2026-10-07 查閱，未據此宣稱所有官方美術可直接重用。

歡迎透過 issue／PR 回報錯誤。修改播放、資料來源或權限前，請閱讀開發規範並執行相應測試。
