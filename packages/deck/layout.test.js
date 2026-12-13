import test from 'node:test';
import assert from 'node:assert/strict';
import { placeBlocks, splitTrack, cellRect, tableColumnWidths, agendaLayout } from './layout.js';

test('placeBlocks：沒指定位置時依序（列優先）擺放，列數自動增長', () => {
  const r = placeBlocks([{}, {}, {}], [1, 1], undefined);
  assert.deepEqual(r.placements.map((p) => [p.col, p.row]), [[1, 1], [2, 1], [1, 2]]);
  assert.equal(r.rows.length, 2);
});

test('placeBlocks：指定位置與跨格；自動擺放會避開已占用的格', () => {
  const r = placeBlocks([{ col: 1, row: 1, rowSpan: 2 }, {}, {}], [1, 1], [1, 1]);
  assert.deepEqual(r.placements[0], { col: 1, row: 1, colSpan: 1, rowSpan: 2 });
  assert.deepEqual([r.placements[1].col, r.placements[1].row], [2, 1]);
  assert.deepEqual([r.placements[2].col, r.placements[2].row], [2, 2]);
  assert.deepEqual(r.errors, []);
});

test('placeBlocks：rows 不夠用時補列並回報', () => {
  const r = placeBlocks([{}, {}, {}], [1], [1]);
  assert.equal(r.rows.length, 3);
  assert.ok(r.errors.length > 0);
});

test('splitTrack：總長不變、無負值、餘數補在最後', () => {
  const t = splitTrack(1136, [17, 10], 24);
  assert.equal(t[0].size + t[1].size + 24, 1136);
  assert.equal(t[1].start, t[0].size + 24);
  const one = splitTrack(500, [1], 24);
  assert.deepEqual(one, [{ start: 0, size: 500 }]);
});

test('cellRect：跨格矩形涵蓋所跨的軌道', () => {
  const cols = splitTrack(1000, [1, 1], 20);
  const rows = splitTrack(400, [1, 1], 20);
  const r = cellRect({ x: 10, y: 20, w: 1000, h: 400 }, cols, rows, { col: 1, row: 1, colSpan: 2, rowSpan: 2 });
  assert.deepEqual(r, { x: 10, y: 20, w: 1000, h: 400 });
});

test('tableColumnWidths：總和等於容器寬；明確寬度當權重', () => {
  const w = tableColumnWidths([{ label: 'a', width: 300 }, { label: 'b', width: 100 }], [], 1136);
  assert.equal(w[0] + w[1], 1136);
  assert.ok(w[0] > w[1] * 2.9 && w[0] < w[1] * 3.1);
  const auto = tableColumnWidths([{ label: '名稱' }, { label: '一段很長很長很長的說明文字' }, { label: '數' }], [['a', 'b', 'c']], 900);
  assert.equal(auto.reduce((a, b) => a + b, 0), 900);
  assert.ok(auto.every((x) => x >= 40));
});

test('agendaLayout：2–8 項都不超出、列距足夠、字級不低於下限', () => {
  const area = { x: 0, y: 290, w: 1280, h: 380 };
  for (let n = 2; n <= 8; n += 1) {
    const items = Array.from({ length: n }, (_, i) => (i === 2 ? '一個比較長的目錄項目名稱用來測試' : `項目${i}`));
    const L = agendaLayout(items, area);
    assert.ok(L.fs >= 24 && L.fs <= 36, `fs ${L.fs}`);
    assert.ok(L.rows * L.pitch <= area.h, `n=${n} rows*pitch`);
    assert.ok(L.x0 >= 0 && L.x0 + L.cols * L.colW + (L.cols - 1) * L.gap <= 1280);
    assert.ok(L.lh <= L.pitch, `n=${n} lh<=pitch`);
    assert.equal(L.cols, n <= 3 ? 1 : 2);
  }
});
