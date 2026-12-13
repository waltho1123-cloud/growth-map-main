# @growthmap/deck

把一份「簡報規格」（純 JS 物件）排成固定 1280×720 的 DOM 投影片，再輸出成簡報 PDF 與可編輯 PPTX。各單元只負責產生規格；版面、縮字、截斷、背景、匯出都由這個套件處理。

```js
import { validateDeck, exportDeckPdf, exportDeckPptx } from '@growthmap/deck';

const deck = {
  meta: { unit: '成長動能', fileBase: 'momentum-2026' },
  slides: [
    { kind: 'cover', title: 'MOMENTUM', subtitle: '成長動能盤點' },
    { kind: 'content', title: '標題', section: '01 營收', blocks: [ { type: 'kpis', items: [...] } ] },
  ],
};
const errors = validateDeck(deck);   // 空陣列＝合法；純函式，Node 也能 import
await exportDeckPdf(deck);           // 動態載入 html2canvas-pro / jspdf
await exportDeckPptx(deck);          // 動態載入 pptxgenjs
```

- `index.js` 載入時不碰 `document`／`window`，可在 Node 測試裡直接 import（`validateDeck`、`clampText`、`countLeaves`、`treeDepth` 等純函式）。重的函式庫（pptxgenjs、html2canvas-pro、jspdf）都是動態 import，各自獨立 chunk。
- 投影片類型：`cover`、`agenda`、`section`、`content`、`closing`。`content` 的 `blocks` 用 `col`／`row`／`colSpan`／`rowSpan` 排進格線，每個區塊都可加 `valign: 'top' | 'middle'`（預設 top；內容比格子矮時才有差別）。
- `content` 可加 `side: { kicker?, title, lines? }`：左側約 26% 寬的深藍面板（自己的背景母片、沒有左上三角），右邊照常放區塊。面板文字約 7–8 行放得下，超過會先縮字、再顯示「…另 n 行」。
- 放不下的內容一律由 `fit` 先縮字（有字級下限）、再截斷並標「…」「…另 n 項」，並以警告回報（`type: shrunk | trimmed | invalid`）。**不要自己在規格裡截字**；但也不要塞到被截——下表是各區塊放得舒服的上限。

## 區塊怎麼選

「上限」指單一區塊在一般大小的格子（約半頁寬）裡仍清楚可讀的數量；超過會縮字或截斷，不會跑版。

| 區塊 | 適合 | 項目上限 | 文字長度上限 |
| --- | --- | --- | --- |
| `kpis` | 3–6 個關鍵數字並排 | 6（一列最多 4 張，多的換行） | value 12 字內（超大數字會自動去小數、改萬／億）；label 一行；note 兩行 |
| `cards` | 編號＋標題＋說明的要點（hex 徽章） | 6（`columns` 1–3） | 標題 18 字、內文 60 字 |
| `table` | 要比對的多欄數據 | 一張只有表格（加一行 `note`）的內容頁，不縮字時一般列高最多 9 列、`dense: true` 最多 13 列（每列單行；有儲存格換行的列較高，放不下時先收緊該列內距，仍放不下才縮字）。更多列請用 `paginate` 分頁，或讓套件顯示「…另 n 列」 | 儲存格 20 字；欄寬預設依內容比例，可用 `width` 指定；數字欄右對齊 |
| `bars` | 同一指標跨類別比較（直條／橫條、可多系列） | 12 根／2 個系列 | 類別名 6 字（超過截斷）；橫條可到 10 字。座標軸預設把 ≥10 萬的數字縮寫成「萬／億」。含負值時負值標籤不會蓋到類別名或軸。一張圖的數字寫法一致：數值標籤同單位、同小數位數（整數 0 位、否則 1 位，最小值太小會加位數至 3 位，仍不行就整張不縮寫）；座標軸刻度與標籤同單位，但小數位數只看刻度間距（整數間距寫 0、20、40）；多系列標籤放不下時先加大列高、再整張縮字（下限 13px，仍放不下記 warning）；資料單位已是「億」等時，加 `compactAxis: false`（刻度與長條上的數字寫完整千分位）與 `axisUnit: '億'`（只加在座標軸刻度後面） |
| `waterfall` | 從 A 到 B 的增減拆解（成長橋接、損益） | 2–14 步（可含負值與 `target` 目標線） | 標籤 6 字內最佳；放不下兩行時自動改成編號＋圖例。`axisUnit: '%'` 只加在座標軸刻度後面；數字寫法規則同 `bars`；數值標籤放不下時整張圖統一縮小字級（下限 13px，仍放不下記 warning） |
| `steps` | 有先後的流程 | 3–6 步（箭頭） | 標題 8 字內（可兩行）；說明 40 字內，6 步時約 36 字 |
| `quadrants` | 2×2 分類（情境、策略組合） | 剛好 4 格 | 格子標題 8 字、大數字 10 字、說明 2–3 行；軸標籤與中央字各 8 字內 |
| `pillars` | 3–5 根支柱、原則 | 3–5（徽章 1–3 字） | 標題 8 字；說明約 40 字（5 根時更少） |
| `progress` | 完成度、準備度、目標達成 | 8 列放得下 | 標籤欄寬依最長標籤決定（最多占區塊寬度 45%），長標籤自動換兩行；兩行約 24 個中文字，更長會截斷。右側數值 12 字（`value / max`） |
| `tree` | 驅動因子樹、拆解樹、組織圖 | 深度 ≤8、節點 ≤400；**24 片葉、4 層**以內畫得下；更多時自動捨去最深幾層並以警告回報 | 節點名 10 字內；最末層可到 14 字（兩行） |
| `matrix` | 2×2 優先矩陣、機會定位 | 30 點；座標相同的點自動錯開；圖例分兩欄，放不下顯示「…另 n 項」 | 圖例名稱 14 字；軸標題 20 字 |
| `facts` | 標籤＋值的屬性清單（規格、前提） | 12 組（`columns` 1–2） | label 6 字、value 多行字串陣列 |
| `panel` | 重點結論（深色面板＋要點） | 7 行 | 每行 40 字 |
| `callout` | 一小段重點或提醒（左側色條） | 6 行 | 每行 50 字 |
| `text` | 純文字段落、條列 | 16 行 | 每行 50 字 |
| `empty` | 還沒有資料時的佔位（虛線框＋提示） | 1 | title 14 字、hint 30 字 |

選擇原則：

- 能用圖形就不要用整頁文字。流程用 `steps`、有層次的拆解用 `tree`、增減用 `waterfall`、二維定位用 `matrix`。
- 一張投影片 2–3 個區塊最清楚；超過 4 個區塊時每個都會變小。資料多就拆頁（`paginate`）。
- 資料可能是空的就放 `empty`（版面不跑掉），不要丟空陣列給 `table`／`cards`。
- 數字一律傳「已格式化好的字串」（`kpis.value`、`table` 儲存格），單位放進字串；`bars`、`waterfall`、`progress`、`matrix` 傳數字，由套件算刻度與標籤。

## 開發與驗證

- `npm test -w @growthmap/deck`：純函式與規格測試（Node `--test`）。
- 示範頁：`npx vite packages/deck/dev`，頁面有「一般」與「極端」兩份示範簡報，能直接匯出 PDF／PPTX，並附 DOM 稽核（元素是否超出 1280×720、文字框是否互相重疊）。極端簡報用來壓測：14 步瀑布圖、4 層 24 片葉的樹、30 點的矩陣（8 點座標相同）、超長文字與超大數字。
- 建置檢查（在 repo 根目錄執行）：`npx vite build packages/deck/dev --outDir <暫存目錄>`；不要在 `dev/` 內執行，也不要讓 `dev/dist` 留在 repo。
- DOM 規則（PPTX 轉換器依賴）：只用 `div`／`span`／`img`／`svg` 與行內樣式；不用 class、`text-overflow`、`line-clamp`、`filter`、漸層背景、陰影、旋轉文字；根元素要有 `textSpacingTrim: 'space-all'`。

## PPTX 注意事項

- PPTX 是走訪同一份 DOM 產生的：文字、形狀、表格、線條都是原生物件（0 張圖片；背景為投影片母片）。在 PowerPoint 中可直接改字。
- 單行大字（拉丁大字 ≥60px、中文大字 ≥30px）的垂直位置有一組補償係數，定義在 `theme.js` 的 `THEME.PPTX_VALIGN`。係數是用 LibreOffice 渲染量測校準的，**未在 PowerPoint 或 Keynote 實機驗證**；若實機看到大字偏上或偏下，只需調整該常數。
- 半透明文字會預先混合成實色（PPTX 的文字沒有可靠的透明度）；字距（letter-spacing）遇到中英混排會被忽略（html2canvas 的已知問題）。
