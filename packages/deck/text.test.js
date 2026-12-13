import test from 'node:test';
import assert from 'node:assert/strict';
import { textUnits, clampText, clampLines, paginate, niceScale, compactNumber, formatAxisValue } from './text.js';

test('textUnits：全形 1、半形約 0.55、空白 0.3', () => {
  assert.equal(textUnits('成長'), 2);
  assert.ok(Math.abs(textUnits('ab') - 1.1) < 1e-9);
  assert.ok(Math.abs(textUnits('a b') - 1.4) < 1e-9);
  assert.equal(textUnits(''), 0);
  assert.equal(textUnits(null), 0);
  assert.equal(textUnits('，'), 1);
});

test('clampText：不超過原樣回傳；超過截斷並加「…」，結果不超過上限', () => {
  assert.equal(clampText('成長動能', 4), '成長動能');
  const out = clampText('成長動能盤點與策略', 5);
  assert.ok(out.endsWith('…'));
  assert.ok(textUnits(out) <= 5);
  assert.equal(clampText('', 3), '');
  assert.ok(textUnits(clampText('Supercalifragilistic', 6)) <= 6);
  // 截斷處的結尾空白不留
  assert.equal(clampText('ab cd ef gh ij', 3.5).includes(' …'), false);
});

test('clampLines：超過就把尾端收成「…另 n 項」，總數剛好 maxItems', () => {
  assert.deepEqual(clampLines(['a', 'b'], 3), ['a', 'b']);
  assert.deepEqual(clampLines(['a', 'b', 'c', 'd', 'e'], 3), ['a', 'b', '…另 3 項']);
  assert.deepEqual(clampLines(['a', 'b', 'c'], 1), ['…另 3 項']);
  assert.deepEqual(clampLines(['a', 'b', 'c'], 0), ['…另 3 項']);
  assert.deepEqual(clampLines(['a', 'b', 'c', 'd'], 2, (n) => `+${n}`), ['a', '+3']);
  assert.deepEqual(clampLines([], 3), []);
});

test('paginate：依每頁列數切分、不遺漏', () => {
  assert.deepEqual(paginate([1, 2, 3, 4, 5], 2), [[1, 2], [3, 4], [5]]);
  assert.deepEqual(paginate([], 4), []);
  assert.deepEqual(paginate([1, 2], 0), [[1], [2]]);
  assert.equal(paginate(Array.from({ length: 25 }, (_, i) => i), 11).flat().length, 25);
});

test('niceScale：刻度為等距且涵蓋資料；強制最大值', () => {
  const a = niceScale(0, 38, 4, 40);
  assert.deepEqual(a.ticks, [0, 10, 20, 30, 40]);
  const b = niceScale(0, 46, 4);
  assert.equal(b.max, 60);
  assert.equal(b.ticks[0], 0);
  const c = niceScale(-33, 94, 4);
  assert.ok(c.min <= -33 && c.max >= 94);
  assert.ok(c.ticks.includes(0));
  const z = niceScale(0, 0, 4);
  assert.ok(z.max > z.min);
});

test('compactNumber／formatAxisValue', () => {
  assert.equal(compactNumber(1234), '1,234');
  assert.equal(compactNumber(123456), '12.3 萬');
  assert.equal(compactNumber(1234567890), '12.3 億');
  assert.equal(compactNumber(0.25), '0.3');
  assert.equal(compactNumber(Number.NaN), '—');
  assert.equal(formatAxisValue(38, 'percent'), '38%');
  assert.equal(formatAxisValue(10, 'number'), '10');
});
