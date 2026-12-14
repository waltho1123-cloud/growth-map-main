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
