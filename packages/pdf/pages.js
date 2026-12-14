// 切頁規則（純函式，無 DOM 依賴；captureElementToPdf 與 captureElementsToPdf 共用）。
//
// 為什麼需要「內容底部」：截圖的底部常有一段留白（區塊的下內距、卡片的淺色底與邊框）。
// 原本只看「剩下不足 5mm 就不再開頁」，剩下 6–10mm 的留白就會多出一頁只有淺色殘邊、
// 看起來是空白的尾頁（2026-12-14：單元一報告 PDF 的最後一頁、單元二空資料報告的最後一頁）。

// 一個像素算「內容」：RGB 任一通道 < INK_THRESHOLD——文字（含 text-gray-400 這種淺灰字）、圖表長條、深色框線。
// 白底、淺色卡片底（bg-white/50、bg-blue-50…）、淡格線、半透明邊框都比它淺，不算內容。
export const INK_THRESHOLD = 200;

/**
 * 由下往上找最後一列含「內容」像素的列號（0 起算）；整張都沒有內容回 -1。
 * readRows(y, h) 回傳從第 y 列起、高 h 列的 RGBA 資料（長度 width*h*4）。
 * 由下往上分段讀，通常只讀到底部留白就停，不必整張讀進記憶體。
 */
export function findInkBottom(width, height, readRows, { threshold = INK_THRESHOLD, chunk = 64 } = {}) {
  if (!(width > 0) || !(height > 0)) return -1;
  for (let end = height; end > 0; end -= chunk) {
    const y0 = Math.max(0, end - chunk);
    const h = end - y0;
    const data = readRows(y0, h);
    for (let r = h - 1; r >= 0; r -= 1) {
      const rowStart = r * width * 4;
      for (let i = rowStart, rowEnd = rowStart + width * 4; i < rowEnd; i += 4) {
        if (data[i] < threshold || data[i + 1] < threshold || data[i + 2] < threshold) return y0 + r;
      }
    }
  }
  return -1;
}

/**
 * 一張截圖要切成哪幾頁：回傳每一頁在截圖上的起點（與 imgHeight 同單位，mm）。
 * - 第一頁一定有（imgHeight > 0 時）。
 * - 剩下不足 minRemain 就不再開頁（原有規則）。
 * - 剩下的部分沒有內容（contentHeight 之後只剩留白）也不再開頁——差距不足 minContent 視為沒有。
 * contentHeight 傳 imgHeight 就等於只用原有規則。
 */
export function pageOffsets(imgHeight, pageHeight, contentHeight = imgHeight, { minRemain = 5, minContent = 1 } = {}) {
  const offsets = [];
  if (!(pageHeight > 0)) return offsets;
  let position = 0;
  while (position < imgHeight) {
    offsets.push(position);
    position += pageHeight;
    if (imgHeight - position < minRemain) break;
    if (contentHeight - position < minContent) break;
  }
  return offsets;
}
