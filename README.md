# CULUA Song List

[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)
[![Product checks](https://img.shields.io/github/actions/workflow/status/Samel0731/culua_song_list/checks.yml?branch=dev&label=checks)](https://github.com/Samel0731/culua_song_list/actions/workflows/checks.yml)

CULUA 的非官方、非營利歌回資料庫：搜尋唱過的歌、看每場直播的歌單，並從歌曲開始的那一秒播放。

CULUA の非公式・非営利の歌枠アーカイブです。歌った曲を検索したり、配信ごとのセットリストを見たりして、曲の始まりから再生できます。

An unofficial, non-commercial archive of CULUA's singing streams. Search every song CULUA has sung, browse each stream's setlist and play from the moment a song starts.

[正式網站](https://culuasonglist.netlify.app) · [操作與維護](PRODUCT_SETUP.md) · [開發規範](AGENTS.md)

## 功能

- 搜尋歌曲時，假名、全形半形、大小寫和常見的拼法差異都找得到；同名歌曲依原唱分頁。
- 直播歌單依場次瀏覽，點一首就從該時間點播放。
- 播放器在換頁時不會中斷，可以隨機、循環或跳下一首；影片禁止嵌入時提供原片連結。
- 統計頁列出各藝人唱過的歌、共同曲目與原唱歌手。
- 介面有繁體中文、日文、英文三種語言；曲名與歌手保留原文。
- RK Music 官方消息與時間軸、粉絲創作、歌詞舞台是選配功能，可以在設定中關閉。
- 選用的後台讓受邀成員用 Google 登入，審核每天從 YouTube 留言收錄的歌單，需要 Supabase。

## 快速開始

需要 Node.js 22 以上與 npm。

```sh
npm ci
npm run dev
```

開啟 `http://localhost:3000`。不設任何環境變數時，歌單讀取 [`config/site.mjs`](config/site.mjs) 中的公開 Google Sheet。

- `/admin/demo`：後台的假資料展示，可切換協作者和擁有者、模擬儲存失敗，不會寫入任何資料。
- `/admin`：需要 Supabase 設定和受邀的 Google 帳號。

需要連線設定時參考 `.env.example`，複製成 `.env.local` 再填。不要提交金鑰，也不要覆蓋既有的 `.env.local`。

## 為其他藝人架站（個人版，只用 Sheet）

個人版不需要 Supabase，也不需要後台，歌單直接從一份公開的 Google Sheet 讀取。

1. **建立 Sheet。** 在 Google Sheets 匯入 [`templates/sheet-template.csv`](templates/sheet-template.csv)，第一列的欄位名稱不要改。每一列填一首歌：

   | 欄位 | 必填 | 格式 |
   | --- | --- | --- |
   | `日付` | 是 | 直播日期，`2026-09-08` 或 `2026/9/8` |
   | `配信URL` | 是 | YouTube 網址，`watch?v=`、`youtu.be/`、`/live/` 都可以；填 `非公開` 的列不顯示 |
   | `タイムスタンプ` | 是 | 開始唱的時間，`12:33` 或 `1:02:03` |
   | `曲名`、`アーティスト` | 是 | 曲名與原唱，保留原文 |
   | `配信タイトル` | 否 | 直播標題，空白時用影片 ID |
   | `曲リンク` | 否 | 歌曲連結，只接受 `https://` |

   範例：

   ```csv
   日付,配信タイトル,配信URL,タイムスタンプ,曲名,アーティスト,曲リンク
   2026/9/8,歌枠,https://www.youtube.com/watch?v=GzB_HSosjw8,1:02:03,深海少女,ゆうゆ,
   ```

   發布後的 CSV 任何人都讀得到，`非公開` 只是不顯示在網站上。不要在 Sheet 放任何不能公開的資料。

2. **發布成 CSV。** 檔案 → 共用 → 發布到網路，選該工作表與「逗號分隔值 (.csv)」。網址必須是 `https://docs.google.com/spreadsheets/d/e/…/pub?…output=csv` 格式，其他格式會被拒絕，歌單不會載入。
3. **修改 [`config/site.mjs`](config/site.mjs)。**
   - `name`、`url`：你的網站名稱和網址。
   - `sheetUrl`：上一步的 CSV 網址。
   - `talents`：只留一位藝人，填入名稱、讀音、連結與 `channelId`。多留的藝人會出現在篩選、統計與頁尾。
   - `features`：三項都設為 `false`，它們依賴 RK Music 官方來源與原站內容。

   原站專屬的圖示、署名修正和內建歌單會依這些設定自動停用，不必手動刪檔。
4. **本機確認。** 執行 `npm ci`、`npm run build`、`npm start`，開 `http://localhost:3000` 檢查歌單和播放。請用 `localhost`，不要用 `127.0.0.1`：YouTube 會拒絕部分直播存檔嵌入在 IP 位址的網址上。
5. **部署。** 在 Netlify 匯入你 fork 的儲存庫，Build command 用 `npm run build`。`netlify.toml` 只建置正式分支。環境變數全部留空，或只設 `ARCHIVE_DATA_SOURCE=sheet`。

GitHub Actions 的每日收錄工作只有設了 `ARCHIVE_ENABLED=true` 才會執行，而且需要 Supabase，個人版不要開啟。Netlify、GitHub 與 YouTube 的額度和費用依各服務方案計算，與本專案授權無關。

## 資料與快取

| 資料 | 來源 | 更新 |
| --- | --- | --- |
| 歌單 | Google Sheet（預設），或設 `ARCHIVE_DATA_SOURCE=supabase` 改讀資料庫 | 快取 1 小時；後台寫入與每日工作會立即更新 |
| 官方消息、發行、策展 | RK Music、TuneCore／LinkCore、YouTube RSS、策展 Sheet | 有人瀏覽時，每 30 分鐘重新讀取 |
| 每日收錄 | GitHub Actions 讀 YouTube 留言，送進後台審核 | 每天 08:17（台灣時間），需設 `ARCHIVE_ENABLED=true` |

來源讀取失敗時保留上一次成功的資料；完全沒有可用資料時顯示讀取失敗，不會顯示成「沒有資料」。Supabase 模式、首次匯入與還原的步驟見 [操作與維護](PRODUCT_SETUP.md)。

## 開發

Next.js 16.5.1 App Router、React 19.2.8、TypeScript strict、Tailwind CSS 4，開發與建置使用 Webpack；後台使用 Supabase。

| 目錄 | 內容 |
| --- | --- |
| `app/` | 頁面、API 與介面元件 |
| `modules/` | 播放器、多語言、歌曲、統計、歌詞舞台、收錄與審核 |
| `data/` | 資料來源選擇、Sheet、Supabase 與快取 |
| `integrations/` | RK Music、TuneCore、YouTube 的請求與解析 |
| `config/site.mjs` | 網站、藝人與選配功能設定 |
| `supabase/migrations/` | 資料庫結構、權限與 RPC |

送出修改前執行完整檢查（測試、ESLint、TypeScript、建置、`git diff --check`）：

```sh
npm run check
```

測試子程序遭 `EPERM` 阻擋時，改用 `node --test --test-isolation=none tests/*.test.mjs`。

正式模式（`npm run build` 後 `npm start`）啟動後，用下列指令檢查頁面、公開歌單、時間連結及匿名後台權限。部署後把網址換成正式站。本機檢查不會部署。

```sh
node scripts/verify-site.mjs http://localhost:3000
node scripts/verify-release.mjs http://localhost:3000
```

修改播放、資料來源或權限前，請先讀 [開發規範](AGENTS.md)。手機 Codex Cloud 的接手步驟見 [操作與維護](PRODUCT_SETUP.md#手機-codex-cloud-接手)。

## 參與

歡迎用 issue 回報歌單錯誤或程式問題，也歡迎 PR。PR 請以 `dev` 為目標分支，並附上 `npm run check` 的結果。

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
- [RK Music](https://rkmusic.jp/)、TuneCore／LinkCore 官方發行頁、CULUA 官方 YouTube 頻道 `UCn1Zf28m6WbhMDjMjdIjOIA`：發行、日期、原創 MV 與影片資訊。網站上的作品是精選，不是完整的官方目錄。
- YouTube 縮圖隨對應影片顯示，使用官方 iframe API 播放，不抽取音訊，也不下載或重新包裝官方美術。禁止嵌入時仍提供原片連結。
- 歌回資料來自既有粉絲維護 Sheet 與經審核的資料庫。歌曲保留原名、原唱及演唱時間；無法確認的資料不編造補齊。
- 粉絲作品使用經策展的 X 原帖嵌入、作者署名與原帖外連，不將圖片複製到專案。
- 首頁與分享圖使用程式繪製的文字和燈光；未將官方角色圖或標誌當成可任意使用素材。[RK Music 二次創作規範](https://rkmusic.jp/guideline/)於 2026-10-07 查閱，未據此宣稱所有官方美術可直接重用。
