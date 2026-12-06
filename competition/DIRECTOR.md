# VoiceWeaver 比賽影片 · DIRECTOR.md（分鏡表 Treatment）

完整版片長 **297.0 秒**（60fps 共 17,820 幀），落在規定的 295–300 秒內。結構是：片頭 20 秒 → 主體 251 秒 → 片尾 26 秒。

全片由一條時間軸 `film.js` 驅動。每個鏡頭是下面兩種之一：
- `demo(a→b)`：原本 79 秒操作示範（`timeline.js`）的一段，有人物，以原速播放。
- `scene(id)`：獨立的滿版場景（`scenes/<id>.js`），沒有人物。

場景播放時，示範的時鐘停在暫停點。回到示範時，畫面從停下的那一格無縫接回去。

## 0. 參考的開源 Skills 與借鑑內容

| Skill | 借鑑內容（只取方法，不複製內容） |
|---|---|
| lemomo-ai/lemo-opuscar | 前 3 秒抓眼球、首尾呼應、一個招牌鏡頭、至少 4 種鏡頭運動、轉場用媒材本身（交織絲線掃過）；母帶響度 −14 LUFS、blackdetect、ebur128 檢查 |
| heygen-com/hyperframes | 分鏡表先行 → 每段一個場景模組，多個子 Agent 並行開發 → 統一組裝 |
| remotion-dev/skills | 每格只由時間 `t` 決定，不用 `Math.random`、不讀系統時鐘，固定種子 |
| wheresryan22/anatomy | 系統運作拆解用等軸視角：四階明暗、正確的前後遮擋順序、讀數與零件動作來自同一個模型 |
| Yusuke710/manim-skill | 復健分析分幕推導：波形 → FFT → Mel 濾波 → MFCC → DTW，每一步都由上一步長出來 |
| alexgreensh/anidoodle | 片頭的手繪感絲線與嫩芽生長（筆畫逐段畫出） |
| Blender Python（bpy） | 片頭與片尾的 iPad、ROG Phone 5s 立體翻飛，最後一格正對鏡頭，交接給 2D 介面 |

## 1. 分鏡與節拍（秒）

| 片段 | 時間 | 長度 | 內容 | 人物 |
|---|---|---|---|---|
| 片頭 opening | 0–20 | 20 | 0–3 秒先抓眼球：黑底上碎掉的詞「水…休息…現在…」，點出「想說的話，說不出口」。3–9 秒花園青與暖琥珀的絲線把碎詞織成一句話，嫩芽向上長。9–12 秒主 Logo「VoiceWeaver 語織者」。12–20 秒 Blender 3D：iPad 與 ROG Phone 在空間翻飛，鏡頭推近，最後正對螢幕（3D→2D） | 無 |
| demo | 20–39 | 19 | 示範 0–19：揮手開場、圖卡 AAC、手機特寫朗讀 | 有 |
| 情境 context | 39–67 | 28 | GPS/POI（附近的醫院、超商、公園）與拍照辨識（水杯 → 「喝水」），情境加入候選句 | 無（滿版） |
| 眼動 gaze | 67–93 | 26 | 前鏡頭偵測臉部 → 五點校正 → 視線游標停留 1.2 秒選取圖卡 → 組成句子朗讀 | 無（滿版） |
| demo | 93–107 | 14 | 示範 19–33：碎詞重組成三句候選，確認後朗讀 | 無（滿版） |
| 拆解 how | 107–135 | 28 | 等軸拆解：輸入（碎詞、語音、圖卡）＋情境（GPS、相片、時間）→ 語言模型重組 → 三句候選 → 確認 → 個人聲紋朗讀 | 無 |
| demo | 135–156.2 | 21.2 | 示範 33–54.2：設定裡的淺／深色、毛玻璃、色盲友善、低視力 | 有 |
| 無障礙 a11y | 156.2–182.2 | 26 | 低視力超大字、焦點框巡覽、`aria-live` 播報、震動波形、400–2000 Hz 帶通與壓縮器曲線 | 無 |
| demo | 182.2–192 | 9.8 | 示範 54.2–64：復健錄音與分數 | 無（滿版） |
| 分析 analysis | 192–236 | 44 | 分幕推導：波形 → FFT 頻譜 → Mel 濾波器組 → MFCC 熱圖 → DTW 對齊路徑 → 92 分 → 個人聲紋與每週進度 | 無 |
| demo | 236–245 | 9 | 示範 64–73：報表 | 有 |
| 求助 crisis | 245–265 | 20 | 長按求救 3 秒（圓環＋震動）→ 傳送位置給家人 → 聯絡卡片 → 撥號中 | 無 |
| demo | 265–271 | 6 | 示範 73–79：揮手道別 | 有 |
| 片尾 closing | 271–297 | 26 | 介面縮回 3D 裝置（Blender 反向）。絲線與嫩芽收束，呼應片頭。一句理念「讓說不出口的話，被好好聽見。」、雙版 Logo、指標收尾卡，最後柔和淡出 | 無 |

**招牌鏡頭**是片頭的碎詞被絲線織成一句話。片尾用同一組絲線收回 Logo，首尾呼應。

**鏡頭運動**共用到下列幾種：
- 推近，Blender 推向螢幕
- 拉遠，片尾
- 平移與視差，情境地圖
- 環繞，等軸拆解緩慢轉
- 跟焦，眼動游標

**轉場**一律是「絲線掃過」：花園青與暖琥珀兩股線斜掃 0.9 秒，新畫面在線後面露出來。片頭進示範、示範進片尾則用「3D 落定 → 2D」交叉淡換。

## 2. 場景模組規格（給每個子 Agent）

檔案放在 `competition/src/embed/scenes/<id>.js`，樣式放 `<id>.css`，由 `scenes/index.js` 登記。

```js
export default class ContextScene {
  static id = 'context';
  static dur = 28;                       // 秒，必須和上面的表一致
  constructor({ portrait }) {            // 只建一次 DOM
    this.el = h('div', { class: 'scn scn-context' });
  }
  render(lt, ctx) { … }                  // lt = 本場景 0..dur 秒；純函數，同一個 lt 永遠畫出同一格
  sounds() { return [{ t: 1.2, kind: 'tick' }]; } // 本場景的音效（audio.js 的種類：tap tick swoosh detent key step success speak chime）
}
```

- **設計畫布**：橫式 1920×1080，直式 1080×2448（ROG Phone 5s 20.4:9）。外層會縮放到實際輸出，場景只管排版，`portrait` 為真時用直式版面。
- **只能讀 `lt`**：不用 `Math.random`（要亂數就用 `seeded(n)`）、不用 `Date`、不用 CSS animation 或 transition。所有動態寫在 `render` 裡。
- **配色**：只用 `styles.css` 的 token（`--bg --solid --surface --edge --ink --muted --hair --accent --accent-text --accent-ink --gold --on-gold --violet --green --danger --sil`），卡片用 `.glass` class。暖琥珀只給畫面上唯一的關鍵焦點。淺色背景不用 `#FFF`。
- **元件**：重用 `ui.js`、`icons.js` 和 `.glass` 材質，看起來要和 App 是同一套。
- **觸控目標**：可點的東西 ≥ 48px。點擊位置用 `.scn-tap` 光圈表示（場景內沒有人物）。
- **文字**：大圖示、短字，不放字幕或旁白。
- **進退場**：開頭 0.6 秒內容自己進場。最後 0.5 秒保持穩定，讓轉場覆蓋。
- `render` 可以回傳 `{ dk, cb, lv, transp, blur }` 的部分欄位，暫時覆蓋全域外觀（例如無障礙場景切到低視力）。

## 3. 聲音

沿用 `audio.js` 的 Web Audio 合成，只用中頻 400–2000 Hz 的短促操作音，沒有語音、沒有音樂。最後混音用 ffmpeg 兩段式 loudnorm 正規化到 −14 LUFS，真峰值 −1 dBTP。
