import test from 'node:test';
import assert from 'node:assert/strict';
import { dodgePoints, waterfallModel } from './layout.js';

test('waterfallModel：delta 從累計浮動，total 重設累計', () => {
  const m = waterfallModel([
    { label: 'a', value: 100, kind: 'base' },
    { label: 'b', value: 20, kind: 'delta' },
    { label: 'c', value: -50, kind: 'delta' },
    { label: 'd', value: 70, kind: 'total' },
  ]);
  assert.deepEqual(m.bars.map((b) => [b.low, b.high]), [[0, 100], [100, 120], [70, 120], [0, 70]]);
  assert.equal(m.bars[1].end, 120);
  assert.equal(m.bars[2].end, 70);
  assert.equal(m.min, 0);
  assert.equal(m.max, 120);
});

test('waterfallModel：負值與 target 會擴張範圍', () => {
  const m = waterfallModel([{ label: 'a', value: -40, kind: 'base' }, { label: 'b', value: 55, kind: 'delta' }], { value: 90, label: 't' });
  assert.equal(m.min, -40);
  assert.equal(m.max, 90);
  assert.deepEqual([m.bars[1].low, m.bars[1].high], [-40, 15]);
});

test('dodgePoints：座標相同的 8 個點彼此不重疊、都在圖內、結果可重現', () => {
  const plot = { w: 400, h: 300 };
  const r = 14;
  const pts = Array.from({ length: 8 }, () => ({ x: 200, y: 150 }));
  const a = dodgePoints(pts, plot, r);
  const b = dodgePoints(pts, plot, r);
  assert.deepEqual(a, b);
  a.forEach((p) => {
    assert.ok(p.x >= r && p.x <= plot.w - r && p.y >= r && p.y <= plot.h - r);
    assert.equal(p.failed, false);
  });
  for (let i = 0; i < a.length; i += 1) for (let j = i + 1; j < a.length; j += 1) {
    assert.ok(Math.hypot(a[i].x - a[j].x, a[i].y - a[j].y) >= 2 * r, `點 ${i}、${j} 重疊`);
  }
  assert.equal(a[0].moved, false);
});

test('dodgePoints：貼著邊界的點會被拉回圖內；避開指定矩形', () => {
  const r = 10;
  const [p] = dodgePoints([{ x: 0, y: 0 }], { w: 100, h: 100 }, r);
  assert.deepEqual([p.x, p.y], [r, r]);
  const [q] = dodgePoints([{ x: 50, y: 50 }], { w: 200, h: 200 }, r, 2, [{ x: 30, y: 30, w: 40, h: 40 }]);
  assert.ok(q.moved);
  const nx = Math.max(30, Math.min(q.x, 70));
  const ny = Math.max(30, Math.min(q.y, 70));
  assert.ok(Math.hypot(q.x - nx, q.y - ny) >= r);
});

test('dodgePoints：點太多放不下時標記 failed、不丟例外', () => {
  const pts = Array.from({ length: 30 }, () => ({ x: 10, y: 10 }));
  const out = dodgePoints(pts, { w: 40, h: 40 }, 14);
  assert.equal(out.length, 30);
  assert.ok(out.some((p) => p.failed));
});

import { formatBarNumber } from './text.js';
import { progressLabelLayout } from './layout.js';

test('formatBarNumber：預設縮寫、compact=false 寫完整數字', () => {
  assert.equal(formatBarNumber(120000, 'number'), '12 萬');
  assert.equal(formatBarNumber(120000, 'number', true), '12 萬');
  assert.equal(formatBarNumber(120000, 'number', false), '120,000');
  assert.equal(formatBarNumber(1234567.89, 'number', false), '1,234,567.9');
  assert.equal(formatBarNumber(-45678, 'number', false), '-45,678');
  assert.equal(formatBarNumber(12.5, 'percent', false), '12.5%');
  assert.equal(formatBarNumber(500, 'number', false), '500');
  assert.equal(formatBarNumber(NaN, 'number', false), '—');
});

test('progressLabelLayout：短標籤與舊版相同（34% 上限、至少 80）', () => {
  // 舊公式：min(floor(W*0.34), max(80, ceil(maxUnits*fs)+8))
  for (const [u, fs, W] of [[4, 16, 1136], [10, 16, 1136], [6, 16, 556], [2, 16, 200], [20, 16, 1136]]) {
    const old = Math.min(Math.floor(W * 0.34), Math.max(80, Math.ceil(u * fs) + 8));
    const r = progressLabelLayout({ maxUnits: u, fs, width: W, pitch: 36, lh: 24 });
    if (Math.ceil(u * fs) + 8 <= Math.floor(W * 0.34)) { assert.equal(r.labelW, old); assert.equal(r.lh2, 0); }
  }
});

test('progressLabelLayout：長標籤放寬到 45%，再長換兩行', () => {
  const W = 556; // 半頁寬：34% = 189、45% = 250
  const mid = progressLabelLayout({ maxUnits: 14, fs: 16, width: W, pitch: 40, lh: 24 }); // need = 232
  assert.equal(mid.labelW, 232);
  assert.equal(mid.lh2, 0);
  const long = progressLabelLayout({ maxUnits: 24, fs: 16, width: W, pitch: 44, lh: 24 }); // need = 392 > 250
  assert.ok(long.labelW <= Math.floor(W * 0.45) && long.labelW >= Math.floor(W * 0.34));
  assert.ok(long.lh2 >= 18 && long.lh2 <= 24);
  assert.ok(long.lh2 * 2 <= 44 - 2);
  // 列距太小放不下兩行：維持單行（寬度 45%），交給縮字
  const tight = progressLabelLayout({ maxUnits: 24, fs: 16, width: W, pitch: 30, lh: 24 });
  assert.equal(tight.lh2, 0);
  assert.equal(tight.labelW, Math.floor(W * 0.45));
});
