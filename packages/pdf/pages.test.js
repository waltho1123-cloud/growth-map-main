import { test } from 'node:test';
import assert from 'node:assert/strict';
import { findInkBottom, pageOffsets, INK_THRESHOLD } from './pages.js';

// 造一張 width×height 的白底 RGBA 圖；paint(x, y, [r,g,b]) 改單一像素。
function makeImage(width, height) {
  const data = new Uint8ClampedArray(width * height * 4).fill(255);
  return {
    data,
    paint(x, y, [r, g, b]) {
      const i = (y * width + x) * 4;
      data[i] = r; data[i + 1] = g; data[i + 2] = b;
    },
    readRows: (y, h) => data.subarray(y * width * 4, (y + h) * width * 4),
  };
}

test('findInkBottom：全白回 -1', () => {
  const img = makeImage(10, 100);
  assert.equal(findInkBottom(10, 100, img.readRows), -1);
});

test('findInkBottom：找到最後一列深色像素（跨多個讀取段）', () => {
  const img = makeImage(10, 300);
  img.paint(3, 20, [0, 0, 0]);
  img.paint(9, 150, [40, 40, 40]);
  assert.equal(findInkBottom(10, 300, img.readRows, { chunk: 64 }), 150);
  assert.equal(findInkBottom(10, 300, img.readRows, { chunk: 7 }), 150);
});

test('findInkBottom：淺色底、淡框線不算內容，淺灰字算', () => {
  const img = makeImage(4, 50);
  img.paint(0, 40, [229, 231, 235]); // border-gray-200
  img.paint(1, 45, [219, 234, 254]); // bg-blue-100
  img.paint(2, 49, [255, 255, 255]);
  assert.equal(findInkBottom(4, 50, img.readRows), -1);
  img.paint(3, 30, [156, 163, 175]); // text-gray-400
  assert.equal(findInkBottom(4, 50, img.readRows), 30);
  img.paint(0, 35, [34, 197, 94]); // 綠色長條（只有 R 通道 < 門檻也算）
  assert.equal(findInkBottom(4, 50, img.readRows), 35);
});

test('findInkBottom：門檻邊界與空畫布', () => {
  const img = makeImage(2, 5);
  img.paint(0, 2, [INK_THRESHOLD, INK_THRESHOLD, INK_THRESHOLD]);
  assert.equal(findInkBottom(2, 5, img.readRows), -1);
  img.paint(1, 3, [INK_THRESHOLD - 1, 255, 255]);
  assert.equal(findInkBottom(2, 5, img.readRows), 3);
  assert.equal(findInkBottom(0, 5, img.readRows), -1);
  assert.equal(findInkBottom(2, 0, img.readRows), -1);
});

test('pageOffsets：內容到底時與原有規則相同', () => {
  // A4 直式 297mm
  assert.deepEqual(pageOffsets(100, 297), [0]);
  assert.deepEqual(pageOffsets(297, 297), [0]);
  assert.deepEqual(pageOffsets(300, 297), [0]); // 剩 3mm < 5mm
  assert.deepEqual(pageOffsets(310, 297), [0, 297]);
  assert.deepEqual(pageOffsets(900, 297, 900), [0, 297, 594, 891]); // 剩 9mm ≥ 5mm，照開
  assert.deepEqual(pageOffsets(894, 297, 894), [0, 297, 594]); // 剩 3mm
  assert.deepEqual(pageOffsets(0, 297), []);
});

test('pageOffsets：剩下的只有留白就不再開尾頁', () => {
  // 2026-12-14 單元一報告：最後一步的截圖超出一頁約 8mm，但內容在 296mm 就結束
  assert.deepEqual(pageOffsets(305, 297, 296), [0]);
  // 內容只超出不到 1mm（例如卡片底邊的殘線）也不開頁
  assert.deepEqual(pageOffsets(305, 297, 297.6), [0]);
  // 內容確實延伸到下一頁就照開
  assert.deepEqual(pageOffsets(305, 297, 300), [0, 297]);
  // 整張都沒有內容：仍保留第一頁（每個區塊至少一頁）
  assert.deepEqual(pageOffsets(800, 297, 0), [0]);
  // 中間頁不受影響：內容到第三頁中段
  assert.deepEqual(pageOffsets(1000, 297, 700), [0, 297, 594]);
});

test('pageOffsets：頁高不合法回空陣列', () => {
  assert.deepEqual(pageOffsets(100, 0), []);
  assert.deepEqual(pageOffsets(100, NaN), []);
});

// ---- 切點（planPages／findCutInRange）----
import { planPages, findCutInRange } from './pages.js';

const W = 100; // 測試圖寬度
const TEXT = [30, 30, 30];
// 在圖上塗一塊 [x0,x1) × [y0,y1) 的顏色
function rect(img, x0, y0, x1, y1, color) {
  for (let y = y0; y < y1; y += 1) for (let x = x0; x < x1; x += 1) img.paint(x, y, color);
}
// 文字列：整列（留左右各 10px）塗深色
function textRows(img, ranges, color = TEXT) { for (const [a, b] of ranges) rect(img, 10, a, 90, b, color); }
// 驗證性質：頁與頁之間首尾相接、涵蓋整張圖；每頁不超過頁高
function assertTiles(pages, height, pageHeight) {
  assert.equal(pages[0].start, 0);
  for (let i = 1; i < pages.length; i += 1) assert.equal(pages[i].start, pages[i - 1].end, '相鄰兩頁必須首尾相接');
  assert.equal(pages[pages.length - 1].end, height);
  pages.forEach((p, i) => { if (i < pages.length - 1) assert.ok(p.end - p.start <= pageHeight, '每頁不超過頁高'); });
}
const plan = (img, height, pageHeight, extra = {}) => planPages(height, pageHeight, { width: W, readRows: img.readRows, minRemain: 5, minContent: 1, ...extra });
// 切點上下兩側一列都不是文字
const rowHasInk = (img, y) => { for (let x = 0; x < W; x += 1) if (img.data[(y * W + x) * 4] < 200) return true; return false; };

test('planPages：空白帶在範圍內 → 切在帶的中央，不切過文字', () => {
  // 頁高 1000；文字 [0,980) 與 [1000,3000)：名義切點 1000 正好貼著第二段文字，
  // 但 [980,1000) 是 20 列空白帶，落在名義切點之上 → 切在帶中央 990
  const img = makeImage(W, 3000); textRows(img, [[0, 980], [1000, 3000]]);
  const pages = plan(img, 3000, 1000);
  assert.equal(pages[0].end, 990);
  assert.equal(pages[0].cut, true);
  assert.equal(rowHasInk(img, pages[0].end - 1), false);
  assert.equal(rowHasInk(img, pages[0].end), false);
  assertTiles(pages, 3000, 1000);
});

test('planPages：名義切點落在空白區中 → 直接切名義切點', () => {
  const img = makeImage(W, 2500); textRows(img, [[0, 800], [1200, 2500]]);
  const pages = plan(img, 2500, 1000);
  assert.equal(pages[0].end, 1000);
  assert.equal(pages[0].cut, true);
});

test('planPages：空白帶在搜尋範圍之外 → 退回名義切點', () => {
  // 搜尋範圍＝頁高 22%：[780,1000]。空白帶只在 [500,560)，範圍外
  const img = makeImage(W, 2500); textRows(img, [[0, 500], [560, 2500]]);
  const pages = plan(img, 2500, 1000);
  assert.equal(pages[0].end, 1000);
  assert.equal(pages[0].cut, false);
  assertTiles(pages, 2500, 1000);
});

test('planPages：整頁都是內容（沒有任何空白列）→ 每個切點都退回名義切點', () => {
  const img = makeImage(W, 3500); textRows(img, [[0, 3500]]);
  const pages = plan(img, 3500, 1000);
  assert.deepEqual(pages.map((p) => [p.start, p.end]), [[0, 1000], [1000, 2000], [2000, 3000], [3000, 3500]]);
  assert.deepEqual(pages.map((p) => p.cut), [false, false, false, null]);
});

test('planPages：空白帶太窄（不足 minBandRows）不算 → 退回名義切點', () => {
  const img = makeImage(W, 2500); textRows(img, [[0, 900], [903, 2500]]); // 3 列空白 < 6
  const pages = plan(img, 2500, 1000);
  assert.equal(pages[0].cut, false);
  assert.equal(pages[0].end, 1000);
});

test('planPages：穿過整段的直線框（貫穿欄）不擋住切點；文字列與框內的短邊框則擋住', () => {
  const img = makeImage(W, 3000);
  rect(img, 5, 0, 7, 3000, [229, 231, 235]); // 淡灰色、整張圖高的左邊框
  rect(img, 93, 0, 95, 3000, [229, 231, 235]); // 右邊框
  textRows(img, [[0, 900], [1000, 3000]]);
  const pages = plan(img, 3000, 1000);
  assert.equal(pages[0].cut, true);
  assert.ok(pages[0].end >= 900 && pages[0].end <= 1000);
});

test('planPages：只在框內存在的短邊框不算貫穿——不會從框的上緣與文字之間切開', () => {
  // 一個淡色圓角框 [900,1060)：上下緣各一條淡灰橫線、左右邊框 2px；文字在框內 [1020,1050)。
  // 淡灰色 (229) 不是「深色內容」（<200），但要擋住切點：切點只能在框的上方（<900）或下方，不能落在 [900,1060) 內
  const img = makeImage(W, 3000);
  textRows(img, [[0, 880], [1020, 1050], [1100, 3000]]);
  rect(img, 8, 900, 92, 902, [229, 231, 235]);
  rect(img, 8, 1058, 92, 1060, [229, 231, 235]);
  rect(img, 8, 900, 10, 1060, [229, 231, 235]);
  rect(img, 90, 900, 92, 1060, [229, 231, 235]);
  const pages = plan(img, 3000, 1000);
  assert.equal(pages[0].cut, true);
  assert.ok(pages[0].end <= 900 || pages[0].end >= 1060, `切點 ${pages[0].end} 落在框內`);
});

test('planPages：前後頁內容不重複、不遺漏（相鄰頁首尾相接、涵蓋整張圖）', () => {
  // 每 130 列一行字（高 90、空白 40）
  const img = makeImage(W, 8000);
  const ranges = [];
  for (let y = 0; y < 8000; y += 130) ranges.push([y, Math.min(8000, y + 90)]);
  textRows(img, ranges);
  const pages = plan(img, 8000, 1000, { contentBottom: 7990 });
  assertTiles(pages, 8000, 1000);
  assert.ok(pages.length >= 8);
  // 每個切點兩側的列都不是文字（不切過一行字）
  pages.slice(0, -1).forEach((p) => { assert.equal(rowHasInk(img, p.end - 1), false); assert.equal(rowHasInk(img, p.end), false); });
  // 標記每列被幾頁顯示：每列恰好一次
  const shown = new Array(8000).fill(0);
  pages.forEach((p) => { for (let y = p.start; y < p.end; y += 1) shown[y] += 1; });
  assert.ok(shown.every((n) => n === 1));
});

test('planPages：尾端規則照舊——剩不足 minRemain 不開頁', () => {
  const img = makeImage(W, 1003); textRows(img, [[0, 1003]]);
  const pages = plan(img, 1003, 1000);
  assert.equal(pages.length, 1);
  assert.equal(pages[0].end, 1003);
});

test('planPages：尾端規則照舊——剩下的部分沒有內容不開頁（淡色殘邊）', () => {
  const img = makeImage(W, 1300); textRows(img, [[0, 900]]);
  const pages = plan(img, 1300, 1000, { contentBottom: 900 });
  assert.equal(pages.length, 1);
  assert.equal(pages[0].end, 1300);
});

test('planPages：剩下的部分有內容就開尾頁；切點上移後尾頁從切點開始', () => {
  const img = makeImage(W, 1500); textRows(img, [[0, 950], [1000, 1500]]);
  const pages = plan(img, 1500, 1000, { contentBottom: 1500 });
  assert.equal(pages.length, 2);
  assert.equal(pages[0].end, 975); // 空白帶 [950,1000) 的中央
  assert.equal(pages[1].start, 975);
  assert.equal(pages[1].end, 1500);
});

test('planPages：讀不到像素（readRows=null）→ 每頁固定一個頁高，行為同舊版 pageOffsets', () => {
  const pages = planPages(3500, 1000, { width: W, readRows: null, minRemain: 5, minContent: 1 });
  assert.deepEqual(pages.map((p) => [p.start, p.end]), [[0, 1000], [1000, 2000], [2000, 3000], [3000, 3500]]);
});

test('planPages：每頁至少前進半個頁高（不會原地打轉）', () => {
  const img = makeImage(W, 3000); textRows(img, [[0, 3000]]);
  const pages = plan(img, 3000, 1000);
  pages.slice(0, -1).forEach((p) => assert.ok(p.end - p.start >= 500));
});

test('findCutInRange：找不到回 null；帶的下緣就是名義切點且名義列也空白時切名義切點', () => {
  const blank = makeImage(W, 2000); textRows(blank, [[0, 700]]);
  assert.equal(findCutInRange(W, 780, 1000, blank.readRows), 1000);
  const full = makeImage(W, 2000); textRows(full, [[0, 2000]]);
  assert.equal(findCutInRange(W, 780, 1000, full.readRows), null);
});
