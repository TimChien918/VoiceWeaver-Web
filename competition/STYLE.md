# VoiceWeaver 比賽影片 · STYLE.md（元素表 Element Sheet）

這份文件把全片的角色、裝置、配色、字體和轉場固定下來。改劇本或畫面前先看這裡，改完再用 `npm run check:preview` 確認沒有違反下面的規則。

程式位置：`competition/src/embed/`（畫面）、`competition/scripts/render.mjs`（算圖）、`competition/scripts/check-frames.mjs`（三步抽幀自檢）。

## 1. 角色

| 元素 | 規格 | 程式 |
|---|---|---|
| 剪影人物 | 無五官、無外框，直接站在螢幕左右兩側。全片固定 **2 位**（左右各一），手機特寫是插入鏡頭，畫面裡沒有人 | `figures.js` `Figure`、`stage.js` `Cast` |
| 顏色 | 淺色 `#000000`（小黑人），深色或低視力 `#FFFFFF`（小白人）。隨深淺色平滑反轉，切換完成時是純黑或純白 | `styles.css` `--sil` |
| 比例 | 依真實尺寸：55 吋顯示器（約 122×69 cm）旁站著約 170 cm 的大人。人物頭頂高過螢幕，畫面在大腿處裁切。自檢要求人物高度至少是螢幕高度的 1.15 倍 | `stage.js` `castLayout`、`PX_PER_CM`、`RIG_PER_CM` |
| 指向 | 只指向自己那一半的目標。手臂用兩段式 IK，手停在螢幕邊框，不遮住介面。實際點擊位置由螢幕上的箭頭與光圈標示。自檢要求手臂方向誤差 ≤ 12° | `figures.js` `armIK`、`solvePose` |
| 動作 | 開場與收尾揮手、指向、點頭、前傾。節奏放慢，彈簧不回彈（長輩友善） | `figures.js` `actionsFor` |

## 2. 裝置

| 元素 | 規格 |
|---|---|
| 展示螢幕（網頁精簡版） | 16:9，螢幕 960×540（設計單位），邊框 10，圓角 22／13，落地支架。無人段落放大成 1920×1080 滿版 |
| ROG Phone 5s（App 完整版） | 20.4:9，對稱微邊框、無挖孔。設計單位 412×934，直式母片 1694×3840 |
| iPad 實拍 | 預設開啟就是乾淨畫面：沒有人物、工具列、章節圓點或跳板圓鈕；所有可點元件 ≥ 48×48 px |

## 3. 配色（oklch，與 App `js/appearance.js` 相同）

| 角色 | 淺色 | 深色 | 色盲友善 | 低視力 |
|---|---|---|---|---|
| 背景 | `oklch(97.2% .007 85)` 暖白 | `#000` | 同左 | `#000` |
| 卡片 | `oklch(99.1% .004 85)` | `oklch(22.5% .004 230)` | 同左 | `#000` ＋ 3px 白框 |
| 文字 | `oklch(26% .012 230)` 炭灰 | `oklch(94.5% .006 85)` | 同左 | `#FFF` |
| 主色 | 花園青 `oklch(50% .075 195)` | `oklch(71% .08 190)` | 藍青 `oklch(49% .09 225)` | `#FFE600` |
| 強調 | 暖琥珀 `oklch(80% .135 72)` | `oklch(81% .13 72)` | 琥珀橙 `oklch(77% .15 62)` | `#FFE600` |
| 第三色 | — | — | 紫羅蘭 `oklch(56% .19 295)` | — |

規則：
- 一個畫面裡只有關鍵焦點用暖琥珀。
- 色盲友善和低視力的選取狀態不只靠顏色，一律加 ✓ 徽章與 5px 粗框。
- 低視力強制不用毛玻璃，動畫幾乎全關。

## 4. 材質

- **毛玻璃**：比照 Apple 材質。
  - 面板不透明度＝1 − 透明度滑桿
  - 背景模糊 0–48 px
  - 飽和度 180%
  - 1px 白色細高光邊
  - 背後有花園青、琥珀、天藍三團緩慢移動的色塊
- **不用毛玻璃**：完全不透明純色，沒有模糊，也沒有背景色塊。

## 5. 字體

系統字優先：`-apple-system`、SF Pro、PingFang TC，備援 Noto Sans TC。數字用 SF Mono。介面用大圖示、短字，沒有旁白字幕。

## 6. 鏡頭與轉場

| 轉場 | 規則 |
|---|---|
| 有人 → 無人（滿版） | 螢幕放大到 1920×1080，途中在透視裡轉 16°、俯仰 5°，並有一道高光掃過；到滿版時完全轉正成 2D，方便閱讀 |
| 無人 → 有人 | 同一條路徑反向，轉向相反 |
| 寬景 → 手機特寫 | 寬景往右轉 14° 並推近，手機從 −24° 轉入，落地時完全轉正 |
| 淺 ↔ 深色 | 約 1 秒的柔和淡換，避免實拍相機測光跳動 |
| 換頁 | 新頁彈簧進場，舊頁淡出；轉場以外的時間只會有一頁可見 |

## 7. 劇本與關鍵幀（完整版 297 秒）

完整分鏡在 [DIRECTOR.md](DIRECTOR.md)。全片由 `film.js` 驅動：
- 片頭 0–20 秒
- 主體 20–269.8 秒：原本 79 秒的操作示範切成 6 段，中間穿插 6 個滿版場景
- 片尾 269.8–297 秒

| 元素 | 規格 | 程式 |
|---|---|---|
| 交織絲線 | 6 股正弦「聲波」，花園青與暖琥珀交替。用 `pathLength=1` 的虛線逐段畫出，可收束成一條繩 | `scenes/brand.js` `Weave` |
| 嫩芽 | 一根莖加兩片葉，從絲線交會處向上長 | `scenes/brand.js` `Sprout` |
| 主 Logo | 交織聲波與嫩芽標誌，加上字標「VoiceWeaver 語織者」 | `assets/mark.webp` |
| App 圖示 | 圓角徽章，內有交織絲線與嫩芽 | `assets/appicon.webp` |
| 絲線轉場 | 0.9 秒斜向擦除，邊緣有 6 股絲線 | `filmview.js` `wipe` |
| 3D 裝置 | Blender Python 程序建模的 16:9 顯示器與 20.4:9 手機。片頭最後一格、片尾第一格都正對鏡頭，和 2D 舞台完全重合 | `blender/devices.py`、`scripts/blender.mjs` |
| 場景模組 | 每個滿版場景一個檔案，設計畫布 1920×1080／1080×2448 | `scenes/*.js` |

示範段落原本的關鍵幀，加上每個場景的邊界，都是分段算圖的切點（`render.mjs` 的 `FILM_SEGMENTS`）。

## 8. 聲音

只用 Web Audio 合成的短促操作音：
- 400–2000 Hz 帶通
- DynamicsCompressor 加固定 Master Gain
- 沒有語音、沒有背景音樂，全部自己合成，沒有版權素材

## 9. 算圖與自檢

- `npm run render:preview`：1080p 30fps。`npm run render:master`：4K 60fps。
  - 主要成品是 `full-master/VoiceWeaver_competition_4k.mp4`（297 秒），直式版是 `clips-phone-vertical/VoiceWeaver_competition_phone.mp4`。
  - 片頭、片尾另外輸出透明的 ProRes 4444 層：`clips-16x9/layers/opening_alpha.mov`、`closing_alpha.mov`。
  - 音軌用兩段式 loudnorm 正規化到 −14 LUFS，真峰值 −1 dBTP。
  - 單一瀏覽器，循序算圖，以 pipe 直接送進 FFmpeg。
  - 每個片段都從重新載入的頁面開始，片段之間不會殘留任何狀態。
  - 片段的指紋取自畫面狀態；沒變的片段直接沿用快取（`competition-deliverables/.cache/`），最後無損拼接再合成音軌。`--force` 會全部重算。
- 分層素材（ProRes 4444 透明）：
  - `clips-16x9/layers/figures_alpha.mov`：人物指向層
  - `clips-16x9/layers/device3d_alpha.mov`：3D 轉場層
  - `clips-16x9/ui-only/ui16_full_alpha.mov`：純介面層
  - `clips-phone-vertical/phone_rog5s_framed_alpha.mov`：手機層
- `npm run check:preview`／`check:master`：片長驗證加三步抽幀自檢，結果在 `competition-deliverables/checks/`。
  - 片長：ffprobe 確認 295–300 秒、有片頭片尾、響度 −14 LUFS、沒有全黑幀
  - A 每 10 秒抽一張
  - B 找出畫面差異最大處並逐格精抽，同時偵測單格閃爍
  - C 檢核清單：比例、人數、指向、色盲與低視力、殘影、預設畫面、48 px
