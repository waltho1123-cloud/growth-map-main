import test from 'node:test';
import assert from 'node:assert/strict';
import {
  parseColor, toTransparency, pxToIn, pxToPt, parseRadius, classifyShape, groupIntoLines, mergeRuns, toAlign, isBold, scalePolyPoints, blendOver,
} from './pptx-math.js';

test('parseColor：hex、rgb、rgba、百分比 alpha、透明', () => {
  assert.deepEqual(parseColor('#1B6CA8'), { hex: '1B6CA8', alpha: 1 });
  assert.deepEqual(parseColor('#fff'), { hex: 'FFFFFF', alpha: 1 });
  assert.deepEqual(parseColor('rgb(6, 47, 94)'), { hex: '062F5E', alpha: 1 });
  assert.deepEqual(parseColor('rgba(255, 255, 255, 0.85)'), { hex: 'FFFFFF', alpha: 0.85 });
  assert.deepEqual(parseColor('rgb(0 0 0 / 50%)'), { hex: '000000', alpha: 0.5 });
  assert.equal(parseColor('rgba(0, 0, 0, 0)'), null);
  assert.equal(parseColor('transparent'), null);
  assert.equal(parseColor(''), null);
  assert.equal(parseColor('nonsense'), null);
});

test('單位與透明度換算', () => {
  assert.equal(toTransparency(1), 0);
  assert.equal(toTransparency(0.85), 15);
  assert.equal(toTransparency(0.5), 50);
  assert.equal(pxToIn(96), 1);
  assert.equal(pxToIn(1280), 1280 / 96);
  assert.equal(pxToPt(16), 12);
});

test('parseRadius：px 與百分比', () => {
  assert.equal(parseRadius('4px', 10, 10), 4);
  assert.equal(parseRadius('50%', 8, 8), 4);
  assert.equal(parseRadius('50%', 100, 20), 10);
  assert.equal(parseRadius(undefined, 5, 5), 0);
});

test('classifyShape：無圓角＝矩形；全圓＝橢圓；膠囊＝圓角矩形；四角不一致＝矩形', () => {
  assert.deepEqual(classifyShape(100, 40, [0, 0, 0, 0]), { kind: 'rect', radius: 0 });
  assert.deepEqual(classifyShape(8, 8, [4, 4, 4, 4]), { kind: 'ellipse', radius: 4 });
  assert.deepEqual(classifyShape(100, 20, [10, 10, 10, 10]), { kind: 'roundRect', radius: 10 });
  assert.deepEqual(classifyShape(12, 104, [3, 3, 3, 3]), { kind: 'roundRect', radius: 3 });
  assert.deepEqual(classifyShape(64, 200, [4, 4, 0, 0]), { kind: 'rect', radius: 0 });
});

test('groupIntoLines：依視覺行分組，行內不同字級仍同一行', () => {
  const c = (ch, left, top, bottom) => ({ ch, left, right: left + 10, top, bottom });
  const chars = [c('a', 0, 0, 20), c('b', 10, 0, 20), c('X', 20, -4, 24), c('c', 30, 0, 20), c('d', 0, 28, 48), c('e', 10, 28, 48)];
  const lines = groupIntoLines(chars);
  assert.equal(lines.length, 2);
  assert.equal(lines[0].chars.map((x) => x.ch).join(''), 'abXc');
  assert.equal(lines[1].chars.map((x) => x.ch).join(''), 'de');
  assert.equal(lines[0].left, 0);
  assert.equal(lines[0].right, 40);
  assert.deepEqual(groupIntoLines([]), []);
});

test('mergeRuns：相同樣式合併、行首行尾空白去掉、空 run 移除', () => {
  const a = { key: 'A' }; const b = { key: 'B' };
  const chars = [' ', 'h', 'i', ' ', 'x', 'y', ' '].map((ch, i) => ({ ch, styleKey: i < 4 ? 'A' : 'B', style: i < 4 ? a : b }));
  const runs = mergeRuns(chars);
  assert.deepEqual(runs.map((r) => r.text), ['hi ', 'xy']);
  assert.deepEqual(mergeRuns([{ ch: ' ', styleKey: 'A', style: a }]), []);
});

test('toAlign／isBold', () => {
  assert.equal(toAlign('center'), 'center');
  assert.equal(toAlign('right'), 'right');
  assert.equal(toAlign('end'), 'right');
  assert.equal(toAlign('start'), 'left');
  assert.equal(isBold('700'), true);
  assert.equal(isBold('600'), true);
  assert.equal(isBold('400'), false);
  assert.equal(isBold('bold'), true);
});

test('scalePolyPoints：0–100 比例空間 → 形狀框座標（吋）', () => {
  const pts = scalePolyPoints('50,0 100,100 0,100', 2, 1);
  assert.deepEqual(pts, [{ x: 1, y: 0 }, { x: 2, y: 1 }, { x: 0, y: 1 }]);
});

test('blendOver：半透明壓在背景上', () => {
  assert.equal(blendOver('FFFFFF', 1, '000000'), 'FFFFFF');
  assert.equal(blendOver('FFFFFF', 0, '123456'), '123456');
  assert.equal(blendOver('FFFFFF', 0.5, '000000'), '808080');
});
