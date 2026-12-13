# @growthmap/ui

跨單元共用的極小 UI 元件。以 `React.createElement` 撰寫（免 JSX transform）、不依賴 CSS 檔／Tailwind／portal，模組頂層不碰 `document`／`window`。

- `AppErrorBoundary`：全域錯誤邊界。
- `ExportMenu`：「匯出 ▾」選單鈕。**行為共用、外觀由單元給 class。**

## ExportMenu

```jsx
import { ExportMenu } from '@growthmap/ui';

const items = [
  { key: 'deck', label: '匯出簡報 PDF', hint: '16:9 投影片' },
  { key: 'pptx', label: '匯出 PPTX' },
  { key: 'report', label: '匯出報告 PDF' },
];

// 1) Tailwind（外觀全由單元決定）
<ExportMenu
  items={items}
  onSelect={(key) => runExport(key)}
  busyLabel={progress ? `簡報產生中 ${progress.done}/${progress.total}…` : null}
  align="end"
  buttonClassName="inline-flex items-center gap-2 rounded-lg bg-emerald-600 px-4 py-2 text-white disabled:opacity-60"
  menuClassName="rounded-xl border border-slate-200 bg-white p-1 shadow-lg"
  itemClassName="rounded-lg px-3 py-2 text-left text-sm text-slate-800 hover:bg-slate-100 focus-visible:bg-slate-100"
/>

// 2) 不給 class：內建中性外觀（白底、淺灰框、圓角 8px）
<ExportMenu items={items} onSelect={(key) => runExport(key)} />
```

### Props

| prop | 型別 | 預設 | 說明 |
| --- | --- | --- | --- |
| `items` | `{ key, label, hint? }[]` | 必填 | 選單項目；`hint` 是項目下方的小字 |
| `onSelect` | `(key: string) => void` | 必填 | 選單先關閉、焦點回按鈕，再呼叫 |
| `label` | `string` | `'匯出'` | 按鈕文字 |
| `busyLabel` | `string \| null` | `null` | 非空字串＝進行中：按鈕顯示此文字＋轉圈、停用、`aria-busy="true"`、不可展開 |
| `disabled` | `boolean` | `false` | 停用 |
| `placement` | `'bottom' \| 'top'` | `'bottom'` | 展開方向；空間不夠自動翻面 |
| `align` | `'start' \| 'end' \| 'stretch'` | `'start'` | 對齊按鈕左緣／右緣／與按鈕同寬（stretch 時項目文字可換行） |
| `className` | `string` | — | 外層容器（已是 `position: relative`；有給 class 時不再強加 `inline-block`） |
| `buttonClassName` / `menuClassName` / `itemClassName` | `string` | — | 有給才不套該部位的內建外觀 |
| `icon` | `ReactNode` | — | 按鈕文字左側圖示 |

### 行為

- 按鈕：`aria-haspopup="menu"`、`aria-expanded`、`aria-controls`；選單 `role="menu"`，項目 `button[role="menuitem"]`（`tabindex=-1`）。
- 開啟：點按鈕（滑鼠／觸控不搶焦點）；Enter／Space／↓ 聚焦第一項；↑ 聚焦最後一項。選單內 ↑↓ 循環、Home／End。
- 關閉：Esc（焦點回按鈕）、點外面（pointerdown）、Tab 離開、視窗 `resize`／`orientationchange`、卸載、`busyLabel` 變非空或 `disabled` 變 true。
- 定位：`position: absolute`、`z-index: 50`、寬度至少與按鈕同寬、最多 `100vw - 16px`；開啟後量測，水平超出視窗（左右各留 8px）就平移，垂直放不下且另一側放得下就翻面。
- 項目可點高度至少 44px（inline `min-height`，class 只能往大調）；文字 `white-space: nowrap`。
- 同頁可有多個（id 用 `React.useId`）。
- 給了 `*ClassName` 就不套該部位的內建 inline style，但定位、`min-height`、`white-space`、`text-align: left` 這類結構性 inline style 一律保留。
