# VoiceWeaver 比賽演示與無障礙教學系統

這套系統讓你用 iPad 實拍和 4K 動畫素材在達芬奇裡做虛實混剪。iPad 實拍是用手指操作真實介面，4K 動畫則是逐幀算圖產生。兩邊用的是**同一套畫面元件和同一組彈簧物理**，所以實拍鏡頭和動畫鏡頭接在一起時，外觀和動態都對得上。

所有產出都放在 repo 根目錄的 `competition-deliverables/`。

## 三種模式（同一個網頁：`competition-deliverables/web-embed/index.html`）

| 網址 | 用途 | 畫面上有什麼 |
|---|---|---|
| `index.html`（預設） | **iPad 現場實拍** | 完整產品介面，全部跟著手指操作。沒有工具列、小人或背景音。橫拿顯示網頁版 B，直拿顯示 App 版 A |
| `?mode=tutorial` | App／網頁內的教學動畫 | `render(t)` 即時演算的自動循環播放。點一下會叫出播放／暫停、進度條和小人開關。解析度上限 1080p、DPR ≤ 1.5 |
| `?mode=render` | 給算圖腳本用 | 逐幀算圖的 motion-showreel 介面：`window.DUR`、`render(t)`、`READY` |

深淺色、玻璃效果（毛玻璃／不用毛玻璃）、透明度和模糊度**直接讀寫 VoiceWeaver 設定 › 偏好的同一組設定**，對應欄位是 `theme`（light／dark）、`material`（liquid 毛玻璃／flat 不用毛玻璃）、`glassTransp`、`glassBlur`。實拍時在演示的設定頁拖滑桿，App 本體會跟著變；反過來也一樣。網站部署在同一個網域時，兩邊靠 BroadcastChannel 和 localStorage 同步；放在 App 的 iframe 或 WebView 裡時，改用 postMessage 的 `vw:appearance`。

設定頁也可以從 VoiceWeaver 本體開啟：設定 › 🎬 功能介紹與螢幕錄影 › 「比賽演示（iPad 實拍）」或「教學動畫」。

### iPad 實拍準備

1. 用 iPad Safari 打開 `https://timchien918.github.io/VoiceWeaver-Web/competition-deliverables/web-embed/`
2. 按分享 › **加入主畫面**，之後從主畫面圖示開啟，就是沒有網址列的全螢幕。
3. 所有按鈕和滑桿的觸控範圍至少 48×48 px。滑桿是 1:1 跟手，不經過彈簧延遲，ProMotion 120Hz 下也會跟得上。
4. 切換深淺色時會用約 1 秒柔和漸變，避免相機測光跳動。
5. 背景環境音在實拍模式下完全不播放，只有點擊音效。點擊音效也可以在 設定 › 偏好 › **操作音效** 一鍵關掉。
6. 拍攝期間會盡量保持螢幕不休眠（使用 Wake Lock）。

## 算圖（M1 MacBook Air）

```bash
npm run demo:setup        # 第一次：安裝 Vite / Playwright Chromium
brew install ffmpeg       # 需要 ffmpeg 與 ffprobe

npm run render:preview    # 1080p 30fps 快速預覽 → competition-deliverables/preview/
npm run render:master     # 4K 60fps 正式素材 → competition-deliverables/
```

- **單一瀏覽器、循序算圖（concurrency = 1）**：每一幀截圖後直接用 pipe 餵給 FFmpeg，不會在硬碟留下 PNG 暫存檔。
- 只算一部分：`node competition/scripts/render.mjs --master --only=ui,phone`，可選的項目有 `mix`、`stage`、`ui`、`phone`。
- 只測一小段：`--from=33 --to=47`
- 不要 ProRes：`npm run render:master:no-alpha`
- 時間參考：在雲端的 1080p 預覽約每秒 3–4 幀，M1 跑 4K 會更慢。完整 master 有 6 道算圖（約 2.6 萬幀），建議睡前開跑。

### 產出（給 M3 免費版達芬奇）

```
competition-deliverables/
├─ full-master/full_complete_demo_4k.mp4      完整動畫參考版（舞台＋手機特寫，有人／無人段落交替）
├─ clips-16x9/
│  ├─ with-figures/stage_figures_*.mp4         有人物指向版：小黑人／小白人圍著螢幕介紹（各章節）
│  └─ ui-only/ui16_*.mp4、ui16_full_alpha.mov  無人物純介面版：介面滿版，沒有舞台邊距；ProRes 4444 圓角外透明
├─ clips-phone-vertical/phone_*.mp4、phone_rog5s_framed_alpha.mov   ROG Phone 5s 20.4:9（1694×3840）
├─ web-embed/                                  單檔網頁（PWA），可直接架設或嵌入 App
└─ manifest.md                                 每個檔案的規格，並標註有沒有人物
```

H.264 素材的規格是 3840×2160 UHD、CFR 60、8-bit yuv420p、bt709、CRF 12、`-g 30 -keyint_min 30`、`+faststart`，音訊為 AAC 48kHz 320kbps。這組設定符合免費版達芬奇的上限，時間軸拖曳也順。

ProRes 4444 的 `.mov` 有透明通道，可以直接疊在 iPad 實拍畫面旁邊做位置、縮放和 3D 旋轉的翻飛效果。這類檔案很大，4K 60fps 大約每分鐘 8–10 GB。

影片不進 git（見 `.gitignore`），留在算圖的電腦上。

## 劇本（79 秒）

全片的角色、裝置、配色、字體與轉場規則固定在 [STYLE.md](STYLE.md)（元素表）。算完後執行 `npm run check:preview` 或 `npm run check:master` 做三步抽幀自檢。


**人物與畫面規則**
- 全片固定 2 位剪影人物（螢幕左右各一），依真實比例：55 吋顯示器（約 122×69 cm，落地架）旁站著約 170 cm 的大人，頭頂高過螢幕，畫面在大腿處裁切。
- 人只指向自己那一半的目標，手臂用兩段式 IK，手停在螢幕邊框，不會蓋住介面；實際點擊位置由螢幕上的箭頭與光圈標示。
- 手機特寫（11.0–15.8、40.0–43.4、67.2–72.0 秒）是推近的插入鏡頭，畫面裡沒有人。
- 無人物段落（19–33、54–64 秒）螢幕會在 3D 透視裡轉向並放大，到滿版時完全轉正成 2D 介面；回到有人物段落再沿原路縮回螢幕框。
- 音效只有 400–2000 Hz 帶通加壓縮器的短促操作音，沒有背景音、旁白或類似人聲的聲音。
- 配色跟 App 一致：Garden Teal＋Warm Amber（oklch），淺色／深色 × 毛玻璃／不用毛玻璃；視覺輔助的色盲友善改用 Blue-Teal／Amber-Orange，選取時加 ✓ 與粗框；低視力是黑底白字、#ffe600 重點、3px 白框，並強制不用毛玻璃。

| 時間 | 章節 | 小人 |
|---|---|---|
| 0–5 | 開場 | 有（揮手） |
| 5–19 | 圖卡：我／想要／喝水 → 朗讀 | 有 |
| 19–33 | 重組：碎詞 → 三個候選句 → 確認朗讀 | 無（滿版） |
| 33–54 | 設定 › 偏好：玻璃效果（毛玻璃 ↔ 不用毛玻璃，滑桿收合）、透明度／模糊度、深色 ↔ 淺色、視覺輔助 標準 → 色盲友善 → 低視力 → 標準 | 有 |
| 54–64 | 復健：錄音光圈、92 分 | 無（滿版） |
| 64–73 | 報表：週趨勢、右側抽屜 | 有 |
| 73–79 | 收尾 | 有 |

在 `competition/src/embed/timeline.js` 可以調整時間點、點擊位置和有人／無人段落，改 `TAPS`、`DRAGS`、`CAST_SEGMENTS` 這幾項即可。

## 原始碼

`competition/src/embed/`

| 檔案 | 內容 |
|---|---|
| `web.js` / `web.css` | 版本 B 網頁精簡版（側欄＋Bento） |
| `app.js` / `app.css` | 版本 A App 完整版（container units、clamp、safe-area、dvh） |
| `ui.js` / `ui.css` | 共用元件：滑桿、分段控制、聲波、分數環、圖表 |
| `timeline.js` | 劇本與 `stateAt(t)` |
| `live.js` | 實拍模式的手指控制器，輸出和 `stateAt` 同樣格式的狀態 |
| `bridge.js` | 對接 VoiceWeaver 設定 |
| `stage.js` / `figures.js` | 舞台、手機特寫、剪影小人 |
| `audio.js` | Web Audio：400–2000 Hz 帶通、壓縮器、固定增益，沒有語音 |
| `scripts/render.mjs` | 算圖管線 |
