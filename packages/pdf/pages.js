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

// ---- 切點：避免把一行文字或一列表格切成兩半 ----

/** 切點預設參數。 */
export const CUT_DEFAULTS = {
  // 往上找空白帶的範圍＝頁高的這個比例。再大會讓每頁底部留白太多、頁數增加。
  searchFraction: 0.22,
  // 「找切點」用的像素門檻：RGB 任一通道 < 235 就算有東西。比尾頁判斷的 INK_THRESHOLD（200）嚴格——
  // 淡灰的框線、淡色的圓角框邊（#e5e7eb ≈ 229）也要擋住切點，否則會從一個框的上緣與文字之間切開。
  // 卡片底色（bg-gray-50／blue-50 等，各通道 >= 239）仍然算空白。
  cutThreshold: 235,
  // 一列在「扣掉貫穿欄」之後最多容許幾個像素有東西（抗鋸齒殘留）；取 max(此值, 寬度 × cutNoiseFraction)。
  cutNoiseMin: 2,
  cutNoiseFraction: 0.001,
  // 貫穿欄：在搜尋範圍內有 >= 這個比例的列都有東西的欄（容器卡片的左右邊框、整頁高的直線）。
  // 這些欄每一列都貢獻像素，不能因此擋住所有切點；只在單一框內存在的邊框（高度遠小於搜尋範圍）不算貫穿，
  // 所以不會把「框內上下緣之間」誤判成空白。
  throughColumnFraction: 0.8,
  // 貫穿欄合計超過寬度的這個比例＝這一段本身就是大面積實心內容（整塊深色底、整頁寬的圖），不是細直線，
  // 此時不扣除貫穿欄（否則整段都被當成空白）。
  throughMaxFraction: 0.05,
  // 空白帶至少連續幾列（截圖像素）；單獨一列空白可能只是字母間的細縫或抗鋸齒殘留。
  minBandRows: 6,
};

/**
 * 在 [floor, nominal] 內找切點 y（第 y 列是下一頁的第一列；第 y-1 列以上屬於這一頁）。
 * readRows(y, h)：同 findInkBottom，回傳 RGBA。呼叫端保證 nominal < 截圖高度。
 * 流程：讀 [floor, nominal] 這一整段 → 標出每個像素「有沒有東西」→ 找出貫穿欄並忽略 →
 * 找連續 minBandRows 列以上的空白帶，選最靠近 nominal 的那一段；
 * 帶的下緣剛好是 nominal 且 nominal 那一列也空白＝切 nominal（頁面塞滿），否則切在帶中央（上下留白，但不超過 nominal）。
 * 找不到回傳 null。
 */
export function findCutInRange(width, floor, nominal, readRows, opts = {}) {
  const o = { ...CUT_DEFAULTS, ...opts };
  const rows = nominal + 1 - floor; // 含 nominal 那一列
  if (!(rows > 0) || !(width > 0)) return null;
  const data = readRows(floor, rows);
  const ink = new Uint8Array(rows * width);
  const colCount = new Uint32Array(width);
  for (let r = 0; r < rows; r += 1) {
    const base = r * width * 4;
    for (let x = 0; x < width; x += 1) {
      const i = base + x * 4;
      if (data[i] < o.cutThreshold || data[i + 1] < o.cutThreshold || data[i + 2] < o.cutThreshold) {
        ink[r * width + x] = 1;
        colCount[x] += 1;
      }
    }
  }
  const through = new Uint8Array(width);
  const need = o.throughColumnFraction * rows;
  let throughCount = 0;
  for (let x = 0; x < width; x += 1) if (colCount[x] >= need) { through[x] = 1; throughCount += 1; }
  if (throughCount > width * o.throughMaxFraction) through.fill(0);
  const noise = Math.max(o.cutNoiseMin, Math.floor(width * o.cutNoiseFraction));
  const blank = new Uint8Array(rows); // 1＝這一列空白
  for (let r = 0; r < rows; r += 1) {
    let n = 0;
    for (let x = 0, b = r * width; x < width; x += 1) if (ink[b + x] && !through[x]) n += 1;
    blank[r] = n <= noise ? 1 : 0;
  }
  let r = nominal - 1 - floor; // nominal 之上的最後一列
  while (r >= 0) {
    if (!blank[r]) { r -= 1; continue; }
    const runEnd = r + 1;
    let top = r;
    while (top - 1 >= 0 && blank[top - 1]) top -= 1;
    if (runEnd - top >= o.minBandRows) {
      if (runEnd === rows - 1 && blank[rows - 1]) return nominal;
      return Math.min(nominal, floor + Math.floor((top + runEnd) / 2));
    }
    r = top - 1;
  }
  return null;
}

/**
 * 一張截圖要切成哪幾頁（像素版；index.js 兩支匯出共用）。回傳 [{ start, end, cut }]：
 * - start/end：這一頁在截圖上顯示的範圍（end 之後屬於下一頁，要蓋掉）；最後一頁 end = height。
 * - cut：這一頁的下緣切點是否真的落在空白帶（true）、或退回名義頁底（false）；最後一頁為 null。
 * 參數：height 截圖高度（px）、pageHeight 一頁對應的截圖高度（px，可為小數）、width 截圖寬度（px）、
 *   contentBottom 最後一列內容之後的列號（findInkBottom + 1；未知傳 height）、
 *   readRows｜null 讀像素的函式（null＝讀不到像素，退回「每頁固定一個頁高」）。
 * 尾端規則與 pageOffsets 相同：名義頁底之後剩不足 minRemain、或剩下的部分沒有內容（不足 minContent）就不再開頁。
 */
export function planPages(height, pageHeight, {
  width = 0,
  contentBottom = height,
  readRows = null,
  minRemain = 0,
  minContent = 0,
  searchFraction = CUT_DEFAULTS.searchFraction,
  ...cutOpts
} = {}) {
  const pages = [];
  if (!(height > 0) || !(pageHeight > 0)) return pages;
  let start = 0;
  for (;;) {
    const nominal = Math.floor(start + pageHeight);
    if (nominal >= height || height - nominal < minRemain || contentBottom - nominal < minContent) {
      pages.push({ start, end: height, cut: null });
      break;
    }
    let cut = null;
    if (readRows) {
      // 下限同時保證每頁至少前進半個頁高，不會原地打轉
      const floor = Math.max(start + Math.ceil(pageHeight / 2), Math.floor(nominal - pageHeight * searchFraction));
      cut = findCutInRange(width, floor, nominal, readRows, cutOpts);
    }
    const end = cut === null ? nominal : cut;
    pages.push({ start, end, cut: cut !== null });
    start = end;
  }
  return pages;
}
