# 歌單操作與維護

協作者先閱讀「整理一場直播」，擁有者另閱讀設定、備份及工作維護。本機介面更新與正式部署分開記錄；日期以前的外部觀察不代表目前帳戶狀態。

## 整理一場直播

1. 使用受邀的 Google 帳號進入 `/admin`。未受邀時請聯絡擁有者加入同一個 Google 驗證信箱；系統不自動寄邀請信。
2. 工作台打開就是「直播」總覽。點一場展開，或按「新增直播」填入網址、標題、日期與影片長度（可寫 1:30:00 或秒數）。儲存後新的一場會自動展開。直播基本資料可在前台顯示，歌曲需要另行發布。
3. 整理歌曲：在展開的那一場按「新增歌曲」，逐首填曲名、歌手、時間及演唱順序；也可用「從歌單圖片辨識歌曲」上傳來源圖片、辨識，再逐首校正。裁切與倍率在進階設定。OCR 不猜歌手或時間，也不自動發布。
4. 儲存候選表示待審，不表示公開。橘色的歌按「修正」補上欄位；核對後逐首發布，或勾選後批次發布。演唱順序已被使用時，在同一場的「已發布的歌」修改既有紀錄，或改用其他順序。
5. 發布後從儲存提示的連結前往 `/songs?view=streams` 查看該場歌單。前台可切換歷史場次、按演唱時間播放及重新整理清單；更新不應中斷播放。

新增正式歌曲只建立歌曲資料，不會自動建立直播演唱。修改已有公開演唱的曲名、歌手、直播資訊或演唱紀錄，儲存後會影響前台；不要將所有「儲存」理解為私人草稿。

工作台分三頁：「直播」處理所有歌單工作，「歌曲庫」改正式曲名、歌手與別名，「設定」放每日匯入、收錄對象、成員、匯出與備份、修改歷史及舊資料待補。

「直播」總覽每格代表一首歌，可切換待發布、還沒有歌、資料有缺（缺影片長度或掃描需要處理）與全部直播。一次展開一場；有未儲存的修改時，換場會先確認。可發布的歌曲可跨直播勾選，確認後每 50 首一次送出 `candidate_publish_batch`，每輪最多 500 首，協作者與擁有者都能使用；公開一律由人勾選並確認。

有歌手、時間與影片長度的候選分三級：

- 「可發布」：人工儲存或兩位留言者一致、影片說明欄的歌單，以及單一留言中曲名和歌手已在歌曲庫（含核准別名，只忽略全半形與前後空白）的歌。「選取可發布」只勾這一級。
- 「新歌」：單一留言中歌曲庫還沒有的歌。「歌曲庫沒有的新歌」把相同的曲名和歌手合成一列，勾一次選取目前清單中所有場次；發布時加入歌曲庫。
- 「建議先確認」：留有其他原因、開始時間與前後首或片尾相距不到 60 秒或順序不合、或歌曲庫有寫法相近的歌（大小寫、空白、標點、feat.、曲名與歌手對調）。相近的寫法不會自動合併；確定是同一首時，修正該筆或在歌曲庫核准別名。

分級只看資料是否完整合理，不代表與影片核對過；人工儲存、沒有留下原因的候選不再檢查時間間隔與相近寫法。整份留言時間偏移看不出來，大量發布前先抽查。缺資料、順序已被使用、同一順序有多筆候選的歌曲不能勾選，可在該列直接修正。同名重複候選不算未發布，列在該場的「重複或已排除的候選」。送出前重新完整讀取，已變動的略過；批次中有衝突或無法發布的歌由伺服器逐首略過並列出，其他失敗整批不寫入並停止，逾時的那一批以原識別碼確認或重試。讀取失敗時保留上次內容並標示可能過期。

總覽以完整取得的已儲存資料計算；掃描完成不證明歌單完整，查詢失敗不代表零問題。展開一場時會另外讀取該場的完整資料，讀完前不顯示已發布的歌。

有重複候選時，擁有者會在總覽看到整批處理的提示：只列出待審候選所在的演唱順序已有**同名**公開演唱者（曲名比對忽略空白與全半形），可預覽直播、順序、候選與既有演唱，確認後逐筆送出 `candidate_reject`。每筆有自己的識別碼並保留修改歷史，前台不變。他人已修改的那筆（409）略過並列出；其他失敗或逾時就停止，之後的不送出，逾時那筆照「結果待確認」以原識別碼確認或重試。順序已被使用但曲名不同的候選不會批次排除，需逐筆判斷。送出前會重新完整讀取一次，預覽後已變動的列略過；批次進行中他人才改動的既有演唱不會再檢查（伺服器端不驗證重複條件，需另寫 migration），被排除的候選可在編輯後重新送審。

三語切換沿用網站偏好，首次繁中；歌曲名稱、歌手、來源保留原文。切換語言不丟草稿，離開有修改的區域先確認。版本衝突保留原稿並比較目前版本，確認後再儲存；已刪除資料不能藉更新復活。

### 儲存或讀取失敗

- 「已儲存，清單更新失敗」：寫入已完成，核對儲存提示後重新讀取，勿重複新增。
- 「結果待確認」：請先確認操作結果。收據存在就定位該筆資料；尚無收據可能仍在執行。需要重試時使用原識別碼，勿換新 ID 重送。
- 公開歌單資料來源失敗：介面標示既有歌單，可能不是最新，且不包含尚無公開歌曲的直播。
- 「最新直播」按資料庫直播日期排序，不等同官方頻道最新直播；同日順序不代表實際直播先後。

## Live House（已移除）

2026-12-03 依站長要求移除 Live House：`/live-house` 改為轉到首頁，播放器拿掉 Live 演出模式（`liveSession`／`startLive`、片段終點輪詢）與只在 Live House 顯示的原片連結。舊場次只存在各自瀏覽器的 IndexedDB，網站不再讀取；需要時可從 git 歷史找回程式。下方「驗證與尚待完成」裡 2026-10-23 至 2026-10-31 的 Live House 紀錄保留為歷史，不代表目前功能。

## 歌詞舞台

`/stage/<曲名>` 是「言葉の雨」3D 舞台：站長填入的歌詞裡的字（`rainCharacters`，不含標點）像雨一樣落下，每句日文歌詞（`lyrics[].text`，超過 12 字分兩行，保留指定換行）在指定的那一秒（`lyrics[].seconds`）從雨中一字一字砸下來，段落名稱、歌名和歌手名都不寫在 3D 畫面裡；舞台上的歌名、歌手、播放按鈕文字和時間也只留給螢幕閱讀器（播放鍵只有圖示）。網站導覽列、播放器列，以及舞台下方的出處和免責聲明照規定保留。歌詞進場有五種方式輪流使用（`timeline.ts` 的 `entranceFor`）：從四周飛散聚合、從上方落下、從正前方放大收回、從側邊滑入、從下方翻起，相鄰兩句不會一樣；前兩種和翻起的字落定時有震動，放大和滑入只靜靜就位。依使用者回饋「圓圈只用在關鍵點」，字落定的火花圓圈和地上的衝擊波圓圈只出現在關鍵句（`keyLines`：每段第一句和唱到歌名的句子，共 8 句）和換段時，拍點不再放圓圈。下一句開始時換成該句。2026-12-02 依使用者回饋「背景不要一直閃」：拍點只做輕微脈動（每小節最明顯），降低每拍與每字落定對泛光、雷射、探照燈、色差的影響，換段時背景閃色也減半；正常播放換段時有閃光、衝擊波、鏡頭震動、色差、放射模糊和畫面撕裂，段落之間有光速線，雷射、地平線的雷射扇和探照燈跟著段落的能量擺動。主雷射依使用者回饋「不要一直在地上」改成每半段換一種陣型（`laserPatternAt`）：從地面、從天花板往下、從兩側斜向上交叉、環形隧道，換陣型時先淡出再淡入（使用者不喜歡水平雷射，已拿掉橫向光幕，兩側交叉也改成斜向上）；2026-12-02 依使用者目標「做成主題最符合這首歌的 AI 音樂 MV，地板不用積雪，布景可自行決定」，拿掉積雪、雪裡的字和極光，布景改成「同一個夜晚」：（1）地面是平靜的夜色水面（`Reflector` 自訂 shader），倒映同一片夜空，緩慢的波紋讓倒影晃動，水面有一條通往月亮的碎光路，天亮時轉成通往日出的暖色光路；關鍵句和換段時除了原本的衝擊波圓圈，水面也擴散一圈漣漪（同樣只在關鍵點）；「逆さまの街角」翻轉畫面時，倒影的世界變成正面。（2）對岸城市：一整排跟著鏡頭的遠景大樓，窗戶代表同一個夜晚還醒著的其他人，亮著的比例由 `litWindowsAt` 決定（場景資料 `windows` 的 `dawn`／`out` 是天亮熄燈的 MV 秒數）：開頭少少幾扇、整夜越來越多，唱到歌名「同じ夜にいよう。」（`titleLineSeconds`，1:40、3:35）時從中央往兩側一波亮起，3:42 起天亮熄燈，4:08 全暗。官方 MV 本身也是夜景窗戶和大月亮的畫面，這個方向和 MV 一致。（3）滿天星星和左側低空的月亮，天亮時月亮下沉、星星淡出。（4）每句歌詞後面有一層柔和的暗影，讓字壓在城市燈光和雷射上仍看得清楚。2026-12-03 依使用者回饋調整：窗戶改用真實燈色（暖黃燈泡、白色燈、日光燈、少數電視藍光），同一戶三扇窗一起亮滅、辦公大樓整層同色，不再混入段落顏色，窗格放大避免變成彩色雜點；月亮放大約一倍；日出不再從鏡頭前方的水面中央冒出，改在遠方地平線、城市天際線後面升起（低時深橘、升高轉金白，光暈沿地平線拉開，粉絲標誌剪影畫在城市前、在水面線切齊，遮住太陽下半），使用者確認要放在畫面中間，因此最後鏡頭轉向遠方地平線中央的日出，並稍微仰起讓地平線落到畫面中線以下，歌詞同時上移八分之一畫面（仍在安全範圍內），太陽和標誌出現在歌詞下方而不是壓在字後面。同日在本機 production server 的內建瀏覽器看 2:50、3:48–4:22（桌機）與 2:50、4:20（375×812 手機）的截圖確認，最後一版日出看 4:10、4:22（桌機）與 4:20（手機）。2026-12-03 Codex 交叉審查後修正兩個播放問題：網站播放器切到別的影片時，舞台停在原處，不再自己繼續跑歌詞；舞台播放官方 MV 時改用作品清單裡同一首作品的來源連結和影片網址，下一首和隨機播放會留在官方作品之間，不會跳到歌回翻唱（`tests/lyricStage.test.mjs` 有測試，拿掉修正時會失敗；停止跟隨的部分在 WebGL 裡，沒有自動測試，只看過程式）。原本地上的霓虹格線拿掉。2026-12-02 歌詞進場、子彈時間、噴柱（改成從水面噴起的水柱）和歌詞不裁切的規則照舊：（1）歌詞一律正對鏡頭、不跟著鏡頭翻轉或傾斜，大小用 `lyricBlock`／`lyricFit` 依實際字寬、行高和節拍造成的最窄視角算，保證寬度在畫面 80%、高度在 46% 內，`tests/lyricStage.test.mjs` 逐句檢查桌機、平板、手機舞台和窄長手機；（2）子彈時間：唱到歌名的 3.6 秒內，雨、字、水波、雷射和光速線幾乎停住，畫面轉成冷銀色，鏡頭繞著歌詞轉出去再回到原本路徑（`bulletTimeAt`；減少動態時不繞），城市的窗戶則在這時亮起。這些是 AI 依截圖判斷的設計，還沒有真人驗收。先前版本第一次子彈時間曾整個畫面變黑：原因是當時極光和雪地閃光的 shader 對略小於 0 的數字做 `pow()`，部分 Windows 顯示卡會算出 NaN，bloom 再把它擴散成全黑；測試會掃描兩個舞台檔的所有 shader `pow()`，底數必須夾在 0 以上（新的水面、城市、月亮和星星 shader 沒有用 `pow()`）。2026-12-02 改成夜色水面後，在本機 production server（`next start -p 3101`）的內建瀏覽器看 0:16、0:54、1:38–1:42（含子彈時間）、2:50、3:37、4:05，並在 375×812 手機視窗看 1:42、2:50：截圖沒有黑畫面、歌詞完整、主控台無錯誤；只測了這台電腦的顯示卡，其他 GPU 和實機手機尚未確認。「逆さまの街角」那段整個畫面翻轉 180 度；最後一段天色轉成黃昏紫，日出被 CULUA 粉絲標誌的深色剪影從下方升起遮住一半（2026-12-02 依站長要求取代原本的手），雨往上升。標誌圖由站長在對話中提供，去背後存成 `public/stage/culua-fan-logo.png`（261×101，白色加透明背景，舞台再染成深色）；標誌作者尚未提供，舞台出處還沒有標誌的署名。系統設定「減少動態」時不翻轉、不撕裂，晃動和模糊大幅減弱。頁面只放舞台，沒有段落清單或說明文字。不需登入，設定為 noindex。目前只有 CULUA「同じ夜にいよう」（作詞・作曲・編曲：rinri，官方 MV `8nv2z9xC2CM`）。歌曲頁有「進入歌詞舞台」連結。2026-12-02 依使用者從兩個初版中選定「言葉の雨」，並依回饋調暗文字、拿掉「夜」「朝」兩個大字。

- **跟 MV 同步：** 舞台本身沒有聲音。按「和官方 MV 一起播放」會在網站播放器從舞台目前的秒數播官方 MV；只要網站播放器正在播這首歌的官方 MV，舞台就跟著它的時間走（`PlayerContext` 的 `readPlayback`／`seekPlayback`，由 `RightPanel` 在 YouTube 播放器就緒時登記），拖曳舞台時間軸也會讓 MV 跳到同一秒。播放器被換掉或銷毀時視為沒有在播。系統設定「減少動態」時鏡頭晃動和閃光會大幅減弱。不能用 WebGL 2 的裝置只顯示說明和「官方 MV ▶」按鈕。
- **場景資料：** 寫在 `modules/lyric-stage/scenes.ts`。`caption` 是我們自己寫的意象描述，不是歌詞翻譯，只用在螢幕閱讀器的說明。
  - 歌詞一律用日文原文：`lyrics` 由站長提供原文與開始秒數，不管介面語言都原樣顯示，不翻譯。2026-12-02 依站長本次提供的完整原文和時間，改用 `lyrics` 保存 51 句，取代原先每段一句的設定。`tests/lyricStage.test.mjs` 檢查所有時間點的前後邊界與倒退跳轉。
  - `mvSeconds` 填官方 MV 的秒數。六段都填、而且依序遞增時，段落時間就改用這些秒數（`modules/lyric-stage/timeline.ts`）；否則平均分配。
  - `bpm` 和 `beatOffsetSeconds`（第一個強拍在 MV 的秒數）填了以後，舞台會每拍震一下、每小節放一圈衝擊波；`bpm` 是 `null` 時只跟段落起伏。不要用猜的。
  - 2026-12-02 站長提供：Chordify 對官方 MV 的分析約 150 BPM（每拍 0.4 秒）；站長另量 Apple Music 30 秒試聽，有 0.4 秒拍點，也有更明顯的 0.8 秒脈動（照重拍算是 75 BPM）。填 `bpm: 150`，每 4 拍（1.6 秒）一圈衝擊波剛好落在兩個 0.8 秒脈動上。`beatOffsetSeconds` 尚未校準，暫為 0，所以震動的拍速對、但拍點位置可能和 MV 錯開最多半拍（0.2 秒）；校準前不要當成已對拍。
  - `lyrics[].seconds` 同時控制逐句切換和衝擊波，不另外維護 `lineCues`；拖曳時間軸會直接顯示對應句子，暫停時顯示完整文字。前奏與歌曲結束不顯示句子。只有目前一句配置字形資源，換句釋放上一句，避免整首一起配置。
  - 2026-12-02 站長提供的 51 個開始時間已放進 `lyrics`，最後兩句為 3:59 和 4:01。六段 `mvSeconds`（14、76、91、116、145、219）只控制場景，不再限制歌詞切換。
- **新增一首歌：** 在 `lyricScenes` 加一筆，`officialVideoUrl` 必須是官方 MV；`motif` 只能用現有六種（箱子、溫度計、倒掛路燈、拼圖、門、日出），道具在 `modules/lyric-stage/motifs.ts`，舞台在 `modules/lyric-stage/wordRain.ts`。
- **2026-12-02 完整逐句歌詞驗證（Codex 本機自動檢查）：** 114 項測試、lint、TypeScript、正式建置及 `git diff --check` 通過。增量建置曾再次遇到既有 Webpack 快取錯誤，清除 `.next/cache/webpack` 後重新建置成功，未宣稱已修復快取根因。`npm run verify:ui -- lyric-stage --base http://localhost:3102` 及 `--mobile` 都通過，報告分別在 `artifacts/verify/lyrics-desktop/`、`artifacts/verify/lyrics-mobile/`；已查看 1:20、1:31、4:01 截圖，確認歌詞完整可讀。檢查涵蓋一秒短句、指定換行、3:59／4:01、倒退跳轉與播放按鈕；未以這次自動檢查宣稱已實際聆聽整首 MV。拖曳跨段不觸發閃光。未部署。
- **2026-12-02 驗證紀錄（Claude 本機自動檢查，不是使用者實測）：**
  - 依使用者「再狂野一點、文字用歌詞」加強之後：見本節最後一條。
  - 換成「言葉の雨」之後：`npm run check`（測試、lint、`tsc`、建置、`git diff --check`）結束代碼 0。建置時 webpack 快取多次在雜湊階段丟出 `Cannot read properties of undefined (reading 'length')`，刪掉 `.next/cache/webpack` 後重建成功；原因沒有查明。
  - 用 `next start -p 3101` 跑 `drive.mjs lyric-stage`，桌機和 `--mobile` 都 PASS，截圖看過。無頭瀏覽器裡 YouTube 沒有真的開始播，所以自動檢查只證明按鈕會呼叫網站播放器。
  - 在 Claude 的內建瀏覽器（1280×800）手動按播放：官方 MV 在網站播放器播放，舞台時間跟著走；拖到 1:28 和 3:42、4:12 時 MV 也跳到同一秒，第三段（倒掛路燈）、最後一段（日出和手）都有畫出來。改版中曾出現整個畫面全黑（探照燈 shader 的 `pow(0, …)` 在部分 GPU 產生 NaN，被 bloom 擴散），已加上下限修正並重新確認。
  - 當時段落時間、BPM 和歌詞短句都還沒填。
  - 站長要求整首歌詞照時間顯示；初版只放站長選的 6 句，其他句只存開始秒數；本次依站長明確提供的完整歌詞與時間改為 51 句逐句顯示。
  - 填入站長的歌詞和秒數之後（舞台不再顯示段落名稱）：`npm run check` 結束代碼 0；`drive.mjs lyric-stage` 桌機和 `--mobile` 都 PASS。內建瀏覽器實際跟著 MV 播：第一句在 0:26 落下、最後一句在 3:45 落下，跟 MV 唱到的位置一致；沒有標點的長句改成在助詞後斷行，避免把一個詞切成兩半。
  - 加強版：暫時在第二段填入自創假名（不是歌詞）建置一次，在內建瀏覽器確認 21 字的句子分成兩行、字落定時有火花、顛倒段落畫面翻轉、段落之間的光速線；之後已移除，`quote` 仍全部是空的。段落之間的雷射一度接近整片粉紅，已調低亮度。之後重新跑的檢查見下一條。

## 擁有者設定

本機使用 `.env.example` 作變數參考，保留既有 `.env.local`。Next.js 自動載入本機設定；獨立 Node 腳本需由安全環境注入或使用 `--env-file=.env.local`。不得將金鑰、備份或私人操作資料提交 Git。

| 變數 | 用途 |
| --- | --- |
| NEXT_PUBLIC_SITE_URL | 網站及 OAuth 返回 origin；本機預設 http://localhost:3000 |
| NEXT_PUBLIC_SUPABASE_URL、NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY | 瀏覽器與成員 client；公開快照讀取 |
| SUPABASE_SERVICE_ROLE_KEY | 僅伺服器／worker；含最小公開直播投影，不得送到瀏覽器 |
| ARCHIVE_DATA_SOURCE | sheet 或 supabase；未設定時為 sheet |
| ARCHIVE_BACKUP_KEY | 64 位十六進位備份金鑰；另存安全保管位置 |
| ARCHIVE_REVALIDATE_SECRET | worker 更新網站快取的 server-only bearer secret |
| YOUTUBE_API_KEY | 官方頻道掃描；key 限制為 YouTube Data API v3。各歌手的頻道存在 `archive_talents`，不再使用 YOUTUBE_CHANNEL_ID |
| ARCHIVE_SITE_URL | worker 即時更新快取的部署 origin |
| FANART_SHEET_CSV_URL、FEATURED_WORKS_SHEET_CSV_URL | 選填的公開策展 CSV；空白時停用來源 |

新 Supabase 專案才按本地 migration 檔名順序建立，開啟 Google provider、設定 callback，再以經授權的 Google 信箱建立唯一 owner。既有專案已完成 owner 與 migrations，不重播、不重新首次匯入。遠端前九筆 migration 的版本號與本機檔名全部不同（早期 worker migration 也拆成兩筆），因此**不得使用 `supabase db push`**：它只比對版本號，會把早已套用的舊 migration 全部重播。新增 migration 時：在 Supabase SQL Editor 只執行該檔，頭尾以 `begin;`／`commit;` 包住；若 migration 會比對既有函式原文，比對前先去掉 `
`（Windows 工作區 `core.autocrlf=true` 與 SQL Editor 都可能帶入 CRLF，跨行原文會對不上）。成功後以 `supabase migration repair <版本> --status applied --remote` 記錄，再用 `supabase migration list --remote` 核對。Supabase CLI 3.x 預設連本機資料庫，查正式專案必須加 `--remote`。

目前專案 `culua-song-list`／`akmktondfagxhsksnsbz` 位於 Tokyo。Google authorized redirect URI 為 `https://akmktondfagxhsksnsbz.supabase.co/auth/v1/callback`；Supabase redirect allowlist 包含 `http://localhost:3000/auth/callback` 與 `https://culuasonglist.netlify.app/auth/callback`。非預設連接埠需同步配置，勿用正式 origin 測本機登入。

登入只索取基本 Google 身分 scopes。擁有者從「設定 → 成員」加入協作者信箱，首次登入綁定經驗證 UUID；撤銷後私有讀寫重新查驗資格。私人圖片短效網址最長 60 秒失效。未受邀帳號不能因為已通過 Google 登入而取得權限。

### 匯入、排程與成本

首次匯入限空演唱資料庫：取得 CSV → 預覽及修正錯誤 → 比對數量、影片 ID、時間與曲名／歌手 → digest 確認後交易匯入 → 備份並驗證前台，再切換資料來源。無效／非公開舊列保留待補，不編造時間。

每日工作在 00:17 UTC／08:17 台灣執行，受 GitHub `ARCHIVE_ENABLED=true` 控制；所需 secrets 見 `.github/workflows/archive-sync.yml`。七天試運轉需七個實際成功工作與人工檢查，之後仍需 owner 決定才啟用自動發布。系統要求完整掃描、核准曲名／歌手或別名、兩位不同作者、順序／數量一致、時間差不超過三秒及已知片長。OCR、衝突與未知拼寫留待審。

「設定 → 每日匯入」依資料庫保留的最近 30 天工作紀錄，顯示最後成功時間；超過 48 小時沒有完全成功時醒目提醒。手動新增的其他頻道直播、已刪除或非直播影片，worker 會停止該場重試並列入提醒，不再讓整個每日工作失敗；這類直播請人工整理歌單，需要時按「重新排入留言掃描」。

### 收錄 NEUN／MEDA

worker 只掃描 `archive_talents` 中已開始收錄的歌手頻道；CULUA 保留既有的啟用時間與匯入的歷史資料，NEUN、MEDA 預設尚未收錄。歌枠判斷依 `utils/archive/talentRules.mjs`：CULUA、MEDA 標題含「歌枠」，NEUN 標題含 `SINGING`、「歌枠」或 `karaoke`（不分大小寫；涵蓋 2024–2026 年的各種舊標題），且須為已結束直播、片長至少 20 分鐘（排除 Shorts 與首播翻唱）。

1. `20261202000000_archive_talents.sql` 已於 2026-12-03 由 owner 套用到正式專案並記入遠端歷史（見下方同日紀錄）；它必須在部署依賴它的程式之前套用。
2. 部署包含本變更的版本後（前台已能依藝人顯示），由 owner 在「設定 → 收錄對象」按「從現在開始收錄」。只收這之後的新歌枠，不補收過去直播；前台以已公開歌單的最早與最新日期說明範圍。目前不能停用，需停用時再新增 migration。
3. 隔天 `gh run list --workflow archive-sync.yml` 確認成功，工作 details 的 `discoveredBy` 顯示各歌手發現數。候選照常人工審核；MEDA 約每天 1–2 場，審核量會增加。

#### 補抓過去直播（NEUN、MEDA）

`scripts/archive-backfill.mjs` 只用官方 YouTube Data API 的文字資料，不下載影音、不使用帳號或 cookies。歌單依序取自：說明欄的編號歌單（至少兩首，不再讀留言）→ 留言（約 1,000 則內，只取歌曲最多的一則，不混合不同人的留言；有標歌手的歌單會略過沒有歌手的聊天時間點）→ 都沒有就留空，由人手動填。所有歌曲都是待審，永不自動發布。

- 預覽：`node scripts/archive-backfill.mjs <neun|meda> <起始日> --preview` 只需 `YOUTUBE_API_KEY`，不連資料庫，結果寫到 `artifacts/backfill/`；它不知道 `activation_at`，所以會多算啟用後的直播。
- 寫入：拿掉 `--preview`，另需 Supabase 伺服器金鑰。寫入前先確認當天加密備份存在。金鑰只在 GitHub Secrets，因此以臨時分支的 workflow 執行，不從 owner 的網路連 YouTube。
- 每次最多 500 單位配額；YouTube 回報配額或限流時，最多短暫重試兩次就停止整輪（結束代碼 2），隔天重跑會接續未完成的場次。已存在的直播不更動，重跑是安全的。
- 上限是該歌手的 `activation_at`，之後的直播由每日 worker 收錄。worker 不會重掃補抓的直播（14 天內的除外），除非有人在後台要求重掃。只用說明欄的場次沒有掃過留言，要用本機影音分析前須先在後台要求重掃。
- `failedTitleRule` 是長度足夠但標題不符歌枠規則的直播存檔，需人工判斷。

補抓的直播以 `listed=false` 寫入：`dev` 的前台在它有已發布歌曲之前不列出；2026-12-13 的正式站（`d5681a7`）不認得這個欄位，會列出歌數為 0 的舊直播。`listed` 為 NULL（舊備份還原）視為公開。

後台「還沒有歌」會列出已查過但沒有歌單的補抓直播。「補抓直播」一行只計算 `listed=false` 的直播：等待留言掃描、留言已關閉、已停止（掃描錯誤），「共」為全部補抓直播。

#### 歌單在需要時才載入（2026-12-13 已上線）

- `app/layout.tsx` 不再帶歌單。歌曲、場次、統計、原唱歌手與專注頁，或播放器需要上一首／下一首時，才從 `/api/archive/songs` 載入一次，由 `modules/songs/songLibrary.ts` 保存並共用；超過 300 秒後再進入這些頁面會更新一次，更新失敗保留原清單。第一次載入失敗會顯示三語訊息與重試，播放器保留目前歌曲，重試後完成剛才的切歌。官方 MV 的佇列與單曲版本循環不需要歌單。
- 每場的標題、日期、影片 ID 與歌手只送一次，歌曲只記場次索引與秒數（`utils/archive/packedSongs.ts`）；自訂連結與不同的原唱歌手另外保留。`/api/archive/streams` 只剩 `?video=` 查單場（下次發布後移除，單場歌單改由同一份資料產生）。發布時仍開著的舊分頁若進入「場次」會看到讀取失敗，重新載入頁面即可，播放不中斷。
- `/songs` 的伺服器輸出保留歌曲索引、前 20 首與結構化資料。`/songs/[name]` 與 sitemap 不變。
- `/api/admin/quality` 改用陣列格式（`packQuality`／`unpackQuality`），不含逐筆問題清單；數量、重複候選與所有待審歌曲完整保留，回應不完整時後台顯示讀取失敗，不會顯示為零。

在發布到正式站之前，每次最多發布約 500 首，之後執行 `node scripts/verify-capacity.mjs`（唯讀）；任一頁解壓後超過 3 MB 或讀到備援資料就會失敗，不得繼續發布。需要退回時，在後台取消該演唱的「公開此紀錄」。

#### 整批發布補抓的歌（2026-12-13 已上線）

1. 先備份，再於正式資料庫套用 `20261213000000_publish_batch.sql`，然後才部署依賴它的後台；順序相反時批次發布會顯示錯誤，不會寫入。它新增 `candidate_publish_batch`（一批一個交易、一次公開快照、一張收據），並讓單筆與批次發布都沿用歌曲庫已有的歌或核准別名，不再因全半形差異建立重複歌曲。
2. 從 MEDA、NEUN 的留言歌單各抽約 10 場，每場點開 2–3 首核對時間，確認沒有整份偏移。
3. 先發布「可發布」，再處理新歌。新歌進入歌曲庫後，其他場次的同一首會變成「可發布」。每輪後執行 `verify-capacity.mjs`。

每批的收據（`archive_requests`）記有已發布與略過的候選；目前沒有整批取消公開的按鈕，需在該場逐首取消「公開此紀錄」。正式資料量下的批次耗時尚未量測。

#### 合併重複歌曲與修正公開歌名（2026-12-13 已上線）

- 在後台把歌曲改成已存在的曲名與歌手時，會先詢問，再把演唱、候選與別名移到既有歌曲，舊網址導向它。每筆被移動的演唱都有修改歷史，但沒有一鍵還原。
- 順序：先備份 → `20261213000000_publish_batch.sql` → `20261213010000_song_merge.sql` → `20261213020000_backup_timeout.sql` → 部署後台。
- 2026-12-13 大量發布後，`archive_export_backup` 超過預設時限而失敗（Actions 49092338545），每日備份會受同樣影響；`20261213020000` 把時限放寬到 50 秒。發布前的備份改以分頁唯讀取得：Actions 49092540562 的 artifact，2,882 首、13,880 筆演唱，約 12-20 到期。
- 留言中的 `~ 0:04:34`、`#01`、`├01🎶` 與開頭表情符號不再成為曲名。已公開的 175 首（176 筆演唱）由一次性的 `artifacts/song-name-fix/fix.sql` 修正，調性標記如 `(+6)` 一併去掉，其中 147 首併入其他歌曲；它需要上述 migration。2026-12-13 以當天的公開資料在 PGlite 執行：演唱數與開始時間不變，重跑不再改動。同日經站長同意在正式資料庫執行：歌曲 2,882 → 2,734 首，13,880 筆演唱的影片、順序、開始時間與公開狀態的雜湊前後相同，保留 175 個舊名稱轉址；執行前的資料與備份 49093322136 筆數相同。
- 2026-12-13 在獨立副本安裝 Next.js 16.5.1 後，`npm run check` 通過（206 項測試），本機正式版 12 項 `verify:ui` 通過。Netlify 上尚未驗證。
- 2026-12-13 正式發布（PR #25，`bccf3ca`）：`publish_batch` 先前已由站長套用，函式內容與本機逐一相符；當天再套用 `song_merge` 與 `backup_timeout`，三筆都記入遠端歷史。前後都是 2,882 首、13,880 筆演唱。之後原本的備份指令成功（Actions 49093322136），但整個步驟約 51 秒，資料庫內約 30 秒，多數花在 25,226 筆修改歷史；因此改為分批讀取，見「備份與還原」。
- 正式站唯讀檢查：`verify-capacity`、`verify-site`、`verify-release` 通過；`/songs` 由 6.14 MB 降為 1.02 MB；超過一小時的開始時間顯示為 `1:16:33`。
- Netlify 會在新部署的 `<head>` 插入換行與註解。`app/layout.tsx` 原本自己寫 `<head>`，React 因此報錯 418 並重畫整頁，重畫前的點擊會遺失；JSON-LD 已移到 `<body>`。本機以相同內容重現並確認修正，正式站尚未發布這項修正。
- 歌單快取改為 1 小時；後台寫入與每日 worker 仍會立即更新。直接執行 SQL 不會通知網站，最多 1 小時後才顯示。
- 不要在每日 worker（台灣 08:17）或補抓執行時合併：它們啟動時已讀入歌曲庫，碰到剛被合併的歌曲時，該場的候選會寫入失敗，需重掃。還原合併前的演唱修訂也會被拒絕，資料不變。

#### 本機影音分析（結束時間，僅供審核）

`scripts/analysis/analyze.py` 只在 owner 的電腦執行（RTX 3060 等 CUDA 顯示卡）：下載補抓直播的音訊與 ≤720p 畫面、找出唱歌區段、只轉錄每首歌開始前（上一首結束後、最多 90 秒）的口白並辨識畫面文字，寫出 `artifacts/stream-analysis/results/<id>.json`。媒體只在 `work/<id>/` 暫存並於每部結束時刪除；保留的只有結果 JSON 與資料庫中的 `media` 證據。機器結果只建立待審候選，永不自動發布。前一段的口白或畫面文字中出現過的歌名一律略過（畫面與口白常仍是剛唱完的那首），畫面文字讀到的歌名若已分給同一場較早的段落也略過（直播畫面的 Set List 會持續列出唱過的歌）；同一場真的重唱時，只有口白且前一段未提到該曲才能讓第二次得到同名，否則交由人工審查。結果檔記錄轉錄範圍與畫面解析度（`tool.capture`），改動後必須重新校準才能 `submit`；選歌名的規則改動時遞增 `utils/archive/analysis.mjs` 的 `CANDIDATE_RULES`，舊的校準報告即不再放行。唱歌區段的判定：每秒 Music 或 Singing ≥ 0.5 算音樂，但 Speech ≥ 0.5 且沒有 Singing 的秒數不算（談話墊 BGM）；8 秒內的空檔補起，短於 90 秒的區段捨去。結果檔另存每秒的 PANNs Music／Singing／Speech 分數（`scores`），供校準時離線試不同判斷規則而不必重新下載；`submit` 不會把這些分數送進資料庫。

影片說明欄有編號歌單時（MEDA 的「00:02:51 01. 曲名／歌手」），`submit` 改以說明欄為曲名與開始時間的主要來源：只取有編號的行（`parseDescriptionSetlist`），オープニングトーク、アナウンス、声入り、START 等沒有編號的行不算歌，位置因此不會錯開；留言仍用原本的 `parseSetlist`。結束時間取自配對的機器區段（不超過下一首開始），機器分析只做交叉檢查：說明欄的歌找不到區段、開始時間相差超過 3 秒、或有區段不在說明欄（標在前一首；第一首之前的區段標在第一首），都附上原因；全部仍是待審候選，永不自動發布。說明欄可能在直播後被修改，`analyze.py` 在下載時一併記錄說明欄全文與讀取時間（`description.read_at`），存於 `media` 證據。說明欄時間超過影片長度時 `submit` 拒絕該部，需人工檢查。校準只量測機器分段與機器猜的曲名，不量測說明欄曲名（由頻道撰寫）；加入說明欄規則時 `CANDIDATE_RULES` 已遞增，須重新 `calibrate` 才能 `submit`。後台「採用結束時間」也不會超過同一場下一首（未排除）候選的開始時間，因為一個機器區段可能橫跨兩首。

一次性安裝（Windows，安裝前先確認版本，結果記到下方驗證紀錄）：

```powershell
winget install Gyan.FFmpeg
py -3.11 -m venv .venv-analysis
.venv-analysis\Scripts\pip install -r scripts/analysis/requirements.txt
.venv-analysis\Scripts\python -c "import torch;print(torch.cuda.is_available())"
```

校準由資料庫讀取已公開的歌單。`requirements.txt` 的版本為 2026-12-05 當日最新版（torch 取 cu124 索引）。yt-dlp 讀取 YouTube 需要 JavaScript runtime；`analyze.py` 使用專案已要求的 Node.js 22+，不需安裝 Deno。ffmpeg 安裝後需開新的終端機才會在 PATH 上。第一次執行會下載 PANNs 模型（約 330 MB，`~/panns_data`）與 Whisper large-v3（約 3 GB，`~/.cache/huggingface`）；Windows 未開開發人員模式時 Hugging Face 會警告無法使用 symlink，不影響執行。

執行順序：

1. 套用 `20261206000000_stream_analysis.sql`，以 `select segments from archive_evidence limit 1` 確認成功後才併入 `dev`；新版後台總覽會讀取 `end_seconds`，欄位不存在時讀取失敗。
2. 先寫好 `artifacts/stream-analysis/calibration/thresholds.json`，例如 `{"min_starts_within_3s":0.9,"max_median_start_error":2,"end_tolerance_seconds":5,"min_ends_within_tolerance":0.8,"min_title_hit_rate":0.7,"max_wrong_title_rate":0.05}`（六項皆必填，缺一項即不通過；沒有人工結束時間時結束時間一項也不通過）；需要結束時間驗證時，在 `calibration/end-times.csv`（`video_id,position,end`，`end` 為 `h:mm:ss`）記錄人工量測值。
3. 分析校準用 CULUA 直播與 `npm run archive:analysis -- queue meda --validate` 列出的 3–5 部 MEDA 驗證直播，再執行 `npm run archive:analysis -- calibrate --calibration <id>... --validation <id>...`，閱讀 `calibration/report.json`。兩組都通過才可送出。
4. 等「補抓直播」一行的留言掃描完成；第一次 `submit` 當天另行合併 PR C（`llms.txt` 第 12 行）。
5. `npm run archive:analysis -- queue meda` → `.venv-analysis\Scripts\python scripts/analysis/analyze.py <ids>` → `npm run archive:analysis -- submit <ids>`（或 `--all`）。
6. 在後台審核：先「採用結束時間」，再發布。

`submit` 只接受留言已掃完（含已達 1000 則或留言關閉）、14 天前且為補抓（`listed=false`）的直播；已有留言、編輯或圖片歌單時只保存證據。尚未審核的機器候選重跑會整組取代；任一筆被人處理後重跑會被拒絕（PT409），不寫入任何資料。逾時時結果不明，直接重跑即可。

錯誤與停止規則（`analyze.py` 結束代碼）：0 全部完成；1 至少一部失敗（其他照常執行，下次再試）；2 疑似被 YouTube 限流（429、機器人驗證或同一輪第二部 403），寫入 `state.json` 並停到隔天（台灣時間）；3 `state.json` 尚未到可執行日；4 yt-dlp 超過 60 天未更新；5 缺 ffmpeg、CUDA 或套件。第一次 403 只略過該部；會員限定、年齡限制、私人、已移除與地區限制寫成 `unavailable` 後不再排入，要重試請手動刪除該結果檔。

下載 YouTube 影片違反其服務條款，即使檔案用後即刪。owner 接受這項風險：僅限本機、非商業、不使用 cookies 或登入。

Python 測試：`py -3.11 -m unittest scripts/analysis/test_segments.py`。

預算目標 NT$0、每月上限 NT$100。每月核對 Supabase DB／Storage／egress、Netlify 及 Actions／artifact 用量；接近額度先減少或停用工作，不自動升級或加值，不啟用付費 AI OCR／X API。

```sh
node --env-file=.env.local scripts/archive-sync.mjs
```

上列指令會寫入資料庫，不是唯讀測試。`scripts/archive-snapshot.mjs` 會更新 bundled snapshot，也需刻意執行。

## 備份與還原

後台完整備份／還原限 owner。下載目前加密備份 → 選擇舊備份 → 預覽數量 → 確認還原。預覽後有其他修改會拒絕還原。加密為 AES-256-GCM，包含私人圖片；遺失當時金鑰即無法解密。

備份不是 Supabase 整站 dump：Auth、成員權限與工作狀態不覆蓋；現有修訂保留，還原會新增歷史並重設自動發布試運轉。僅支援同專案；跨專案需另處理 Auth ID 對應。每日 artifact 保留七天；原始 API 留言／作者 ID／留言 URL 不收入備份，主資料庫依既有保留規則清理。

備份逐表分批讀取（每批最多 1,000 筆），不再呼叫 `archive_export_backup`，因此不受 50 秒時限影響，也不需要 migration。讀取期間有修改，或資料彼此對不上時會重讀，最多五次後以錯誤結束。解壓後超過 100 MB 會拒絕產生備份，因為還原也讀不了。

2026-12-13 以臨時分支在 Actions 唯讀試跑正式資料（49097707899、49098256008）：9 張表與原匯出函式逐筆相同，共 25,550 筆修改歷史、JSON 26 MB；分批約 21–26 秒，原函式約 47 秒。以相近筆數的合成資料在 PGlite 還原約 2 秒；未在正式資料庫還原。2026-12-13 以 `[skip netlify]` 合併到 `main`（PR #26，`eb7a133`）：每日備份與抓取規則從下一次排程起生效，網站仍是 `bccf3ca`，待 Netlify 額度重置後再發布。

本機新版後台還原上傳最多 4 MB。[Netlify 官方文件](https://docs.netlify.com/build/functions/configuration/)列出的緩衝請求上限為 6 MB，二進位檔經 Base64 編碼後可上傳約 4.5 MB。2026-12-13 的備份約 4.2 MB，超過新版後台限制，請用下方 CLI 先 inspect 再還原。後台下載超過 4.4 MB 時會拒絕並提示改用下方 CLI 備份；每日備份不受影響。收集圖片總量最多 50 MB，超限不得靜默略圖。

```sh
node --env-file=.env.local scripts/archive-backup.mjs backup archive-backup.enc
node --env-file=.env.local scripts/archive-backup.mjs inspect archive-backup.enc
node --env-file=.env.local scripts/archive-backup.mjs restore archive-backup.enc
```

CLI restore 額外需要有效 `SUPABASE_OWNER_ACCESS_TOKEN` 及 publishable key；service role 本身不能取代 owner。先備份目前資料，金鑰與操作檔只放忽略的本機目錄或安全保管處。

## 策展、來源與搜尋維護

[既有維護表](https://docs.google.com/spreadsheets/d/1j-5LAkXh1fZyqfTz4C26Djp8Dguleu-h4ImpLq80FRs/edit) 的 FanArt 欄位為 `url,artists,order,enabled`，FeaturedWorks 為 `source_url,pinned,order,enabled`。前者填作者 X 原帖與 CULUA／NEUN／MEDA 歸屬，後者填官方發行頁或 LinkCore。較小 order 排前；不複製曲名日期、不填未確認作品。

逐一把策展分頁「發布到網路」為 CSV，無痕確認可匿名開啟且首列欄位正確，再填對應環境變數。不要使用需要登入的 edit URL，不改既有歌回發布設定。未設定會顯示尚未設定；失敗保留可見錯誤。2026-10-07 的觀察是匿名 401，未重新驗證發布成功。

官方消息、發行、RSS 與策展快取 30 分鐘，下一次讀取才重新驗證。活動使用實際公演日期與日本時間，不用公告日／售票日替代；未確認發行日不列入時間軸。來源彼此隔離，MV 僅精確匹配官方原創，X 嵌入失敗仍提供作者原帖連結。素材署名與使用方式見 README。

標題沒有三人名字的 EVENT 公告（例如年末 SP）會讀取內文的「出演者」判斷是否收錄，最多看最近 30 筆；日時與出演者支援表格與標題兩種版面。任一活動頁讀取失敗時保留其他消息，但官方消息來源標示讀取失敗，空的活動列表顯示「暫時無法讀取」而不是「沒有近期活動」。直播歌單頁對照官方頻道 RSS 最近 15 部影片，列出標題含「歌枠」但尚未收錄的影片；RSS 讀取失敗時明說無法核對。`verify-release.mjs` 會印出這個差距，但不判定失敗。

上線後檢查正式域名的 robots、sitemap、canonical，再到 [Google Search Console](https://search.google.com/search-console/) 提交 sitemap 與檢查代表歌曲頁。用連續 28 天的曝光／點擊／CTR 比較，未取得數據不得聲稱已提升流量或知道下降原因。`scripts/verify-site.mjs` 歷史 sitemap 預期值為 646，數量不同須先調查合法資料變更。

## 驗證與尚待完成

### 2026-12-14 模組與多站設定（階段 0–4，本機，未發布）

以本機 `dev` 的 `65f7a3e` 為基準，保留比遠端多的一筆 About 修改。單一 Next.js 專案共用 `modules/{songs,player,i18n,analytics,lyric-stage}`。搬移、資料來源、選配頁面分別是 `53f867a`、`bba6c21`、`15768f8`。

- `config/site.mjs` 是網站與 Node 腳本共用的公開設定。設定站名、網站網址、已發布的 Google Sheet CSV、藝人與頻道。第一位藝人代表單人 Sheet，Supabase 的藝人 ID 須與資料表相符。金鑰留在環境變數。
- `data/source.mjs` 驗證 `ARCHIVE_DATA_SOURCE` 及對應連線設定。省略時讀 Sheet。不同站點、藝人或來源分開快取，原站以外無法使用原站內建快照。初次匯入期間保留 `sheet`，後台沿用 `archiveConfigured()` 及既有成員授權，完成比對後才切到 `supabase`。
- `site.features.rkMusic` 同時控制消息、作品、時間軸和相關外部抓取。粉絲作品由 `fanart` 控制，歌詞舞台由 `lyricStage` 控制。三者原站預設開啟，其他藝人的首次驗證先全部關閉。修改後重新建置。
- 搬移前 239 項測試通過。最後 `npm run check` 通過（246 項測試、ESLint、TypeScript、Webpack 建置及差異檢查）。停用功能的自動測試包含首頁連結、路徑判斷與外部請求。原站設定的本機正式模式執行 `npm run verify:ui -- home news timeline discography fanart about lyric-stage --base http://127.0.0.1:3174 --out artifacts/modules-ui`，桌面 7/7 通過，已檢視截圖。缺少服務端管理金鑰時直播明細查詢走公開歌單備援，未驗證完整管理權限的讀取路徑。

#### 下次接續計畫

1. **階段 5，獨立站驗證。** 在隔離環境用另一位藝人、另一份相同欄位的公開 Sheet，移除所有 Supabase 變數，關閉三個選配功能。先在本機建置，再用獨立預覽站驗證。確認首頁、歌單、播放器、搜尋、統計、分享、中日英與手機導覽。逐項檢查翻譯、圖示、分享卡、歌曲署名修正、SEO、靜態檔與 `public/llms.txt`，清除殘留的原站內容。確認關閉的網址回 404、不進 sitemap、不抓外部內容。用錯誤設定、無效 CSV 與斷線冷啟動驗證不顯示原站歌單。另測仍讀 Sheet 時可登入已設定的測試後台。驗收前不宣稱可直接換站。
2. **階段 6，開源與文件。** 核對程式碼授權人及素材範圍，再加入 MIT 授權與 README 部署步驟。提供不含原站資料的 Sheet 範本，從乾淨 checkout 重做一次，分清軟體授權與主機、API 額度。
3. **階段 7，多人版初始化。** 用全新測試專案建立通用結構、獨立藝人初始資料及首位擁有者，演練匯入、筆數和時間連結比對、切換及還原。既有站另外核對遠端 migration 紀錄與本機檔名，避免重播歷史 SQL。未操作正式資料庫。

合併前依 `AGENTS.md` 進行跨工具審查，保留目前的本機分支供比對。

### 2026-12-13 關於本站（本機，未發布）

- 更新繁中、日文、英文的收錄範圍、歌單來源與勘誤方式。`npm run check` 通過（239 項測試）。`npm run verify:ui -- about --base http://localhost:3100` 與加上 `--mobile` 的繁中自動檢查均通過，已檢視兩張截圖。

### 2026-12-13 共用分頁讀取、專注模式恆亮與移除長度查詢工具（本機，未發布）

- 後台總覽與匯出改用 `readAll` 分頁；讀取失敗仍顯示資料庫原因（例如服務等待逾時）。
- 專注模式在分頁切回時重新要求螢幕恆亮。
- 移除一次性的影片長度查詢（腳本、ID 清單、模組、測試與 `archive-durations.yml`）。143 支中 124 支已於 12 月 12 日填入，其餘 19 支 YouTube 未回傳，需要時在後台手動填寫。

### 2026-12-13 統計月份、收錄範圍與場次長條修正（本機，未發布）

- 補登 NEUN、MEDA 過去歌枠後，統計仍以 2026-12-03 開始收錄日判斷，把更早的月份寫成「未收錄」。改為取開始收錄日與最早已公開演唱中較早的一天；收錄範圍改寫成最早與最新日期，並註明期間內可能有未收錄的場次。
- 場次長條改以各場影片長度為 100%。公開歌單 API 因此多送每場的 `duration`；沒有長度的場次以最後一首開唱後 5 分鐘估算，單場時間軸的結尾時間標示「≈」。
- Codex 審查 2 項均修正：說明日期改用第一場有歌單的直播、估算的結尾時間標示「≈」。
- 測試、lint、TypeScript 與 build 通過；3100 正式建置的 `songs-stats`、`streams-view`、`songs-talent` 與前兩項手機版通過，已看截圖。本機沒有伺服器金鑰，場次截圖使用假的影片長度，正式資料庫的長度尚未在畫面驗證。

### 2026-12-13 全專案檢查後的修正（正式資料庫已更新，網站程式未發布）

- 執行前以 [Actions 49098256008 第二次執行](https://github.com/Samel0731/culua_song_list/actions/runs/49098256008/attempts/2) 建立加密備份（artifact 16671408143，保留至 12 月 20 日），解密檢查成功，分頁匯出與原函式的 9 張表逐筆一致。
- 正式庫已套用 `20261213030000_member_privacy_and_receipts.sql` 並記入 migration 歷史。已確認成員名單與成員修改歷史的讀取政策限擁有者，原有 1 筆還原收據改存 SHA-256 與修訂編號，沒有收據留存完整備份。
- 解析：`🎵01.歌名` 會去掉編號，`9/29`、`7 / 27`、`2024/12/16` 這類日期不再被當成歌手分隔，`重大告知`、`重大発表`、`のお知らせ` 開頭的行不算歌曲。沒有歌手的公告仍會成為待審候選，需人工排除。
- 每日工作：YouTube 以 400 拒絕留言續讀標記時，清除標記並在下次從頭掃描，記為警告。
- 公開網站：只讀得到內附舊歌單時，缺少的歌曲頁回報暫時無法使用而不是 404；播放器、分享卡與專注頁顯示該次演唱的歌手；YouTube 讀取失敗不再存入快取；場次不再逐場呼叫 API；`/api/archive/songs` 由 CDN 保存 60 秒，備援資料不保存。同名歌曲依原唱分頁、分開統計。舊網址帶影片與秒數時開啟對應演唱，只有曲名且有多組原唱時列出選項。新連結用 `artist` 指定原唱。
- 原唱比對使用 NFKC、忽略大小寫並合併連續空白。「月光」另在 `modules/songs/songIdentity.ts` 對應五種標註，保留每筆原始歌手。其他未對應的原唱別名可能分頁。未變更資料庫。
- 追加掃描同名歌曲。以 2026-12-13 唯讀公開快照核對 1,830 個曲名，其中 439 個有多組原唱。依 `modules/songs/songCredits.ts` 逐曲比對，387 個完整合併、22 個部分合併。分組 2,551 → 1,891，13,847 筆公開演唱逐筆保留。仍有 43 個曲名待確認（`artifacts/artist-review.csv`），9 個保留不同作品。已合併明細見 `artifacts/artist-merged.csv`。本機 `npm run check` 通過 229 項測試，桌面 4 項與手機 2 項畫面檢查通過，已看截圖。畫面使用較舊快取，以上統計來自最新公開快照，未寫入資料庫或發布。
- 第 5 項本機驗證通過。`npm run check` 共 228 項測試，正式建置桌面 7 項、手機 4 項畫面檢查通過，已看截圖。以公開資料確認「月光」鬼束ちひろ 53 筆、キタニタツヤ × はるまきごはん 7 筆，新舊網址、canonical 與網站地圖一致。
- 移除從未啟動的 next-pwa、service worker、未使用的文案與範本圖。正式站唯讀確認沒有已註冊的 service worker。`npm audit --omit=dev` 由 24 項降為 7 項。
- `artifacts/song-cleanup/fix.sql` 已在正式庫完成一次清理。首次附加驗證因別名衝突回滾，確認原資料未變後修正驗證再執行。修改歷史確認改名 114 筆、取消公開 33 筆公告，同目錄 `list.csv` 中待核對的 5 筆皆保留。歌曲庫 2,734 → 2,635 筆，公開曲名 1,956 → 1,830 個，公開演唱 13,880 → 13,847 筆。全部 13,880 筆演唱的 ID、影片、順序、開始時間與歌手指紋一致。先前 PGlite 演練重跑無變動。

- Codex 撰寫、Claude 審查；Claude 補寫的部分再由 Codex 審查。`npm run check` 通過（226 項）；3100 正式建置 12 項 `verify:ui` 與場次、播放器手機版通過，之後只再改了解析規則、文件與清理 SQL。本機讀到的是備援資料，因此 CDN 標頭與 `verify-release` 尚未對正式資料驗證。

### 2026-12-13 假衝突、歌手更正後的連結與匯入狀態（本機，未發布）

- 每日重新掃描逐一比對觀眾寫的曲名、歌手與開始時間。同場已發布歌曲（含核准別名）中找不到三秒內的相符項目時才建立衝突，同一組值只建立一次。正式庫已於 2026-12-13 21:23（台灣時間）以單一交易套用 `20261213040000_scan_conflicts.sql` 並記入 migration 歷史；套用前後函式權限、候選與演唱筆數不變。套用時當天的每日匯入剛開始，該次匯入成功（掃描 10 場、無錯誤），新增 12 筆待審衝突，逐筆核對皆為沒有歌手的雜談時間點，不是歌曲衝突，需人工排除。`20261213050000_scan_conflict_artist.sql` 讓沒有歌手的行不再建立衝突，同日已在正式庫套用並記入 migration 歷史，函式只差這一個條件，權限與資料筆數不變，尚未經過一次每日匯入驗證；觀眾漏寫歌手的真衝突也不會再提醒。既有的假衝突不會自動移除，需人工排除一次；近 14 天內已處理過的真衝突可能因識別鍵改變再出現一次。
- 分享連結先開該影片與秒數的演唱，即使歌手已更正；否則開指定或唯一的原唱，仍無法判斷時列出選項，不再顯示 404。
- 網站沒有回應更新通知時，匯入仍記為成功，原因列在該次匯入的提醒。
- 搜尋歌曲時也比對各筆演唱原本標註的歌手。同場同秒開始的歌曲保留資料庫順序。`Track 1 / 19` 這類行尾數字視為歌手，不再當成日期。
- Claude 撰寫，Codex 審查並提出 5 項，皆確認後修正並加上測試；修正後的內容未再由 Codex 審查。`npm run check` 通過 236 項測試；獨立副本正式建置的 `song-artists`、`song-detail`、`songs-search`、`streams-view` 通過，已看截圖。

### 2026-12-13 歌單改為需要時才載入（本機，未發布）

以本機假資料庫量測：14,000 筆演唱、2,177 個曲名、1,211 場直播，另加 11,000 筆待審。解壓後大小，MB 以 1,048,576 位元組計：

| 回應 | 之前 | 之後 |
| --- | --- | --- |
| `/` | 4.73 MB | 0.06 MB |
| `/news` | 4.72 MB | 0.05 MB |
| `/songs` | 5.45 MB | 0.87 MB（其餘主要是歌曲索引） |
| `/songs?view=streams` | 5.42 MB | 0.76 MB |
| `/focus` | 4.69 MB | 0.02 MB |
| `/songs/夢追い人` | 4.72 MB | 0.05 MB |
| 完整歌單 API | 4.02 MB（`/api/archive/streams`） | 0.46 MB（`/api/archive/songs`） |
| `/api/admin/quality` 的內容（由同一函式產生，未經登入連線） | 8.59 MB | 1.99 MB |

- 同一份假資料的新舊建置比對：`/songs`（含歌手篩選、搜尋與統計分頁）、單曲頁與首頁的標題、meta、canonical、結構化資料、歌曲索引及前 20 首相同，sitemap 相同。「統計」「原唱歌手」分頁的內容改由瀏覽器載入後才出現；兩者的 canonical 都是 `/songs`。
- 假資料建置上 `verify-capacity.mjs` 與 `verify-release.mjs` 通過。沒有登入正式後台，也沒有連到正式資料庫。
- `npm run check` 通過（193 項測試）；公開試算表建置上 `verify:ui` 桌面 28/28，審查修正前另跑手機 9/9，並查看主要截圖。
- Codex（`gpt-6.2-sol`）審查 4 項：修正 3 項（備援資料覆蓋較新清單、等待載入時以最後一次切歌為準、`verify-capacity.mjs` 相容尚未發布的正式站）；未採納 1 項：同一場在內建備援資料有兩種標題時只保留一種，資料庫本來就是每場一個標題。
- 單一快取項目超過 2 MB 時，Next.js 不寫入資料快取（開發模式會報錯），因此公開歌單快取改為壓縮後存放。以正式公開資料（13,880 首）實測快取檔 1.04 MB；本機正式建置的 `/`、`/songs`、`/songs?view=streams` 最大 0.97 MB。本機沒有伺服器金鑰，`/api/archive/songs` 走備援，其正常路徑與 Netlify 上的快取尚未驗證；發布後執行 `verify-capacity.mjs` 一併看回應時間。
- 同日正式站（尚未發布上述改動）唯讀檢查：`/songs` 5.86 MB，超過 3 MB 停止線，接近 Netlify 6 MB 回應上限。

### 2026-12-13 補登 NEUN、MEDA 過去歌枠（寫入正式資料庫，未發布網站）

- 在 GitHub Actions 以官方 API 執行，臨時分支已刪除。MEDA 482 場、8,080 首待審（說明欄 62 場、留言 418 場、無歌單 2 場）；NEUN 307 場、2,819 首待審（留言 242 場、無歌單 65 場）。範圍從兩人出道到 2026-12-03 開始收錄之前。
- 寫入前後：既有直播 429、演唱 3,235、已發布候選 104、已排除 78 皆不變；待審 89 → 10,988。寫入前備份為 Actions 48987179932 的 artifact（保留 7 天，約 12-19 到期）。
- MEDA 第一批 14 場、249 首與說明欄原文逐行比對，0 筆不符。留言來源的歌單只抽看過內容，沒有逐首與影片核對。重跑一次新增 0 場。
- 預覽時 YouTube 有一次整批影片少回傳且沒有報錯，因此加入 `readVideos` 補查與上傳清單總數核對。
- 標題不符規則的長直播存檔 MEDA 59、NEUN 65，多為遊戲與雜談，也包含演唱會與少數歌回（例如「#アコースティックに溺れる」「#魂ふるわす弾き語りリレー」），未收錄，需人工判斷。
- Codex 兩輪審查後修正確認的問題；未處理的是中斷重跑時可能留下多餘待審項目（極少見，僅待審）。Codex 設定的預設模型不支援目前帳號，改以 `-m gpt-6.2-sol` 單次執行。
- `npm run check` 通過（182 項）；3100 正式建置的 `admin-overview`、`admin-bulk-reject`、`admin-demo` 與手機 `admin-overview` 通過，只用展示資料。未以正式帳號登入後台查看這批資料。
- 正式站唯讀檢查通過：直播列表 1,218 場（既有 429 + 補登 789）、歌曲數不變、最大頁面 1.51 MB。

### 2026-12-12 MEDA 補匯入與本機分析接到新後台（`claude/meda-integration`）

- 從 `dev` 開分支並合併 `claude/infallible-northcutt-ebf5b0`。補抓進度移到直播總覽上方；「採用結束時間」移到每首歌的修正表單，採用後總覽顯示起訖時間；「還沒有歌」不列出尚未公開的補抓直播，從「全部直播」仍可找到。
- 2026-12-13 站長在 SQL Editor 依序套用 `20261205000000` 與 `20261206000000`。套用前後唯讀檢查一致：直播 429、候選 271、來源 9、演唱 3,235；三個新欄位、兩個函式修改與分析函式都存在，現有直播全部維持公開。套用前的加密備份為 Actions 48987179932 的 artifact。尚未以 `supabase migration repair` 記錄這兩個版本。
- 舊直播補抓仍須等此版本發布到 `main`。
- 沒有補抓、執行分析或 submit。
- `npm run check` 通過（173 項測試），`scripts/analysis` 的 13 項 Python 測試通過；3100 正式建置的 `verify:ui` 桌機與手機各 26/26 通過，已看過新畫面截圖。只用展示資料。Codex 審查因 CLI 模型設定不支援目前帳號而未產生，合併處理尚未經另一個 AI 審查。

### 2026-12-12 dev 作為整合分支

- Netlify 免費額度已到，站長決定先在 `dev` 開發，額度恢復後再合併 `main`。`dev` 加入「批次排除非歌曲片段」並合併 `claude/duration-lookup`；後者的 workflow 移除分支推送觸發，只留手動執行。MEDA 補匯入與早期歌詞草稿未納入。
- 批次排除由 Codex 撰寫，Claude 審查後未發現需修正的問題，並補上 `admin-exclude-segments` 驗證項目。只在展示後台操作，未用正式資料試過。
- 合併後 `npm run check` 通過（148 項測試），3100 正式建置的 admin-demo、admin-bulk-reject、admin-exclude-segments、admin-overview 桌機與手機各 4/4 通過。`npm run review:codex` 因 CLI 設定的模型不支援目前的 ChatGPT 帳號而未產生審查，分支規則與合併衝突處理尚未經 Codex 審查。

### 2026-12-12 全站改版與歌回資料庫重做（本機）

- 本機整合到 dev。A 全站改版先保存為 cc9d839，再以 --no-ff 依序合併 C（fbad2c2，Netlify 僅 production context 建置）與 B（3ec6a37，新工作台）。main 保留 d5681a7，未推送、合併 PR 或部署，未納入另外兩個草稿分支。
- 只有 PRODUCT_SETUP.md 與 experienceCopy.ts 衝突。保留雙方日期紀錄與操作說明，三語文案同時保留雙方刪除，並保留 newSong、performanceHidden、performancePublic。搜尋未發現刪除文案的呼叫，其他模組同名的 stale／quality 資料欄位與自有文案不受影響。feature map 含兩邊所有項目且無重複，baseline 同時保留兩邊移除。recharts 無程式引用、lockfile 紀錄或本機套件，package 與 lockfile 的依賴一致，未重裝依賴。
- 整合後 npm run check 結束代碼 0，140 項測試全過，lint、TypeScript、正式 build 與 diff 檢查通過。3200 使用主資料夾剛建好的正式版本，scripts/drive.mjs 的全部桌機與 --mobile 各 23/23 PASS，報告與截圖在 artifacts/integration/desktop、mobile，已查看截圖。
- 另以 Chrome 檢查四個公開分頁與展示工作台，繁中／日／英、1440px／375px 共 30 組，沒有整頁橫向溢出。工作台顯示直播總覽，沒有「最近待審歌曲」，批次發布視窗在動畫完成後完整可讀。首頁動畫結束後另看桌機與手機截圖，歌詞舞台與專注模式已查看 drive 截圖。以上為 AI 與自動檢查，未代表真人或實體手機驗收。
- 3200 播放〈夢追い人〉後經站內導覽到時間軸，同一 iframe 持續播放，媒體時間由約 6.05 秒前進到 9.10 秒。3000 的歌曲與 /admin/demo 均回應 200 且呈現新版，沒有重啟既有 3000／3100。還原本次 build 產生的 public/sw.js 與 workbox 檔，停止本次 3200 測試程序。
- A 提交前依規範執行 npm run review:codex，提出恢復場次備援提示一項，因站長明確選擇移除 stale／頻道提示而不採納。另嘗試以唯讀 plan 模式呼叫 Claude Code /code-review 審查合併與 Codex 改動，CLI 回應 Not logged in，未產生審查。Codex 的統計月份捲動、光圈分組、手機提示換行與本次合併仍待 Claude Code /code-review。沒有操作登入後的正式資料庫，儲存／發布／排除／匯入等正式寫入未驗證。

- 演唱統計採 A 的共用刻度月軌、年份／月份選取、各藝人常唱曲與每場平均，另加 C 的三人重疊光圈。原唱歌手依原唱分列，可搜尋、按藝人排序、篩出兩人以上唱過的原唱並展開播放。修正手機英文未收錄提示被固定欄遮住，以及月份範圍改變時捲動位置未重設的問題。光圈分組改為直接追加歌曲，避免反覆複製陣列。
- Codex 在 3000 用 Chrome 檢查真實資料（694 首，CULUA 3,137 次、NEUN 22 次、MEDA 76 次），兩頁各看 1280px／375px、繁中／日／英、全部／NEUN。固定表頭頂端與頁首底端均為 72px。光圈七區合計 694 首，三人共同曲為〈晩餐歌〉。修正後複查 375px 英文提示及切換年份回全部時間後的最新月份位置。
- 實測統計與原唱播放鈕，YouTube 回報的起點分別與來源連結的 1395 秒、1310 秒相符。切換年、月及光圈保留同一 iframe。測試時影片未進入播放狀態，另有私人影片，未能驗證持續播放。
- 修改後 npm run check 通過（131 項測試）。3100 正式建置使用備援資料，npm run verify:ui（scripts/drive.mjs）執行 songs-stats、songs-artists，桌機與 --mobile 各 2/2 通過。已查看前後兩批截圖，並還原建置產生的 public 檔案。

- 公開頁面改用平面黑紫配色與 Archivo 拉丁字型（中日文用系統字型）。歌回資料庫分頁改為歌曲／場次／原唱歌手／統計；後台與歌詞舞台的樣式未改。
- 歌曲：大搜尋框、依歌名開頭篩選（漢字歌名沒有讀音資料，歸在「漢字」）、三種排序，選歌後列出每次演唱。
- 場次：時間條每段是從開唱到下一首開唱，不是歌曲長度；可用唱過的歌名搜尋、依月份篩選。只有一首且標題像 MV／短影片的影片預設不列出，可勾選顯示。
- 依站長要求，場次頁不再對訪客顯示頻道漏收對照、備援資料與排序說明；維護者改用 `node scripts/verify-content.mjs` 查看各頻道的歌回影片。讀取失敗仍會顯示。
- 動畫為純 CSS：首頁與專注模式燈光、場次時間條與月份長條、播放器／選單／分享視窗進場、手機選歌展開、按鈕回饋；搜尋、清單與分頁切換刻意不動。`prefers-reduced-motion` 時全部停用。
- `npm run check` 通過（128 項測試）。production build 上 `scripts/drive.mjs` 桌機與 375px 各 20/20 PASS，並看過主要頁面截圖；日文版面未逐頁看過。
- Codex 審查兩項皆屬實：切換藝人後殘留的月份篩選會讓清單變空（已修並加測試）、建置產物只還原一半（已還原）。
- 自動檢查使用內建備援資料（到 2026-09-07）；另以正式公開快照（唯讀，694 首、429 部影片，到 2026-12-08）看過歌曲與場次頁。尚未合併或部署。

### 2026-12-12 工作台重新設計（本機）

- 以 B mockup 的直播總覽為主體，四區改為三頁；移除三步驟頁、問題清單、歡迎卡、側欄與後台內重複的語言選單。不改權限、寫入指令或 schema。
- 加入少量 CSS 動畫（展開、提示、確認視窗、發布後格子變色），減少動態效果時不播放。
- Codex 審查提出三項：儲存新直播或新歌會清掉另一張表單的草稿（兩項）、未公開演唱被算進「已發布的歌」。均查證成立，已修並加測試；修正後的版本未再送審。
- `npm run check` 通過（136 項）。production build（3102）上 `drive.mjs admin-overview admin-bulk-reject admin-demo songs-list streams-view` 與前三項的 `--mobile` 通過，看過截圖；另檢查日英介面 375px 與英文 1440px 無水平溢出。
- 只用展示資料驗證，未以正式資料或登入後的後台操作，尚未合併或部署。

### 2026-12-12 未發布歌曲總覽與批次發布（本機）

- 工作台新增跨直播總覽、勾選與逐首批次發布；資料沿用 `/api/admin/quality` 的完整讀取，不需 migration。
- `npm run check` 通過。新測試涵蓋：未發布分類、確認前不寫入、每首不同識別碼、選取後變動與 409 略過、逾時停止並以原識別碼重試、重新整理保留草稿、讀取失敗不顯示為零。
- production build 上 `drive.mjs admin-overview admin-bulk-reject admin-demo` 與 `admin-overview --mobile` 通過，已看過桌機與手機截圖；另在展示頁操作補影片長度與英文介面。
- Codex 審查提出一項：仍有未公開演唱時標題誤稱全部發布，已修並加測試。
- 視覺檢查後修正：確認視窗置中並列出每首歌名；匯入逾 48 小時未成功時在總覽上方提醒；工作台的問題清單預設收合；補上展開箭頭、不可選的核取方塊樣式、44px 觸控範圍、對比與手機頁首。`npm run check` 通過（132 項），`drive.mjs admin-overview admin-bulk-reject admin-demo` 與 `admin-overview --mobile` 通過並看過截圖；另以 30 格歌單、80 行以上的確認清單及日英手機版面檢查。此修正與後續重新設計一併送 Codex 審查。
- 尚未以正式資料操作，尚未合併或部署。

### 2026-12-12 官方 API 補查影片長度

- 已執行 GitHub Actions 48952999614，143 支影片共三次官方 API 請求，124 筆取得長度、19 筆未回傳，沒有遇到限流或自動重試。核對長度均大於已儲存歌單最後時間後，以 Supabase connector 填入 124 筆仍空白且版本相同的紀錄。
- 寫入識別碼 e8c419e7-bd4a-4d6d-83bc-17296757a973，修改紀錄保留來源、前後資料與版本。資料庫查回 124 筆修改紀錄，無錯誤更新或額外欄位變動，缺長度剩 19 筆；沒有發布歌曲。GitHub deployments 查詢該提交為零。主資料夾仍為 dev 5ab0e0e 且乾淨。

- 新增獨立手動查詢流程 archive-durations.yml，首次推送 claude/duration-lookup 也會執行（併入 dev 時已移除此觸發）。只使用既有 YOUTUBE_API_KEY，沒有資料庫金鑰，不跑每日匯入、不掃留言、不發布歌曲。143 個待查影片 ID 隨查詢分支保存，主資料夾仍在 dev。
- videos.list 每批最多 50 個 ID，每輪輸入上限 150 個，依序最多三次請求。任何 HTTP／網路錯誤立即停止，沒有自動重試。每批保存報表，無法取得或仍在直播的影片保持空白，金鑰與原始錯誤內容不輸出。報表由 Actions artifact 保存七天。
- 五項新測試涵蓋分批、403／429 停止與進度、缺少／無效／直播中長度、不合法 ID 與金鑰遮蔽、錯誤影片 ID。npm run check 結束代碼 0，132 項測試全過，lint、TypeScript、build 與 diff 檢查通過，建置產物已還原。無介面變更，未重跑 UI 驗證。
- Claude Code /code-review 嘗試回應 Not logged in，交叉審查尚未完成。此工作以 origin/main d5681a7 為起點，另帶入 PR 23 同樣的 Netlify production context 限制供查詢分支略過網站建置。

### 2026-12-05 本機影音分析首次實機測試（AI 執行）

- 環境：RTX 3060 12 GB、Ryzen 5800X、16 GB RAM、Python 3.11.5、Node.js 24.12.0、ffmpeg 9.1（winget Gyan.FFmpeg）。依 `scripts/analysis/requirements.txt` 安裝成功：yt-dlp 2026.11.23（含 yt-dlp-ejs 0.8.0）、faster-whisper 1.2.1（ctranslate2 4.9.2）、torch 2.6.0+cu124、panns-inference 0.1.1、rapidocr-onnxruntime 1.4.4、numpy 2.4.6、nvidia-cublas-cu12 12.9.2.10、nvidia-cudnn-cu12 9.29.0.40；`torch.cuda.is_available()` 為 True。
- yt-dlp 2026.11.23 沒有 JavaScript runtime 會警告並缺少格式；支援 deno／node／bun／quickjs，node 最低 22，因此改用 Node，不裝 Deno。錯誤句子已對照 `yt_dlp/extractor/youtube/_video.py`：會員、年齡、私人、移除為 YouTube 原文經 `ExtractorError(expected=True)` 傳出，地區限制為 `GeoRestrictedError`；另加入 yt-dlp 自己的兩句限流訊息。
- panns-inference 以外部 `wget` 下載模型與標籤，Windows 沒有；`analyze.py` 改為自行下載到相同路徑。
- 測試直播 `SNcpoS4cs_g`（CULUA 歌枠接力，29 分 28 秒，6 首已發布）：第二次（模型已快取）總時間 172 秒，下載 10、分段 7、轉錄 112、OCR 33 秒，約每小時直播 5.8 分鐘；第一次含 Whisper 模型下載，轉錄 334 秒。結束後 `work/` 為空，結果檔 16 KB，只含時間與文字。兩次結果相同；未遇到限流。
- 對照公開歌單：6 段對 6 首，無遺漏與多餘；4/6 開頭差 3 秒內（中位數 1.5 秒，另兩首差 13、20 秒）；曲名命中 0/6。Whisper 在音樂處大量產生「ご視聴ありがとうございました」幻覺，口白中只聽出「ハリバレ」（實為ハレバレ）；360p 畫面 OCR 只讀到殘缺曲名（「少自信、」「F/真夜中」）。結束時間未人工量測。這只是一部直播，不是校準結果；正式門檻仍待校準集與驗證集。
- 同日改版後重跑同一部（AI 執行）：Whisper 只轉錄歌與歌之間的口白（跳過音樂段），畫面改讀 ≤720p。總時間 117 秒（下載 36、分段 7、轉錄 24、OCR 39 秒），約每小時直播 4 分鐘；轉錄從 112 秒降到 24 秒，口白多為真實對話，幻覺句只剩每段開頭零星幾句。開頭準確度不變（4/6 在 3 秒內、中位數 1.5 秒）。曲名命中 0/6 → 1/6（「Dear. Mr「F」」由 720p OCR 讀對），但多 1 個錯誤：畫面右側的 Set List 會列出已唱過的歌，下一首也被猜成同一曲。口白中「ハリバレ」這次沒被轉錄到。一部直播的對照不算校準；是否保留曲名猜測仍待校準集判定。
- 長直播實測 `hvlslu2zQVU`（【歌枠】Culua′s PlayList 36，2026-09-03，57 分 40 秒；AI 執行，使用者指定）：總時間 334 秒（下載 30、分段 9、轉錄 171、OCR 108 秒），約每小時直播 5.8 分鐘，口白多的歌枠轉錄仍最耗時。找到 14 段，但其中 0:00–5:18 為開台等待畫面，另有數段 1–2 分鐘的段落落在聊天區間，疑為 BGM 墊底的談話被判為音樂；29:17–35:51 長 6.5 分鐘，可能是兩首相連。畫面文字從 13:50 起每段都讀到同一個「HELLO~ParadiseKiss」，正是「已分給較早段落即略過」規則要處理的情況。此場公開歌單與說明欄時間軸皆為空，無法計算命中率；`work/` 結束後為空。
- 校準初測（2026-12-05／06，AI 執行，結束時間由使用者對照影片手記，精度約 ±1 秒）：校準集 `GzB_HSosjw8`、`KRpPtq3x1xE`、`uMtuiWZa6rg`（35 首）；驗證集 `xnG6N1vDbqY`（No Talking）、`ySX5QtBIacc`（短歌；歌單只來自本站資料庫、無留言可對照，開頭時間未驗證）、MEDA `B2FSSELP6B8`、`s5csHTGJuiw`（歌單取自 MEDA 說明欄）。原規則（最短 60 秒）校準集多出 23 段、驗證集 14 段；改為「談話不算音樂＋最短 90 秒」後分別為 5 與 9 段，漏抓 2→1 與 8→8，開頭 3 秒內不變（23/35、24/46）；最短 120 秒在短歌直播漏掉 6/13 首，不採用。結束時間（現行規則前）33 首中 23 首差 3 秒內、26 首 10 秒內。曲名錯誤多為前一首（畫面仍顯示或口白提到「…でした」）；畫面延後 25 秒讀取只多對 1 首。逐首表格在 `artifacts/stream-analysis/calibration-check-2026-12-05.md`（不入版控）。尚未設定門檻，校準未通過。
- MEDA 說明欄（2026-12-06，AI 執行，只讀 metadata）：MEDA 共 594 場直播、491 場標題含「歌枠」；最新 10 場中可讀的 9 場有 8 場說明欄附編號時間軸。讀取全部 491 場在第 2 次請求遇到 YouTube「Sign in to confirm you’re not a bot」即停止（未用 cookies），全數統計尚未完成。以已分析的 `B2FSSELP6B8`（16 首）與 `s5csHTGJuiw`（5 首）對照：說明欄開始時間與機器區段配對 14/16、3/5，配對到的機器開頭都在說明欄時間後 0–4 秒；改以說明欄為來源後，兩場分別有 2、2 首標「找不到區段」、1、0 首標「相差超過 3 秒」。這兩場的說明欄是依已解析歌單重建，並非重新讀取原文。
- 資料庫、`submit` 與正式環境均未執行。

### 2026-12-03 批次排除重複候選（本機）

- 起因：正式後台缺漏總覽 450 筆／487 個問題，多數為「演唱順序已被使用」。新增擁有者專用的重複候選預覽與逐筆排除，不需 migration。
- `npm run check` 通過（137 項測試）。新測試涵蓋：同名判定與排除已關閉／空位候選、協作者看不到、確認前不寫入、每筆不同識別碼、409 略過、逾時停止且只以原識別碼重試該筆。
- production build（`next start -p 3100`）上 `node scripts/drive.mjs admin-bulk-reject admin-demo` 皆 PASS，已看過預覽與排除後截圖。展示資料新增一場含一筆重複候選的示範直播。
- Codex 兩輪審查：未公開演唱被當成重複、預覽後變動未重查、逾時重試成功後結果未更新，三項已修並加測試；批次中途變動需伺服器端驗證，記為已知限制。
- 尚未在正式後台執行批次排除；尚未合併或部署。

### 2026-12-03 套用 archive_talents migration（owner 操作）

- `supabase migration list --remote` 顯示遠端九筆舊 migration 與本機檔名全部對不上，只有 `20261202000000` 未套用，因此不用 `db push`，改在 SQL Editor 執行以 `begin;`／`commit;` 包住的單一檔案。
- 前兩次執行都回報 `Talent command anchors missing` 並整筆退回，正式資料未變。原因是貼上的 SQL 帶 CRLF，與遠端函式的 LF 跨行原文對不上；以 PGlite 依 LF 建立舊 migration 後重現（CRLF 版失敗、LF 版成功）。改為比對前去掉 `
` 的版本後，在 PGlite 以 LF 與 CRLF 貼上皆套用成功，`talent_activate`、備份 talents 清單與快照 `talents` 均存在。
- 第三次在正式專案執行成功（最後一句 `archive_refresh_snapshot()` 有結果）。`supabase migration repair 20261202000000 --status applied --remote` 後，`migration list --remote` 該筆兩欄皆有。owner 尚未回報 `archive_talents` 三列的查詢結果。
- 本 PR 檔案內的 migration 未改；正式專案實際執行的是內容相同、只多了去 `
` 比對的版本。尚未合併、部署或開始收錄 NEUN／MEDA。

### 2026-12-01 NEUN／MEDA 歌單收錄

- 唯讀實看兩人頻道 RSS：NEUN（UCFWD2vvDJqjimIzhjEvogNQ）歌回標題為 `[ SINGING ] … [ NEUN ]`，不含「歌枠」；MEDA（UC0HX1e5jJnhN5Xn0epV2wzA）為 `【#歌枠】…`，同時有大量 Shorts 與翻唱首播。`gh variable list` 確認現有 `YOUTUBE_CHANNEL_ID` 與 CULUA 種子頻道一致。
- 新 migration `20261202000000_archive_talents.sql`：`archive_talents`（CULUA 沿用既有啟用時間，NEUN／MEDA 尚未收錄）、`archive_streams.talent_id`（舊備份與匯入以 trigger 補為頻道對應藝人或 CULUA）、`stream_save` 可選藝人、owner 專用 `talent_activate`（只收之後的新直播，記錄 coverage_since）、快照每筆版本帶 `talent` 並列出已收錄藝人與起始日、備份帶 talents、還原保留 talents 並重設探索進度。worker 改為逐一探索已收錄藝人的頻道，歌枠規則集中於 `utils/archive/talentRules.mjs`。
- 前台：`/songs?talent=` 篩選全部歌曲、直播歌單、原唱歌手與統計；依快照寫出各藝人收錄範圍，快照只剩內建備援時說明無法確認；頻道對照逐一讀取已收錄藝人的 RSS，只計收錄起始日之後的影片；歌曲詳細頁標示每筆演唱的藝人。
- `npm run check` 通過（125 項，含 PGlite 權限／還原、標題規則、jsdom 後台與藝人篩選）。正式 build 以 3100 執行 `drive.mjs songs-talent songs-list streams-view song-detail admin-demo home discography` 與 `--mobile songs-talent admin-demo streams-view` 通過，看過截圖。唯讀 `node scripts/verify-content.mjs`：三個頻道的歌枠判斷符合預期，NEUN 翻唱／舞蹈短片與 MEDA Shorts 未被列入。本機為 sheet 模式，沒有對實際資料庫執行 migration、worker 或 talent_activate。
- `npm run review:codex` 兩輪共五項，均查證成立並修正：收據權限漏列 backup_restore（P1，補回並加測試）、前台未改版前會把 NEUN／MEDA 寫成 CULUA 演唱（改為前台部署後才開始收錄）、確認框忽略全域自動發布設定（改寫三語文案）、切換藝人後原唱歌手選取仍保留其他藝人的歌、未收錄藝人的統計永遠顯示讀取中（皆修正並補測試）。未部署。

### 2026-12-01 歌曲搜尋

- 以內建快照（639 首）實測舊搜尋：全形「ＹＯＡＳＯＢＩ」、平假名「よるしか」0 筆；「ado」59 筆、「Lemon」混入不相關歌曲；結果再按歌名排序，最符合的不在最前面。
- 新增 `utils/searchText.ts`：忽略全形／半形、大小寫、平片假名、空白與標點，每個詞都須出現；排序為完整曲名、完整歌手、曲名開頭、歌手開頭、其他，同層保留使用者選的排序。完全沒有符合時才顯示拼法相近的結果並以三語標示。不推測漢字讀音（「よるにかける」仍找不到「夜に駆ける」）。歌曲頁搜尋字詞同步到網址 `q`；原唱歌手、直播、作品、Live House 選曲改用同一比對。
- `npm run check` 通過（124 項）；正式 build 以 3100 執行 `drive.mjs songs-list streams-view live-house` 通過；`songs-search` 修正下述網址編碼後桌機與 `--mobile` 通過，看過截圖；瀏覽器輸入半形「ﾖﾙｼｶ」得到 18 首且網址更新。`npm run review:codex` 回報一項 P2（feature map 網址重複編碼），查證成立，改為原文。未部署。

### 2026-12-01 漏掉的活動與收錄進度

- 正式站實看：首頁顯示「目前沒有已確認的近期活動」，但官方 2026-10-30「RK Music 年末SPイベント」（12/27，出演者 MEDA、NEUN）存在。原因是標題沒有藝人名、NEUN 沒有 RK Music info 標籤，且該頁的日時／出演者是標題加段落，不是表格。
- 修正後唯讀執行 `node scripts/verify-content.mjs`：年末 SP 解析為 NEUN／MEDA、2026-12-27；官方頻道 RSS 15 部中有 10 部歌枠。
- 直播歌單頁新增官方頻道對照，本機顯示尚未收錄 `_BXHlP4-C54`、`hvlslu2zQVU` 兩部；首次渲染改為讀取中，讀取失敗不再顯示「沒有符合條件的直播」。
- 新增 `tests/streams.test.mjs`、`tests/hub-sources.test.mjs` 與解析測試。`npm run check` 通過（116 項）。正式 build 以 3100 執行 `drive.mjs streams-view songs-list home timeline news language player-keeps-playing-across-routes` 7/7、`--mobile` 4/4 通過，看過截圖；`verify-site.mjs` 通過（sitemap 646）。本機沒有 Supabase 設定（為 sheet 模式），未執行 `verify-release.mjs`。
- `npm run review:codex` 回報一項 P2：任一活動頁失敗會讓全部消息消失。查證成立，改為逐頁隔離並標示來源失敗，補測試。未部署。

### 2026-12-01 每日匯入可靠性

- 唯讀查證：`Archive daily import` 狀態為 disabled_manually；2026-11-05 那次因「account is locked due to a billing issue」未啟動，之後沒有執行。2026-10-10～11-04 的執行均成功，但官方頻道在這段期間沒有新的歌枠，所以沒有發現新直播。官方頻道 RSS 中尚未收錄的歌枠只有 `hvlslu2zQVU`（9/3）與 `_BXHlP4-C54`（11/23 歌枠リレー）。`z65138fhtm8`（9/7）的 YouTube oEmbed 回 403，未判斷是非公開還是關閉嵌入。
- worker：手動新增的其他頻道直播、已刪除影片或非直播影片會停止該場重試、清除部分 cursor，列入工作 `details.warnings`，不讓每日工作失敗；尚未結束的直播保留重試；配額、網路與伺服器錯誤仍使工作失敗。判斷邏輯在 `utils/archive/worker.mjs`。
- 工作台首頁新增「每日匯入」卡（三語），工作狀態分頁改用同一個 `importHealth`。worker 已知訊息依介面語言顯示，YouTube 錯誤代碼保留原文。
- `npm run check` 通過（109 項）；正式 build 以 3101 執行 `drive.mjs admin-demo home` 與 `--mobile admin-demo` 通過，看過截圖。`npm run review:codex` 回報兩項 P2（提醒未翻譯、48 小時警告說得比資料能證明的更肯定），均查證成立並修正、補測試。未部署，未執行 sync。
- 待 owner：確認 GitHub 帳單解鎖後 `gh workflow enable archive-sync.yml`、`gh workflow run archive-sync.yml`，確認執行成功；在後台新增 `hvlslu2zQVU` 讓 worker 掃描留言（11/23 那場會由 discovery 自動發現並排入掃描）；再逐首審核發布。

### 2026-11-26 同期功能盤點第一批

- Claude 與 Codex 盤點全部功能後的第一批修正（不需資料表改版）：刪除沒有任何呼叫端的 `/api/social-config`；官方作品播放佇列改收三人作品並以作品實際藝人署名，下一首只接同一藝人（合作作品含各成員）的作品，不再落入 CULUA 歌回；作品頁 JSON-LD 與 `public/llms.txt` 改為三人；歌回資料庫三個分頁上方標明只收錄 CULUA；統計圖拿掉 CULUA 金色特別標示；共用藝人清單 `utils/talents.ts`（連結取自各自的 RK Music 藝人頁，2026-11-26 查證）用於篩選、粉絲創作空狀態的 X 連結、頁尾與 About 的 RK Music／YouTube 連結；頁尾不再列 CULUA 的 Instagram／TikTok。官方來源讀取失敗時顯示「暫時無法讀取，不代表沒有資料」，依所選藝人與時間軸類型判斷（TuneCore 只涵蓋 CULUA）。About 改寫已過時的「每 30 分鐘掃描歌單資料表」說明。
- 另修正既有問題：RK Music 發行頁的 MV iframe 標題是通用的「YouTube video player」，播放列因此顯示這個字串；改用發行標題，發行快取鍵改為 `culua-cohort-releases-v3`。
- 2026-12-13：「スペクトロライト」缺封面，因官方頁把 MV 包在另一個未關閉的 `<iframe>` 內；解析改為也讀取內層，快取鍵改為 `culua-cohort-releases-v4`。本機以官方資料確認 29 件作品都有封面，尚未發布到正式站。
- `npm run check` 通過（104 項測試；新增 `tests/hub.test.mjs`、播放佇列與 iframe 標題測試）。正式 build 以 `npx next start -p 3102` 執行 `node scripts/drive.mjs`：桌機 16/16、`--mobile` 16/16 通過；`scripts/feature-map.json` 的 songs-list、discography（MEDA 播放後按下一首仍是 MEDA）、about 新增步驟。看過截圖：下一首為「覚醒.exe / MEDA」、粉絲創作空狀態列出三人 X。3100 埠有先前留下的舊 `next start`，因權限未停止，改用其他埠。`npm run review:codex` 回報一項 P2（失敗判斷未依所選藝人／類型），已修正並補測試。未部署。

### 2026-11-26 同期作品篩選（擴展第一期第 1 步）

- 原創作品頁新增 CULUA／NEUN／MEDA 篩選，預設全部；作品卡顯示演出者，播放署名與無縮圖標籤改用作品的實際藝人，不再寫死 CULUA。非 CULUA 篩選時說明歌回資料庫目前只收錄 CULUA，NEUN／MEDA 歌單尚未收錄。首頁精選仍只取 CULUA。「歌手」分頁改稱「原唱歌手」（三語）。
- `npm run check` 通過（100 項測試）。`tests/content.test.mjs` 新增篩選與 MV 曲名署名的測試。正式 build 以 `npx next start -p 3101` 執行 `node scripts/drive.mjs discography home language player-keeps-playing-across-routes`：桌機 4/4、`--mobile` 3/3 通過，已看過 MEDA 篩選與原唱歌手分頁的截圖。`npm run review:codex` 沒有回報缺陷。
- 檢查時發現：另一個仍在執行的舊版 `next start` 會把舊程式渲染的頁面寫進共用的 `.next/server/route-cache`，新伺服器因此送出舊頁面且 CSS 404。重新 build 後先停掉舊伺服器或清除該目錄，再進行驗證。未部署。

### 2026-11-26 粉絲觀感調整（PR1）

- 依 Claude 實看正式站與 Codex 兩輪討論，先修「說得比實際多」與第一印象，不改 schema：歌曲頁不再宣稱「完整、自動同步官方資料」，改說明粉絲整理、審核後公開、可能有缺漏；/about 加註早期歌單由粉絲公開試算表整理，不是官方資料；未點名整理者，需 owner 取得同意後補上。
- 主選單移除「粉絲創作」與 Live House；首頁粉絲創作區塊只在有貼文時顯示。「管理」由頁首移到頁尾「維護者登入」。全部歌曲頁移除常駐的「重新整理清單」，直播歌單頁保留。
- Live House 設 noindex、移出 sitemap 與 llms.txt，直接網址仍可用，供邀請各藝人粉絲試看後再決定是否恢復曝光。`verify-site.mjs`／`verify-release.mjs` 改為檢查它不在 sitemap 且為 noindex。
- 統計改用中性次數區間（11 次以上／5–10／2–4／1 次），不再用本命、推し等字眼；「新曲」改稱本站首次紀錄。日文播放模式改為「同じ曲の別配信」「次の曲」。官方新聞說明改為快取約 30 分鐘、有人瀏覽時才更新。
- 新增 `tests/copy.test.mjs`。在獨立 worktree 執行 `npm run check`（102 項測試、lint、tsc、build、diff check）通過；`next start -p 3100` 後 `drive.mjs home songs-list about live-house fanart` 與 `--mobile home songs-list` 通過並看過截圖；`verify-site.mjs` 通過，sitemap 646 筆。`npm run review:codex` 回報兩項 P2（今年未唱圖例在篩選去年時不成立、「每 30 分鐘」誇大更新）均查證成立並已修正。之後改接在 PR #10（同期作品篩選）之後，PRODUCT_SETUP.md 兩段並存、public/sw.js 由 build 重新產生；重跑 `npm run check`（103 項）、drive.mjs 六項與手機兩項、verify-site 均通過。未部署；日文用語只經 AI 檢查，未經日文粉絲確認。

### 2026-11-26 同期範圍修正合併

- 先前未提交的同期修正（三人官方連結、來源失敗與空資料分開、原創佇列依作品藝人、範圍說明、MV 標題、統計移除 CULUA 金色標示、刪除未使用的 social-config）提交於 `claude/cohort-scope-fixes`，並與 PR #11 合併：頁尾保留三人 RK Music 連結並加維護者登入，首頁粉絲創作在有貼文時才顯示且保留來源失敗狀態。
- `npm run review:codex -- --base origin/main` 回報一項 P2：時間軸「全部」在新聞來源失敗、發行來源正常時仍顯示「沒有近期活動」。已查證成立，改為任一相關來源失敗即顯示讀取失敗，並補測試。
- `npm run check`（107 項）、`drive.mjs` 全部 16 項與手機 home／songs-list／about、`verify-site.mjs`（sitemap 646）均通過，截圖已看過。

### 2026-11-26 Claude／Codex 協作檢查

- Claude Code 與 Codex CLI 0.172 共用 `AGENTS.md`，並跑同一組 `scripts/hooks/`。Codex 的設定在 `.codex/hooks.json`；`lint-edited.mjs` 能從 Codex 的 apply_patch 內容取出檔名。`npm run review:codex` 會用唯讀沙箱請 Codex 審查，報告存到忽略的 `artifacts/review/`。
- `npm test` 98 項、lint、`tsc --noEmit`、`npm run build`、`git diff --check` 都已通過；build 重新產生了 `public/sw.js`／workbox。新的 `tests/hooks.test.mjs` 涵蓋：兩種 hook 輸入格式、兩邊 hook 設定一致，以及 lint hook 實際擋下違規檔。
- Claude 端實測：寫入含 `localStorage` 的暫存檔時，PostToolUse 回報 `culua/no-direct-storage` 並擋下，暫存檔已刪除。Codex 端實測：`codex exec` 做同樣的修改時沒有出現 hook 回饋，因為專案 hook 要先在 Codex `/hooks` 由使用者信任；這一端尚未驗證成功。
- 第一次對未提交變更執行 `npm run review:codex`，Codex 回報兩項 P2，經查證都成立（修正見下一項）：`scripts/feature-map.json` 的 navigation／language／home 步驟用 `.desktop-nav`，但它在手機寬度隱藏（`app/globals.css`），所以 `--mobile` 必定失敗；換頁播放檢查只比對曲名，偵測不到 YouTubePlayer 被重新掛載。另以 `--commit ee65e29` 執行一次，結果是無缺陷。
- 上述兩項 P2 已修正：`scripts/drive.mjs` 新增 `nav` 步驟，桌機點 `.desktop-nav`，手機改從選單開啟；換頁檢查會先標記 `.player-video iframe`，換頁後要求仍是同一元素。另依 Codex 的第三項發現，同源 console error 現在會讓該功能失敗，已知雜訊可在 `allowConsoleErrors` 列出。`npm run build` 後以 `npx next start -p 3100` 執行 `node scripts/drive.mjs`：桌機 16/16、`--mobile` 16/16 通過，截圖和 `report.json` 存在被忽略的 `artifacts/verify/`。iframe 標記檢查沒有用刻意重新掛載的反例驗證過。Claude 另外以同一台 3100 伺服器重跑 `home`、`player-keeps-playing-across-routes`、`language`，桌機與 `--mobile` 都是 3/3 通過；手機截圖顯示經選單換到 `/timeline` 後，播放列仍是「夢追い人」且在播放中。`next dev` 下互動步驟會出現假性失敗（點擊早於 hydration、重新編譯造成 page error），所以以正式 build 為準。
- 反例實測：在暫存檔加入 `useEffect`、`setTimeout`、`window.localStorage`、`'use client'` 匯入 `supabaseServer`、在 `<YouTubePlayer>` 加 `key`、changelog 註解、無理由的 eslint-disable，各自觸發對應的 `culua/*` 規則；`tests/architecture.test.mjs` 回報 client → `supabaseServer.ts` 的匯入鏈與 `SUPABASE_SERVICE_ROLE_KEY`。暫存檔都已刪除。
- Codex review 的 P1 已修正：`.codex/hooks.json` 的 PostToolUse matcher 原本是 `Edit|Write`，但 Codex 0.172 改檔案用的是 `apply_patch`（執行檔裡的工具名稱有 `exec_command`、`apply_patch`，沒有 `Edit`／`Write` 的別名），所以 Codex 改檔時 lint hook 不會啟動。現在 matcher 改為 `apply_patch|Edit|Write`。`tests/hooks.test.mjs` 新增一項，確認兩邊的 matcher 都涵蓋各自代理的改檔工具；把 matcher 改回舊值時，這項測試會失敗並指出缺了 `apply_patch`。`npm test` 共 99 項通過，`git diff --check` 通過。上一項提到 Codex 端沒有 hook 回饋，除了尚未在 `/hooks` 信任設定，這個 matcher 也是原因之一；修正後仍需使用者在 Codex `/hooks` 重新信任，再用一次真實 `apply_patch` 驗證，本輪尚未驗證。透過 `exec_command` 執行 shell 指令改檔不會觸發 hook，由 Stop hook 與 `npm run check` 補足。

### 2026-10-30 角色配色與初期造型校正

- 依後續使用者附圖修正輪廓：MEDA 側髮縮薄、移除兩側尖尾，保留單束高馬尾；CULUA 增加後頸三束短狼尾；NEUN 增加兩側角、蝴蝶結中心與垂帶。以本機三視圖工具檢查白光與舞台色光，截圖為 `.archive-private/live-house-qa/hair-corrections.jpg`；屬 AI 視覺檢查，待真人驗收。

- 依序校正 NEUN、MEDA、CULUA，保留 Q 版比例與原有 rig。NEUN 依[指定肖像](https://hololist.net/wp-content/uploads/2024/08/neun-portrait-66.jpg)改為非金屬銀白長髮、白色外套與灰紫裙，增加耳側捲髮、頭飾、玫瑰和蝴蝶結；MEDA／CULUA 依 [RK Music 初期官方圖](https://hd.gree.net/jp/ja/news/press/2024/0514-01.html)改為莓紅／深藍髮及各自白黑／炭灰紫服裝。配色為目視近似值，不是官方色票。
- 將髮、服裝、袖、襪、鞋、飾件分成角色材質設定，額前貼面使用明確 sRGB 貼圖；只有硬體扣件使用金屬材質。白光檢查發現 MEDA 白色上身被黑內層遮住，以及 MEDA／CULUA 後腦露出頭部底色，均已修正。既有 appearance、保存版本 2、草稿、素材來源與播放／走位／全螢幕邏輯未改；新增三語「造型參考」連結，不把參考圖作為遠端執行時貼圖。
- 使用已讀取的 [threejs-materials skill](https://github.com/full-stack-skills/threejs-skills/blob/main/skills/threejs-materials/SKILL.md) 與 Three.js 材質文件。新增可重跑的 `node scripts/preview-character-looks.mjs [port]`，只綁定 `127.0.0.1`，固定檔案白名單，直接使用正式角色 factory／mixer；單一 WebGL context 輸出三人正面、60 度與背面，可切白光、紫橘光和動畫，不連接資料庫。
- `npm test` 87 項、lint、TypeScript 通過。新增 raycast 取樣核對實際服裝表面面積、後髮覆蓋、髮材質非金屬及貼圖色彩空間；保留單一 iframe、快照、匯入／匯出、動畫待機、減少動態與資源釋放回歸。AI 瀏覽器已檢查三人白光／色光三視圖及動畫；白光／紫橘光截圖保存在忽略的 `.archive-private/live-house-qa/looks-white.jpg`、`looks-colored.jpg`。這是 AI 檢查，未取得真人造型驗收。
- 正式 build、`git diff --check` 及 QA 腳本的額外 ESLint 通過。`npm start -- --port 3007` 後 `verify-site.mjs`／`verify-release.mjs` 通過，仍為 422 場、639 曲名、3,131 演唱與 647 sitemap entries；來源時間為 `2026-10-25T02:39:18.530Z`，不宣稱目前即時資料。`verify-content.mjs` 成功讀取官方作品與發行商，當次同期新聞為空。build 仍有 Browserslist 過期提示，不宣稱依賴無漏洞；PWA 檔由 build 產生。
- 正式模式實際檢查換曲、NEUN 主唱鏡頭、三人同台、暫停、375px 手機及全螢幕入口；手機全螢幕原片為 202×202、只有一個 iframe，普通手機版未水平溢出。日英造型參考文案與原素材來源同時顯示，最後回到繁中並暫停第六首三人段。頁面 console 未讀得 warning/error。減少動態與舊資料相容由既有測試覆蓋，沒有切換實機作業系統偏好，也沒有重播整場 24:23。
- 規格／標準兩軸審查沒有剩餘 P1／P2。檢閱網址 `http://localhost:3007/live-house`；未部署、未寫正式歌庫、未新增付費服務。角色三視圖工具為 `http://127.0.0.1:3010`，關閉後可用前述指令重開。

### 2026-10-25 六曲演出與全螢幕

- 六首完整官方 MV，先 MEDA／CULUA／NEUN 各自獨唱，再依同順序三人同台，總長 24:23。新增三首的作者、時長及當次可嵌入狀態已在規劃時讀取 YouTube 公開資料；播放可用性仍由 YouTube 當下決定。舊草稿不會自動換成六曲。
- 劉海改為貼面曲面與本機材質；保留後髮與髮飾。角色以 AnimationMixer 混合踏步、小跑、揮手與輕跳，路徑與肢體分開；每人時序依 ID／seed 決定，換曲在新站位短暫淡入以避免穿身。暫停落地待機，減少動態／強度零仍更新主唱站位。追光跟隨主唱，紫橘掃光與光束同向，只有主唱光源投射陰影。
- 參考社群 [threejs-animation](https://github.com/full-stack-skills/threejs-skills/blob/main/skills/threejs-animation/SKILL.md)、[threejs-materials](https://github.com/full-stack-skills/threejs-skills/blob/main/skills/threejs-materials/SKILL.md)、[threejs-lights](https://github.com/full-stack-skills/threejs-skills/blob/main/skills/threejs-lights/SKILL.md)，不是付費生成或舞台藝術專用服務。沒有新增依賴、雲端寫入或部署，保存版本仍為 2。
- `npm test` 86 項、lint、TypeScript 通過；最後的全螢幕取消回應修正另重跑 Live House 15 項通過。測試涵蓋六曲去重與最後停止、角色路徑間距／跳躍落地、真實 mixer 回到待機、貼面材質、減少動態換位、背景停繪與清理；原生全螢幕、拒絕後劇院備援、Escape 焦點、離頁／返回及延遲請求由 DOM 邊界測試驗證。
- AI 瀏覽器在開發模式實際檢查獨唱／三人同台、前額與側髮、走位、輕跳、追光與掃光；375×812 繁中／日文／英文、全螢幕歌單展開、按鈕與 Escape 返回均可操作。手機全螢幕舞台 canvas 約 374×527，原片 202×202，控制列底端約 594、原片從約 600 開始，未重疊或水平溢出。這些是 AI 檢查，尚未取得真人繁中驗收；未切換實機減少動態偏好。
- 正式 build、`git diff --check` 通過，使用 `npm start -- --port 3007`；`verify-site.mjs`／`verify-release.mjs` 通過，仍為 422 場、639 曲名、3,131 演唱與 647 sitemap entries。回應來源時間為 `2026-10-24T15:07:24.060Z`，不是本輪即時保證。`verify-content.mjs` 成功讀取官方作品／發行商，當次同期新聞為空，不外推為官方沒有新消息。build 保留 Browserslist 過期提示及既有依賴 audit 限制；PWA 檔由 build 產生。
- 正式模式匯入六首各 6 秒的測試場次，不手動跳曲即從前三首單人播到三人段，最後停在「本場已結束：Engelslied」；iframe 始終只有一個，播放器 widget 身分未變。之後確認還原完整 24:23 預設，檢閱第四首三人段與 1440×1000 全螢幕，最後暫停供檢閱。未將短片段測試宣稱為完整 24:23 實播；正式版 console 未讀得 warning/error。拒絕 Fullscreen API 的備援與延遲回應由 DOM 測試模擬，未強制變更實機瀏覽器設定。
- 規格與標準兩軸唯讀審查後，修正減少動態換曲未套站位及交換位置穿身，複查沒有剩餘 P1／P2。可從 `http://localhost:3007/live-house` 檢閱；本輪仍未部署或操作正式資料。

### 2026-10-24 3D 萬聖節改版

- 舞台改用按需載入的 Three.js `0.186.1`／型別 `0.186.0`；程式建立三位立體角色、南瓜、枯樹、月亮、薄霧與階梯。大型舞台搭配預設關閉的編輯抽屜；共用播放器仍是同一個 iframe。沒有新增付費服務、正式資料寫入或部署。
- `npm test` 84 項通過，包含必填終點、版本 1 遷移、版本 2 匯出入、缺漏定位、直接呼叫 `startLive` 防護、三首順序與最後停止、終點／自然結束去重、快照、播放器回歸。使用真實 Three.js 幾何測試角色體積、差異與資源釋放；模擬 GPU 邊界驗證背景／減少動態停繪、初始化失敗回收及重複清理。非法匯入會開啟抽屜並聚焦錯誤。Windows 正常隔離模式可執行；另試 `--test-isolation=none` 時兩個 DOM 檔的全域 hooks 衝突，未採為通過結果。
- `npm run lint`、`npx tsc --noEmit`、`npm run build`、`git diff --check` 通過。正式模式 `npm start -- --port 3006` 的 `verify-site.mjs`／`verify-release.mjs` 通過：422 場、639 曲名、3,131 演唱、647 sitemap entries，來源讀回時間 `2026-10-24T15:07:24.060Z`。`verify-content.mjs` 成功讀取官方作品及發行商，當次沒有符合的同期新聞；不代表官方沒有新消息。build 保留 Browserslist 過期提示，PWA 檔案由 build 產生。
- AI 瀏覽器以 1440×1000、375×812 檢查繁中／日文／英文、主唱鏡頭、換曲換人、抽屜及 Escape 返回焦點，未見水平溢出。桌機舞台約 1123×700、佔主要區域約 80%；手機 canvas 約 344×486（舞台外框約 488 高），原片 320×202 在下方，桌機原片約 235×202。三首切換後仍只有一個 iframe。繁中同樣是 AI 操作，尚未取得真人驗收。
- 正式 build 的 AI 瀏覽器連續大幅拖曳兩側及上下、滾輪縮放，鏡頭維持舞台前方；全景／主唱／重設按鈕可用。實播發現換片送出的舊 PAUSED 事件會誤暫停新曲，已改為新請求收到 PLAYING 後才接受 iframe PAUSED，並加入回歸。匯入三首各 6 秒的本機測試場次後，不手動跳曲即自動到 NEUN，再顯示「本場已結束」，全程單一 iframe。之後還原完整 11:33 預設並暫停；未宣稱連續完整 MV 實播。正式版本 console 未讀得 warning/error。
- WebGL 不可用、儲存失敗、系統減少動態與背景停止繪製由 DOM／runtime 測試模擬；沒有切換實機作業系統偏好。真人繁中驗收尚待進行，AI 日英文檢查不等於真人新手驗收。依賴仍有 npm audit 警示，不宣稱無漏洞。本輪本機檢閱網址為 `http://localhost:3006/live-house`；未部署。

### 2026-10-24 Live House 本機完成

- 新增 `/live-house` 的公開歌庫選版、外部 YouTube 片段、主唱與其他登台角色、三語編輯、2D 舞台、本機頭像及圖片取色、IndexedDB 保存與 JSON 匯入／匯出。舞台使用程式規則，沒有新增付費服務、資料庫寫入、migration、sync、還原或部署。
- `npm test` 的 77 項測試、`npm run lint`、`npx tsc --noEmit`、`npm run build` 與 `git diff --check` 通過。新增回歸涵蓋格式／時間／角色引用、重複歌曲排序、主題與配色、開演快照、有限佇列、片段只結束一次、延遲舊結束事件、緩衝後自然結束、唯一 iframe、儲存失敗和跨頁保存佇列。build 仍有 Browserslist 資料過期提示，未更新套件或宣稱無 audit 警示；PWA 檔案由 build 產生，沒有手改。
- 本機 `npm start -- --port 3005`；`node scripts/verify-site.mjs http://localhost:3005` 與 `node scripts/verify-release.mjs http://localhost:3005` 通過。公開投影仍為 422 場、639 曲名、3,131 演唱；首次來源時間為 `2026-10-23T14:40:09.808Z`，最後讀回為 `2026-10-24T13:48:19.416Z`，保留查詢時間而不宣稱即時資料。Sitemap 從 646 增為 647，新增的是工具入口，不含本機場次。已將 `verify-site` 的歷史固定數字改為核對公開主要頁及實際歌曲索引，並讓兩個檢查腳本包含 Live House。
- AI 瀏覽器在開發及正式 build 實際驗證新增表演者、歌庫選版、外部片段、登台角色、文字主題、圖片取色、匯出後驗證匯入、預設取消焦點及重開還原。800×600 測試圖確實縮為 512×384；錯誤終點保留原輸入並聚焦提示；鍵盤排序後焦點留在可操作按鈕。開演後改草稿不改演出快照，片段到終點自動前進，最後停止。瀏覽器 console 未讀得頁面錯誤。
- 繁中／日文／英文均檢查 375px 與 1440px，未出現水平溢出。正式版原片 iframe 在手機為 200×200、桌機約 355×201，並保持單一播放器。強度零已實際確認停用動態；系統減少動態分支有 CSS 支援，但本輪未切換作業系統偏好。自動播放受阻／嵌入錯誤與儲存失敗另由 DOM 測試模擬，不宣稱所有真實瀏覽器與影片都可播放，也不將 AI 三語檢查當成真人新手驗收。

可從 `http://localhost:3005/live-house` 檢閱本機結果。正式站尚未部署本輪功能，真人操作與個別影片的可嵌入性仍需依實際使用確認。

### 2026-10-23 發布前複驗

- 接續既有未提交改版，包含後台四區、三語、確認卡、完整分頁缺漏查詢、展示模式、公開直播歌單及更新保留播放狀態。未執行 migration、sync、匯入或還原。
- `npm test` 因 Windows 沙箱子程序 `EPERM` 未能啟動測試；改用 `node --test --test-isolation=none tests/*.test.mjs`，71 項全部通過。lint、TypeScript、production build、差異檢查通過。build 以獲准的沙箱外執行方式完成，仍有 Browserslist 資料過期提示；沒有更新相依套件，也不宣稱無 audit 警示。
- 以 `npm start -- --port 3004` 啟動正式模式；`node scripts/verify-site.mjs http://localhost:3004` 通過。歷史 sitemap 預期 646 本次仍成立，為 639 個曲名頁加七個主要頁面。
- 新增可重跑的唯讀 `node scripts/verify-release.mjs <網址>`，本機通過：422 場直播、639 個曲名、3,131 筆演唱，公開索引與單場歌單數量／時間連結一致，公開 DTO 精確欄位白名單、canonical、robots、sitemap、管理頁 noindex 及 private/no-store、匿名管理／缺漏／匯出／備份 API 401。第二次讀取的來源時間更新至 `2026-10-23T14:40:09.808Z`，確認既有快取會重新查詢；不以首次回應宣稱即時資料。
- `node scripts/verify-content.mjs` 成功讀取官方發行與發行商來源；當次消息索引沒有符合的同期消息，不外推為官方沒有新消息。瀏覽器存取未獲授權，本輪沒有新增瀏覽器、真人協作者登入或真實圖片 OCR 驗收。

### 2026-10-23 正式發布確認

[PR #6](https://github.com/Samel0731/culua_song_list/pull/6) 已合併為 `30e7495cb82df714232075d7147645ff15b888a5`。PR 的 [Product checks 39972429488](https://github.com/Samel0731/culua_song_list/actions/runs/39972429488) 與合併後 [main 檢查 39972830132](https://github.com/Samel0731/culua_song_list/actions/runs/39972830132) 全部成功，包含 Node 22 的預設 `npm test`、lint、TypeScript 及 build。Netlify 預覽成功，預覽站 `verify-site` 通過；既有 GitHub 整合隨 main 更新發布正式站，未透過管理頁變更設定。

正式站原先 `/admin/demo` 為 404，發布後為 200。`node scripts/verify-release.mjs https://culuasonglist.netlify.app` 全部通過，來源時間為 `2026-10-23T14:51:39.420Z`；422 場、639 曲名、3,131 演唱及646筆 sitemap 保持一致。公開索引與 `z65138fhtm8` 單場歌單的數量／時間連結、公開白名單、頁面 canonical、robots、管理頁 noindex／private/no-store、匿名後台 API 401 均已從正式網址讀回確認。部署包含既有 OP／ED 解析修正；沒有重跑 worker 或變更自動發布設定。

可直接從正式 [展示後台](https://culuasonglist.netlify.app/admin/demo) 測試假資料，從 [直播歌單](https://culuasonglist.netlify.app/songs?view=streams) 查看公開內容。正式 owner／第二協作者登入及真實 OCR 新介面仍需真人驗收；七個實際成功試運轉日與 owner 決策、每月用量及 Search Console／策展發布仍未在本輪驗證。Git 命令列推送缺少可用登入流程，改用已連線 GitHub 外掛；發布前核對檔案樹雜湊與本機驗證版本一致。未提交本機設定截圖、金鑰或備份。

### 手機 Codex Cloud 接手

先讓完成的程式碼進入 GitHub `main`，手機雲端才取得已發布版本；本機未提交修改、`.env.local` 與本機對話不會因此自動變成雲端工作。接手時先讀 README、AGENTS 與本文件的最新有日期紀錄。

1. 在網頁或桌面版選擇 Work in → Cloud → Select environment → Create environment，選取 `Samel0731/culua_song_list`。若要求 GitHub 連線，由帳戶擁有者完成授權。
2. 要求 Node.js 22+、使用 npm/package-lock，安裝執行 `npm ci`。使用上方完整檢查指令；啟動預覽用 `npm run dev -- --hostname 0.0.0.0 --port 3000`。閱讀展示頁 `/admin/demo` 不需要正式憑證。
3. 一般程式碼工作保留 `ARCHIVE_DATA_SOURCE=sheet`，或使用 bundled fallback；無需複製本機 `.env.local`。正式 service role、備份金鑰、worker key 與 owner token 繼續保留原部署服務。雲端需要資料庫特有功能時，另由 owner 配置該工作真正需要的最小權限，勿貼入對話或提交 Git。
4. 檢查環境設定與實際安裝／測試結果，再選 Publish。網路需允許 npm 安裝套件；唯讀官方內容檢查另需對應來源域名。保留既有免費方案與成本限制。
5. 手機開啟 Codex，選擇已發布環境並建立工作。同一雲端工作可跨裝置續用；新工作使用環境範本，重要修改仍需提交 GitHub。這個本機 chat 不會因此被轉移。
6. 手機任務可寫：「在 Samel0731/culua_song_list，先讀三份專案文件並確認 main；完成這項修改，跑測試、lint、TypeScript、build 與差異檢查，建立 PR。不要操作正式資料、自動發布或金鑰。需要部署時先核對 CI，再合併並執行 node scripts/verify-release.mjs https://culuasonglist.netlify.app。」

依 [OpenAI Cloud environments 官方文件](https://learn.chatgpt.com/docs/environments/cloud-environments)於 2026-10-23 核對。這是專案接手設定說明，本輪未建立或發布使用者帳戶中的 Cloud 環境。

### 有日期的外部證據

2026-10-10：PR #4 合併為 `002d1477bf91fd1e2ee977d15923050258834e23`，Netlify deploy `6aca53f56a59be00080e2d14` 發布，正式來源為 Supabase。正式 owner Google OAuth 成功；匿名 admin／私人圖片 API 為 401 與 private/no-store。YouTube key、GitHub 工作閘門已設定；Actions `38062304452` 成功、用量六單位、發布零筆、七天加密 artifact 已驗證。這不是未來排程成功或目前設定的保證。

當時匯入基準：639 個曲名、658 種歌曲／歌手、3,131 筆演唱、422 場直播、8 筆私人待補。owner 同專案備份還原成功且成員保留；圖片雜湊比對成功。遠端 migration 歷史為九筆，包含 owner 綁定與四筆可靠性修正；不可僅依本地檔名推定遠端版本。

真實日英 setlist 圖曾量測一張：去除空格後 4/10 正確、1 誤字、5 漏辨；人工校正十首送審，沒有補造歌手或時間。不可外推整體 OCR 準確率。真實留言 OP／ED 日文引號與數字曲名修正，重跑為 9／7 候選、零發布，演唱數維持 3,131；解析修正的後續部署未由此證明。

試運轉起點 `2026-10-10T15:07:17.116324Z`。須完成七個實際成功日與 owner 決策才可開自動發布，不能只等日期經過。

### 2026-10-13 本機改版

上一輪完成四區後台、三步驟整理、三語、OCR 逐首校正及草稿／衝突流程；61 項測試、lint、TypeScript、build 和桌機／375px 展示檢查通過。此次新增確認卡、缺漏總覽、公開直播歌單、清單更新與三份文件整理。新增後可核對已儲存欄位、來源與缺漏；逾時確認會定位同一筆資料，發布後繼續編輯會前往公開演唱紀錄。尚未部署、未修改正式資料、自動發布保持既有設定。

### 2026-10-14 完成本輪本機驗證

- 69 項回歸測試全部通過，包含完整分頁缺漏查詢、公開白名單、儲存後讀取失敗、逾時收據定位與清空新增表單、已使用演唱順序阻擋發布、發布後編輯定位及刷新保留播放狀態。`npm test` 的隔離子程序曾受 EPERM 阻擋，使用專案允許的 `node --test --test-isolation=none tests/*.test.mjs` 完成。
- ESLint、`npx tsc --noEmit`、Webpack production build、`git diff --check` 通過。build 仍提示 Browserslist 資料過期，未為此變更相依套件。根目錄 Markdown 僅保留 README、AGENTS、PRODUCT_SETUP，本機文件連結檢查無失效。
- 使用 headless Edge 實際操作假資料：繁中／日文／英文各在 1440px 與 375px 完成新增直播、核對、建立候選、補欄位、儲存、發布及展示歌單預覽；切換語言保留輸入，沒有水平溢出、頁面例外或正式 admin API 寫入。日英前台另以固定歌單測最新場零歌曲、前一場、搜尋空結果、重新整理及瀏覽器返回。
- 日英各完成逾時確認與儲存後讀取失敗、模擬 OCR 逐首校正、無效時間就地提示與焦點；確認對話框包含對象及影響，起始焦點為取消，Tab 切換與 Escape 關閉通過。這是 AI／自動化檢查，未重新量測真實 OCR 辨識率。
- 本機 HTTP 唯讀檢查：匿名 `/api/admin/quality` 為 401 且 private/no-store；無效公開影片 ID 為 400；`/api/archive/streams` 為 200，讀得 422 場且當次未退回舊快照，未回傳成員、私人圖片、原始留言或操作錯誤欄位。這不是正式部署驗證。

同日收到繁中使用者回饋：「四個選單頁面看起來一樣」。確認功能原本有切換，但共用頁首與跨頁儲存結果造成辨識困難；改為各頁獨立標題與用途說明，切換後定位頁首，儲存卡限所屬區域，展示設定移到功能下方，管理區補上空資料提示。三語在 1440px／375px 的四個選單共 24 次瀏覽器切換通過，沒有水平溢出、頁面例外或正式 admin API 寫入；71 項回歸、lint、TypeScript、build 與差異檢查通過。

預覽另外發現組合歌單快取超過 Next.js 2 MB 上限，改為快取必要來源欄位，再投影公開歌單。當次快取 872,586 bytes，連續兩次公開讀取的查詢時間相同，422 場資料可重用 300 秒快取；維持發布後失效與公開白名單。

繁中可從 `http://localhost:3002/admin/demo` 測試假資料；前台入口為 `http://localhost:3002/songs?view=streams`。連接埠依本機啟動方式可變，正式 Google 登入須使用已設定的 callback origin。已收到並處理選單辨識回饋，完整真人操作任務仍待完成，不宣稱真人新手驗收完成。

仍需真人第二協作者 Google 登入、實際圖片 OCR 新介面驗收、七天工作人工觀察、每月用量及 Search Console／策展發布檢查。相依套件曾有 audit 警示，不宣稱無漏洞。

### 繁中實測任務與日英文檢查

你使用本機 `/admin/demo` 的協作者角色，依序：新增直播 → 核對確認卡 → 建立缺歌手／時間的候選 → 在該場找到並修正 → 儲存後發布 → 預覽展示歌單。再試切換語言保留草稿、逾時後確認，以及儲存成功但清單讀取失敗。每輪可重設，不寫入正式資料。

回報「任務、卡住位置、看到的文字、預期結果、是否需要提示」即可，不需提供帳號個資。目前只收到選單辨識回饋，完整繁中操作實測仍待完成；你不是獨立新手樣本，不外推其他人的上手能力。日英由 AI／自動化檢查流程、長文案、375px、鍵盤、焦點與狀態播報，不稱真人測試。
- 本次髮型修正後重新執行：87 項測試、lint、TypeScript、build、差異檢查及本機 `verify-site.mjs http://localhost:3007` 通過。

### 2026-10-30 表演與自動攝影示範

- 單人以 24 秒通用循環走位、踏步、揮手及輕跳，鏡頭在停穩段推近，走位／跳躍維持全身；三人共用時間進行主唱招手、側後方回應與同步跳躍。尚無人工歌曲段落標記，不宣稱跟拍。
- 新增三語「自動攝影」開關；選固定視角或拖曳後交回手動，按開關恢復。暫停、減少動態與強度零不自動運鏡。狀態不寫入專案，未改播放器。
- 示範檢查：88 項測試、lint、TypeScript、build 及 3009 本機網站檢查通過；瀏覽器確認單人／三人曲切換、固定視角停用與按鈕恢復自動攝影，iframe 保持 widget2。手機構圖檢查發現側邊裁切，已加寬直向視野並使自動鏡頭置中；此修正另重跑完整檢查。尚未逐首標記或觀看整場，尚待使用者真人驗收。
- 最終直向視野修正後：88 項測試、lint、TypeScript、build 再次通過。3009 已重啟新版；瀏覽器可開始單人演出，最後三人複查遭瀏覽器輸入逾時中止，因此不宣稱完成最終手機三人視覺驗收。

### 2026-10-31 自動攝影排程修正

- 發現自動鏡頭 `controls.update()` 的 change 事件會在繪製中排入下一幀，繪製尾端又無條件新增另一幀，造成多條 RAF 迴圈且無法完整取消。尾端改用同一個去重 invalidate，最多保留一個待執行回呼。自動攝影預設關閉，仍可手動開啟；未移除角色動畫與鏡頭功能。
- 修正後 88 項測試、lint、TypeScript、build、git diff --check 與 `verify-site.mjs http://localhost:3011` 通過。未測得實機 FPS 或長時間 GPU 數據，不宣稱已完成流暢度真人驗收；瀏覽器工具無法關閉舊示範分頁。請關閉舊演出分頁後使用 3011 修正版，避免舊迴圈繼續消耗資源。

### 2026-10-31 桌機優先測試版發布準備

- 依使用者決定加入繁中／日文／英文測試版標示，取代頁首 VIRTUAL CONCERT 小字，不擴大標題區；自動攝影預設關閉。未部署或合併。
- 發布驗收已確認 Chrome 375px 無水平溢出、普通原片 320×202、劇院備援 202×202、Escape 返回入口焦點及唯一 widget2。匯出檔已實際下載；匯入重開、完整六曲不間斷實播與實體手機驗收尚未完成。使用者選擇桌機優先測試版，不將這些項目記為通過。
- 已讀取 [RK Music 官方二創規範](https://rkmusic.jp/guideline/)（2026-10-31）：個人非營利創作須遵守規範，避免官方誤認、註冊商標及第三方權利侵害；該規範不代表第三方素材或所有音樂用途均獲授權。保留現有來源及非官方聲明，未代為聯繫或取得個別授權。
- 發布流程：日常開發先併入 `dev` 並推送，累積後由站長決定發布時，才開一個 `dev` → `main` 的 PR，以 merge commit 合併，只部署一次，再把 `dev` 快轉到 `main`。只有 `main` 會部署網站，含 `netlify.toml` 的其他分支會略過建置，且 `verify` 通過才能合併。分支不隔離資料庫，從 `dev` 登入正式後台仍會寫入正式資料。先在本機正式 build（`npx next start -p 3100`）檢查播放器、開始播放、下一首、最後停止、JSON 還原與 PWA 更新，再核對 CI／部署連動後合併；保留上一版本可回退。正式上線後執行 verify-site／verify-release，另確認播放器與網站前後台可用；不重跑 migration、worker 或正式資料寫入。
- 本輪 88 項測試、lint、TypeScript、build、git diff --check 及 `verify-site.mjs http://localhost:3014` 通過；HTTP 讀回確認頁首含「桌機優先測試版」。未將 HTTP 檢查當作手機或完整實播驗收。
