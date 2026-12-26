---
paths:
  - "growthmap/momentum-case/src/**"
---

# 第一堂（momentum-case）的圖表與匯出

- **瀑布圖要保留 `stackStrategy: 'all'`**（`src/components/charts/WaterfallChart.tsx`）：圖是「透明底座＋彩色長條」兩個堆疊 series，直式與橫式共四個 series 都要帶。ECharts 預設把正負值分開堆疊，拿掉的話，累計值為負或跨過 0 時長條會從 0 畫起。
- **樹的容器要保留 `tree-area`、`tree-scroller` 兩個 class**：`src/app/globals.css` 在 `.pdf-exporting` 下靠它們把擷取範圍撐到樹的自然寬度。拿掉的話，手機匯出的報告 PDF 會切掉最右側的葉節點與綠點。
- **匯出報告 PDF 有副作用**（`src/lib/exportReport.tsx`）：它在畫面外另外掛載 Step 1～5 來擷取，掛載 Step 2 會照常觸發驅動因子與樹的同步。改 Step 2 掛載時的同步，匯出也會受影響。

這份規則刻意不放在單元目錄：Tailwind v4 會掃描單元目錄下的 `.md`，新增檔案就會讓 `out/` 全部換 hash。
