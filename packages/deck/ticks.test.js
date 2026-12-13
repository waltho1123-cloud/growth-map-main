import test from 'node:test';
import assert from 'node:assert/strict';
import { makeNumberFormatter, niceScale } from './text.js';
import { barRowLabelFontSize, labelFontSize } from './layout.js';

test('同一條軸只用一種單位：5 萬、10 萬、15 萬，不混用 50,000', () => {
  const sc = niceScale(0, 150000, 4);
  const f = makeNumberFormatter(sc.ticks);
  const labels = sc.ticks.map(f);
  assert.ok(labels.every((l) => l === '0' || l.endsWith('萬')), labels.join('|'));
  assert.ok(!labels.some((l) => /,/.test(l)));
});

test('最大值不到 10 萬：全部寫完整數字', () => {
  const sc = niceScale(0, 80000, 4);
  const labels = sc.ticks.map(makeNumberFormatter(sc.ticks));
  assert.ok(labels.every((l) => !/[萬億]/.test(l)), labels.join('|'));
  assert.ok(labels.includes('80,000'));
});

test('最大值達億：全部以億為單位', () => {
  const sc = niceScale(0, 3e8, 4);
  const labels = sc.ticks.map(makeNumberFormatter(sc.ticks));
  assert.ok(labels.every((l) => l === '0' || l.endsWith('億')), labels.join('|'));
});

test('縮寫時小值做不到兩位有效數字：整張圖都不縮寫，不逐值回退', () => {
  // 18、+12.3 萬、+1.5、61.7 萬 的情況：1.5 換成萬只有 0.00015
  const f = makeNumberFormatter([18, 123000, 1.5, 617000]);
  const out = [18, 123000, 1.5, 617000].map(f);
  assert.ok(out.every((x) => !/[萬億]/.test(x)), out.join('|'));
  assert.deepEqual(out, ['18.0', '123,000.0', '1.5', '617,000.0']);
});

test('同一張圖小數位數一個：整數 0 位；有小數 1 位；小值加位數至兩位有效數字', () => {
  const f0 = makeNumberFormatter([0, 10, 20, 50]);
  assert.deepEqual([10, 50].map(f0), ['10', '50']);
  const f1 = makeNumberFormatter([18, 22, 10, 0.8, 50.8]);
  assert.deepEqual([18, 22, 10, 0.8, 50.8].map(f1), ['18.0', '22.0', '10.0', '0.8', '50.8']);
  const f2 = makeNumberFormatter([20, 0.04, 1.5]);
  assert.deepEqual([20, 0.04, 1.5].map(f2), ['20.000', '0.040', '1.500']);
});

test('縮寫成功時整張圖同單位同位數（含整數換算）', () => {
  const vals = [0, 50000, 96500, 150000];
  const f = makeNumberFormatter(vals);
  assert.deepEqual(vals.map(f), ['0', '5.0 萬', '9.7 萬', '15.0 萬']);
});

test('percent 在數字後加 %', () => {
  const f = makeNumberFormatter([-5, 6.5, 9], { format: 'percent' });
  assert.deepEqual([-5, 6.5, 9].map(f), ['-5.0%', '6.5%', '9.0%']);
});

test('整數資料的刻度間距至少 1，不出現 0.3、0.5 這類小數刻度', () => {
  for (const max of [1, 2, 3, 4, 5, 7, 9, 10, 12, 30]) {
    const sc = niceScale(0, max, 4, undefined, true);
    assert.ok(sc.step >= 1, `max=${max} step=${sc.step}`);
    assert.ok(sc.ticks.every(Number.isInteger), `max=${max} ticks=${sc.ticks}`);
    assert.ok(sc.max >= max);
  }
});

test('整數資料也含負值時刻度仍是整數', () => {
  const sc = niceScale(-3, 5, 4, undefined, true);
  assert.ok(sc.ticks.every(Number.isInteger), String(sc.ticks));
  assert.ok(sc.min <= -3);
});

test('全部是 0：刻度只有 0 與 1，沒有 NaN', () => {
  const sc = niceScale(0, 0, 4, undefined, true);
  assert.deepEqual(sc.ticks, [0, 1]);
  const sc2 = niceScale(0, 0, 4);
  assert.ok(sc2.ticks.every(Number.isFinite));
  const f = makeNumberFormatter(sc.ticks);
  assert.deepEqual(sc.ticks.map(f), ['0', '1']);
  assert.equal(makeNumberFormatter([])(0), '0');
  assert.equal(makeNumberFormatter([NaN, undefined])(5), '5');
});

test('非整數資料維持原本的刻度（含 2.5 間距）', () => {
  const sc = niceScale(0, 10, 4);
  assert.deepEqual(sc.ticks, [0, 2.5, 5, 7.5, 10]);
});

test('數值標籤共同字級：放得下維持原字級，放不下等比縮小，下限 13', () => {
  assert.equal(labelFontSize({ valFs: 15, avail: 60, maxWidth: 50 }), 15);
  assert.equal(labelFontSize({ valFs: 15, avail: 60, maxWidth: 70 }), 13);
  assert.equal(labelFontSize({ valFs: 15, avail: 30, maxWidth: 90 }), 13);
});

test('橫向多數列長條圖標籤字級：列距夠大不變，太小才縮，單數列永遠不變', () => {
  assert.equal(barRowLabelFontSize({ valFs: 16, pitch: 30, seriesCount: 2 }), 16);
  assert.equal(barRowLabelFontSize({ valFs: 16, pitch: 15, seriesCount: 2 }), 13);
  assert.equal(barRowLabelFontSize({ valFs: 16, pitch: 8, seriesCount: 1 }), 16);
  assert.equal(barRowLabelFontSize({ valFs: 16, pitch: 20, seriesCount: 2 }), 15);
});

test('刻度與數值標籤同單位，刻度小數位數只看刻度本身', () => {
  const ticks = [0, 20, 40, 60];
  const f = makeNumberFormatter([...ticks, 18, 22.5, 0.8], { ticks });
  assert.deepEqual(ticks.map(f.tick), ['0', '20', '40', '60']);
  assert.equal(f(22.5), '22.5');
  assert.equal(f(18), '18.0');
  const p = makeNumberFormatter([-5, 0, 5, 10, 6.5], { format: 'percent', ticks: [-5, 0, 5, 10] });
  assert.deepEqual([-5, 0, 5, 10].map(p.tick), ['-5%', '0%', '5%', '10%']);
  const w = makeNumberFormatter([0, 50000, 100000, 150000, 96500], { ticks: [0, 50000, 100000, 150000] });
  assert.deepEqual([0, 50000, 150000].map(w.tick), ['0', '5 萬', '15 萬']);
  assert.equal(w(96500), '9.7 萬');
  const q = makeNumberFormatter([0, 2.5, 5, 7.5, 10], { ticks: [0, 2.5, 5, 7.5, 10] });
  assert.equal(q.tick(2.5), '2.5');
});
