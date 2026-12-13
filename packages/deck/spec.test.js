import test from 'node:test';
import assert from 'node:assert/strict';
import { validateDeck } from './spec.js';

const ok = () => ({
  meta: { unit: 'u', fileBase: 'f' },
  slides: [
    { kind: 'cover', hero: 'H', title: 'T' },
    { kind: 'agenda', items: ['a', 'b'] },
    { kind: 'section', no: '01', title: 'S' },
    { kind: 'content', title: 'C', blocks: [
      { type: 'cards', items: [{ title: 'x' }] },
      { type: 'kpis', items: [{ value: '1', label: 'l' }] },
      { type: 'table', columns: [{ label: 'a' }], rows: [['1']] },
      { type: 'bars', categories: ['a'], series: [{ values: [1] }] },
      { type: 'panel', lines: ['x'] }, { type: 'callout', text: 'x' }, { type: 'text', lines: [] },
    ] },
    { kind: 'closing', title: 'bye' },
  ],
});

test('合法規格回傳空陣列', () => assert.deepEqual(validateDeck(ok()), []));

test('非物件、缺 meta、slides 不是陣列', () => {
  assert.ok(validateDeck(null).length);
  assert.ok(validateDeck({ slides: [] }).length);
  const d = ok(); d.slides = 'x';
  assert.ok(validateDeck(d).some((e) => e.includes('slides')));
});

test('逐項回報錯誤', () => {
  const d = ok();
  d.slides[1].items = ['only one'];
  d.slides[3].blocks[0].columns = 5;
  d.slides[3].blocks[2].rows = [['1', '2']];
  d.slides[3].blocks[3].series[0].values = [1, 2];
  d.slides[3].blocks.push({ type: 'nope' });
  d.slides.push({ kind: 'weird' });
  const errs = validateDeck(d);
  assert.ok(errs.some((e) => e.includes('agenda')));
  assert.ok(errs.some((e) => e.includes('columns')));
  assert.ok(errs.some((e) => e.includes('欄數')));
  assert.ok(errs.some((e) => e.includes('長度')));
  assert.ok(errs.some((e) => e.includes('未知的區塊')));
  assert.ok(errs.some((e) => e.includes('未知的 kind')));
});

test('agenda 項目數超過 8 不合法；非數字資料不合法', () => {
  const d = ok();
  d.slides[1].items = Array.from({ length: 9 }, (_, i) => String(i));
  d.slides[3].blocks[3].series[0].values = [Number.NaN];
  const errs = validateDeck(d);
  assert.ok(errs.some((e) => e.includes('2–8')));
  assert.ok(errs.some((e) => e.includes('非數字')));
});

test('新區塊：合法規格通過、各類錯誤被回報', () => {
  const d = ok();
  d.slides[3].blocks = [
    { type: 'facts', items: [{ label: 'a', value: ['x', 'y'] }], columns: 2, valign: 'middle' },
    { type: 'empty', title: 't', hint: 'h' },
    { type: 'waterfall', steps: [{ label: 'a', value: 1, kind: 'base' }, { label: 'b', value: -1, kind: 'delta' }], target: { value: 3, label: 't' } },
    { type: 'steps', items: [{ title: 'a' }, { title: 'b' }, { title: 'c', body: 'x' }] },
    { type: 'quadrants', cells: [{ title: 'a' }, { title: 'b' }, { title: 'c' }, { title: 'd', tone: 'light' }], xLabels: ['l', 'r'], yLabels: ['u', 'd'], center: 'c' },
    { type: 'pillars', items: [{ badge: '01', title: 'a' }, { badge: '2', title: 'b' }, { badge: '三', title: 'c' }] },
    { type: 'progress', items: [{ label: 'a', value: 3, max: 5 }] },
    { type: 'tree', root: { label: 'r', children: [{ label: 'a', badge: '＋' }] } },
    { type: 'matrix', xLabel: 'x', yLabel: 'y', points: [{ x: 0, y: 1, no: '1', label: 'a' }], quadrants: ['a', 'b', 'c', 'd'], xDivider: 0.4 },
  ];
  d.slides[3].side = { kicker: 'k', title: 't', lines: ['a'] };
  assert.deepEqual(validateDeck(d), []);
});

test('新區塊：錯誤規格逐項回報', () => {
  const d = ok();
  d.slides[3].blocks = [
    { type: 'waterfall', steps: [{ label: 'a', value: 1, kind: 'base' }] },
    { type: 'waterfall', steps: [{ label: 'a', value: 1, kind: 'x' }, { label: 'b', value: 1, kind: 'delta' }] },
    { type: 'steps', items: [{ title: 'a' }, { title: 'b' }] },
    { type: 'quadrants', cells: [{ title: 'a' }] },
    { type: 'pillars', items: [{ badge: '一二三四', title: 'a' }, { badge: '2', title: 'b' }, { badge: '3', title: 'c' }] },
    { type: 'progress', items: [{ label: 'a', value: 1, max: 0 }] },
    { type: 'tree', root: { label: 'r', children: [{ nolabel: 1 }] } },
    { type: 'matrix', xLabel: 'x', yLabel: 'y', points: [{ x: 2, y: 0, no: '1', label: 'a' }] },
    { type: 'facts', items: [{ label: 'a', value: 5 }] },
    { type: 'empty' },
    { type: 'text', lines: [], valign: 'bottom' },
  ];
  d.slides[3].side = { kicker: 3 };
  const errs = validateDeck(d).join('\n');
  for (const k of ['waterfall.steps 必須是 2–14', 'waterfall.steps[0] 需要', 'steps.items 必須是 3–6', 'quadrants.cells 必須剛好 4', 'pillars.items[0]', 'progress.items[0]', 'tree 節點', 'matrix.points[0] 的 x、y', 'facts.items[0].value', 'empty.title', "valign 只能是", 'side 需要字串 title']) {
    assert.ok(errs.includes(k), `沒有回報：${k}\n${errs}`);
  }
});

test('bars：axisUnit／compactAxis 驗證', () => {
  const d = ok();
  const bar = { type: 'bars', categories: ['a'], series: [{ values: [1] }] };
  d.slides[3].blocks = [{ ...bar, axisUnit: '億', compactAxis: false }, { ...bar }];
  assert.deepEqual(validateDeck(d), []);
  d.slides[3].blocks = [{ ...bar, axisUnit: 5 }, { ...bar, compactAxis: 'no' }];
  const errs = validateDeck(d).join('\n');
  assert.ok(errs.includes('bars.axisUnit 必須是字串'), errs);
  assert.ok(errs.includes('bars.compactAxis 必須是 true 或 false'), errs);
});
