---
paths:
  - "packages/{deck,pdf}/**"
  - "growthmap/{momentum-case,aspiration-case}/src/lib/deck/**"
  - "growthmap/{momentum-case,aspiration-case}/src/components/ExportButton.*"
  - "growthmap/momentum-case/src/lib/{exportReport.tsx,waterfall.ts}"
  - "growthmap/aspiration-case/src/lib/{metrics,marketLayers}.js"
  - "growthmap/opportunity-system/src/utils/{deckExport,pdfExport,amount}.js"
  - "growthmap/opportunity-system/src/components/Dashboard/Dashboard.jsx"
  - "growthmap/evaluate-strategy/src/domain/deck.js"
  - "growthmap/evaluate-strategy/src/components/pages/P14Handoff.jsx"
---

# 簡報與報告匯出（四個單元）

簡報（PDF 與 PPTX）走 `packages/deck`：各單元只寫一支純函式產生規格，畫投影片與輸出都在套件裡。區塊種類、項目與字數上限、DOM 規則見 `packages/deck/README.md`。報告 PDF 是另一條路，不走這個套件。

## 改簡報組版要守的事

1. **內容量在組版函式先控制好**（套件匯出 `clampText`／`clampLines`／`paginate`／`textUnits`），被截掉的要有交代（「…另 n 項」「詳見報告 PDF」）。放不下時套件會縮字、再截尾，並在回傳的 `warnings` 記一筆；一般與極端資料匯出時 `warnings` 應該是空的，有警告就回頭修組版。
2. **空資料也要產出完整簡報**：缺的寫「尚未填寫」或用 `empty` 區塊，不出現 `NaN`、`undefined` 或誤導的 0%。
3. **投影片上的數字與畫面同源**：和畫面共用同一支函式，不在組版時重算。單元一的瀑布圖用 `src/lib/waterfall.ts`；單元二的 CAGR 與四格合計用 `src/lib/metrics.js`、`marketLayers.js`；單元三的金額用 `toYi()`、CHK 直接用 `lastCheckRun`；第四堂的名次用和 P-05 排序表相同的篩選與排序。
4. **`@growthmap/deck` 與組版模組一律在按下匯出時才動態 import。**
5. **數字寫法**：圖表（`bars`／`waterfall`／`progress`）傳數字，讓套件決定整張圖的單位與小數位數；自己傳 `valueLabels` 時要與座標軸同單位。表格與卡片由單元自己格式化：同一張表、同一組卡片和引用它們的句子，用同一個單位與小數位數。**任何非 0 的值不得顯示成 0 或 0.0**，不夠就加小數位數，再不行就寫完整數字。

PPTX 的字型是 Microsoft JhengHei，沒裝這個字型的軟體會自行替換（例：LibreOffice 的粗體中文可能變成手寫風字型），不是程式錯誤。大字的垂直位置只用 LibreOffice 校正過，沒有在 PowerPoint、Keynote、Google 簡報實機驗證。

## 怎麼驗

- **示範頁**（不用登入）：`npm run dev -w @growthmap/deck`，有一般與極端兩份示範簡報，各種區塊都有。
- **改了套件或組版**：一般與極端資料各匯出簡報 PDF 與 PPTX，`warnings` 要是空的。
  - PDF 轉成每頁一張圖逐頁看；390 與 1280px 匯出的應逐頁相同。
  - PPTX 用 `soffice --headless --convert-to pdf` 轉出來，和 PDF 並排比位置與重疊；字形不同不算問題。
  - 找這三種數字錯誤：同一張圖混用 18 與 +0.8、軸是萬但標籤是完整數字、表格寫兆但內文寫億。
- **報告 PDF**：手機與桌面寬度各匯出一份，每頁轉成圖片看有無尾端空白頁、右側或底部被切。手機匯出的是卡片版面、頁數較多，屬正常；第三堂的「匯出長清單 PDF」任何裝置都輸出表格。
- 只改簡報時，前三堂的報告 PDF 要與改動前逐頁相同。
