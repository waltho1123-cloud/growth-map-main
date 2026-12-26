---
paths:
  - "index.html"
  - "css/**"
  - "pages/**"
  - "js/**"
  - "packages/ui/**"
  - "growthmap/{momentum-case,aspiration-case,opportunity-system}/src/**/*.{jsx,tsx,css}"
  - "growthmap/evaluate-strategy/src/index.css"
---

# RWD 慣例（入口站、管理頁、前三堂）

第四堂的版面規則在 `growthmap/evaluate-strategy/CLAUDE.md` 的「版面與 RWD」；這裡只有「輸入框字級」四個單元都適用。

- **輸入框字級**：iOS Safari 聚焦字級小於 16px 的輸入框會自動放大整頁，而且不會縮回。四個單元的 CSS 入口與 `css/portal.css` 各有一條 `@media (hover: none), (pointer: coarse)` 規則，把輸入框固定成 16px；新增單元或獨立樣式表時要帶上。桌面瀏覽器縮窄視窗測不到這條規則，要開觸控模擬。
- **寬表格在窄螢幕改成卡片**：用 CSS 把同一個 `<table>` 切成卡片，不另外渲染一份 DOM，卡片與表格編輯的才是同一筆資料。卡片上的欄位名稱是另外的元素，改欄位時要和表頭一起改。
- **表格裡的按鈕與徽章一律 `white-space: nowrap`**：儲存格為了長 email 開了 `overflow-wrap: anywhere`，不擋的話按鈕會被拆成一字一行。
- **登入元件不蓋內容**：前三堂的 `AuthWidget` 在窄螢幕不用 `fixed`。入口站的登入膠囊在 ≤520px 可能換成兩列；改頁首高度或膠囊內容時，用「320px＋長 email＋未驗證」這個組合看一次。
- **觸控目標**：<1024px 或 `pointer: coarse` 時，按鈕與文字連結的可點高度至少 36px，刪除鈕與相鄰按鈕拉開距離。單元一用 `max-lg:min-h-9 pointer-coarse:min-h-9`，單元二、三用 `max-xl:min-h-9`。文字被截斷的小按鈕用 `py-2 -my-2` 補高，SVG 與小圓點用透明熱區補，都不改外觀。
- **新增刪除類按鈕要確認**：沿用單元一的頁內兩段式確認 `growthmap/momentum-case/src/lib/useArmedConfirm.ts`，不用 `window.confirm`。既有的 `window.confirm`（第三堂刪除機會、管理頁等）維持現狀。可以復原的動作（例：停用帳號）不用紅色。

## 怎麼驗

- **寬度**：320／360／390／768／1024／1100／1279／1280px，加上各切換點前後 1px（767／768、899／900、1023／1024）。
- **每個寬度看三件事**：整頁有無橫向溢出、文字有無一字一行、登入元件有無蓋住內容。≥1280px 要和修改前並排比對，確認桌面版沒有被順手改到。
- 前三堂不登入也看得到版面（資料在 localStorage）；入口站已登入的膠囊與管理頁的資料表要登入後才出現。
- 有 PDF 匯出的頁面，另照 `.claude/rules/export.md` 的「怎麼驗」匯出來看。
