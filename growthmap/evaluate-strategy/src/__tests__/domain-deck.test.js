import { describe, it, expect } from 'vitest';
import {
  SLIDE, DECK, estimateLines, clampText, fitList, paginateTable, fitNumberRows, buildDeckSlides,
} from '../domain/deck';
import { estimateTextWidth } from '../domain/matrixLayout';
import { createProjectDoc, createPlayDoc, createAssumptionDoc } from '../domain/model';
import { computeRollup } from '../domain/rollup';
import { yearlyTotals } from '../domain/sequencing';
import { runChecks } from '../domain/checks';

const LONG = '以團購信任關係為基礎，複製到企業禮贈與香港市場，並逐步建立自有主播團隊與會員訂閱制度。';

describe('文字量估算', () => {
  it('空字串不占行；短字串一行', () => {
    expect(estimateLines('', 300, 14)).toBe(0);
    expect(estimateLines('   ', 300, 14)).toBe(0);
    expect(estimateLines('短句', 300, 14)).toBe(1);
  });

  it('行數隨文字長度增加、隨寬度減少', () => {
    expect(estimateLines(LONG, 300, 14)).toBeGreaterThan(estimateLines(LONG, 600, 14));
    expect(estimateLines(LONG.repeat(3), 300, 14)).toBeGreaterThan(estimateLines(LONG, 300, 14));
  });

  it('clampText：放得下原樣回傳', () => {
    const r = clampText('  短句  ', { width: 300, fontSize: 14, maxLines: 1 });
    expect(r).toMatchObject({ text: '短句', truncated: false });
  });

  it('clampText：放不下以「…」收尾，且估算寬度不超過行數預算', () => {
    const r = clampText(LONG.repeat(4), { width: 300, fontSize: 14, maxLines: 2 });
    expect(r.truncated).toBe(true);
    expect(r.text.endsWith('…')).toBe(true);
    expect(estimateTextWidth(r.text, 14)).toBeLessThanOrEqual(300 * 2);
    expect(estimateLines(r.text, 300, 14)).toBeLessThanOrEqual(2);
  });

  it('clampText：換行與連續空白併成單一空白', () => {
    expect(clampText('第一行\n\n第二行', { width: 600, fontSize: 14 }).text).toBe('第一行 第二行');
  });
});

describe('fitList：條列塞進行數預算', () => {
  const opts = { width: 300, fontSize: 14, maxLines: 4 };
  const linesOf = (r) => r.items.reduce((n, it) => n + estimateLines(it.label ? `${it.label}：${it.text}` : it.text, 300, 14), 0)
    + (r.omitted > 0 ? 1 : 0);

  it('全部放得下：不截斷、不省略', () => {
    const r = fitList(['甲', '乙', '丙'], opts);
    expect(r.items.map((it) => it.text)).toEqual(['甲', '乙', '丙']);
    expect(r.omitted).toBe(0);
  });

  it('空項目與空白被濾掉；含換行的字串拆成多項', () => {
    const r = fitList(['甲', '', '  ', null, '乙\n丙'], opts);
    expect(r.items.map((it) => it.text)).toEqual(['甲', '乙', '丙']);
  });

  it('放不下：省略的項數正確，且總行數（含「另 n 項」那一行）不超過預算', () => {
    const items = Array.from({ length: 12 }, (_, i) => `第 ${i + 1} 項`);
    const r = fitList(items, opts);
    expect(r.items.length + r.omitted).toBe(12);
    expect(r.omitted).toBeGreaterThan(0);
    expect(linesOf(r)).toBeLessThanOrEqual(4);
  });

  it('單一項目超長：截短後仍在預算內', () => {
    const r = fitList([LONG.repeat(10)], opts);
    expect(r.items).toHaveLength(1);
    expect(r.items[0].truncated).toBe(true);
    expect(r.omitted).toBe(0);
    expect(linesOf(r)).toBeLessThanOrEqual(4);
  });

  it('多個超長項目：總行數不超過預算', () => {
    const r = fitList([LONG.repeat(3), LONG.repeat(3), LONG.repeat(3), '短'], { ...opts, maxLines: 6 });
    expect(linesOf(r)).toBeLessThanOrEqual(6);
    expect(r.items.length + r.omitted).toBe(4);
  });

  it('帶標籤的項目：標籤保留、文字不含標籤', () => {
    const r = fitList([{ label: '理念', text: '先做社群' }, { label: '方法', text: '' }], opts);
    expect(r.items).toEqual([{ label: '理念', text: '先做社群', truncated: false }]);
  });

  it('沒有任何項目', () => {
    expect(fitList([], opts)).toEqual({ items: [], omitted: 0 });
    expect(fitList(undefined, opts)).toEqual({ items: [], omitted: 0 });
  });
});

describe('paginateTable：表格分頁', () => {
  const columns = [{ label: '#', width: 56 }, { label: '名稱', width: 400, maxLines: 2 }];

  it('每頁的列高總和不超過可用高度；列數不遺失', () => {
    const rows = Array.from({ length: 60 }, (_, i) => [i + 1, i % 3 === 0 ? LONG : `機會 ${i + 1}`]);
    const pages = paginateTable(columns, rows);
    expect(pages.length).toBeGreaterThan(1);
    expect(pages.flat()).toHaveLength(60);
    for (const page of pages) {
      const h = page.reduce((s, r) => s + r.height, 0);
      expect(h).toBeLessThanOrEqual(DECK.bodyHeight - DECK.tableHeader);
    }
  });

  it('空白儲存格以「—」顯示；數字 0 保留', () => {
    const [page] = paginateTable(columns, [[0, '']]);
    expect(page[0].cells.map((c) => c.text)).toEqual(['0', '—']);
  });

  it('超過欄位行數上限的文字會截短', () => {
    const [page] = paginateTable(columns, [[1, LONG.repeat(5)]]);
    expect(page[0].cells[1].text.endsWith('…')).toBe(true);
    expect(page[0].cells[1].lines).toBe(2);
  });
});

describe('paginateTable：資料列比欄位多', () => {
  it('多出來的儲存格略過，不丟例外', () => {
    const pages = paginateTable([{ label: 'A', width: 200 }], [['a', '多的', '更多的'], []]);
    expect(pages[0][0].cells).toHaveLength(1);
    expect(pages[0][1].cells).toHaveLength(0);
  });
});

describe('fitNumberRows：分年數字表的欄寬', () => {
  const rows = (vals) => [{ label: '營收', strong: true, raw: vals }, { label: '資本支出 CAPEX', raw: vals.map(() => 1) }];
  const widthOf = (text) => Math.ceil(estimateTextWidth(text, 14) * 1.1);

  it('一般數字：欄寬取最小欄寬，數字完整顯示', () => {
    const r = fitNumberRows(rows([8, 14, 22]), { available: 522, minLabel: 130, years: 3, minCol: 96 });
    expect(r.yearCol).toBe(96);
    expect(r.rows[0].values).toEqual(['8', '14', '22']);
    expect(r.labelWidth).toBe(522 - 96 * 3);
  });

  it('大數字：欄寬跟著加寬，每個數字都比欄寬窄（不會疊到隔壁欄）', () => {
    const r = fitNumberRows(rows([3, 5, 123456.7]), { available: 522, minLabel: 130, years: 3, minCol: 96 });
    expect(r.rows[0].values[2]).toBe('123,456.7');
    for (const v of r.rows.flatMap((x) => x.values)) expect(widthOf(v)).toBeLessThan(r.yearCol);
  });

  it('年數多又有大數字、整張表放不下：先去掉小數；還是放不下才改萬／億縮寫。都在欄寬內，且不擠掉標籤欄', () => {
    const opts = { available: 522, minLabel: 130, years: 5, minCol: 72 };
    const whole = fitNumberRows(rows([3, 5, 8, 12.5, 123456.7]), opts);
    expect(whole.rows[0].values).toEqual(['3', '5', '8', '12.5', '123,457']); // 千以上才去小數，小數字不動
    const compact = fitNumberRows(rows([3, 5, 8, 12.5, 12345678.9]), opts);
    expect(compact.rows[0].values).toEqual(['3', '5', '8', '12.5', '1,235萬']); // 1,234.57萬、1,234.6萬 都比欄位寬
    // 欄位寬一點（每欄 90）：1,234,568 放不下，兩位小數的縮寫放得下就用兩位
    const mid = fitNumberRows(rows([3, 5, 8, 1234567.8]), { available: 460, minLabel: 100, years: 4, minCol: 72 });
    expect(mid.rows[0].values).toEqual(['3', '5', '8', '123.46萬']);
    for (const v of mid.rows.flatMap((x) => x.values)) expect(widthOf(v)).toBeLessThan(mid.yearCol);
    for (const r of [whole, compact]) {
      expect(r.yearCol * 5 + r.labelWidth).toBe(522);
      expect(r.labelWidth).toBeGreaterThanOrEqual(130);
      for (const v of r.rows.flatMap((x) => x.values)) expect(widthOf(v)).toBeLessThan(r.yearCol);
    }
  });

  it('億級數字縮寫；缺值顯示「—」；負零顯示 0', () => {
    const r = fitNumberRows([{ label: 'x', raw: [2.5e9, undefined, -0.01, 1, 1] }], { available: 400, minLabel: 150, years: 5, minCol: 72 });
    expect(r.rows[0].values.slice(0, 3)).toEqual(['25億', '—', '0']);
  });
});

describe('極端數字：大數字與百分比不會超出版面', () => {
  it('達成率：一般情況保留一位小數；放不下先去小數、再不行改縮寫，永遠在格子寬度內', () => {
    const base = { project: { name: 'x', targetSnapshot: { aspiration: 30, momentum: 18, growthGap: 12 } }, opportunities: [], plays: [], assumptions: [], years: 3, taxRate: 0.2 };
    // 用真的 computeRollup 產生（疊加效益＝自然增長 18＋收入綜效）
    const rollupOf = (total) => computeRollup({ momentum: 18, aspiration: 30, plays: [], synergies: { revenue: [0, 0, total - 18], cost: [0, 0, 0] }, yearIndex: 2, metric: 'revenue', taxRate: 0.2 });
    const normal = buildDeckSlides({ ...base, rollup: rollupOf(50.8) }).find((x) => x.kind === 'summary');
    expect(normal.tiles[3].value).toBe('169.3%');
    const huge = buildDeckSlides({ ...base, rollup: rollupOf(617303) }).find((x) => x.kind === 'summary');
    expect(huge.tiles[3].value).toBe('205.77萬%'); // 2,057,676.7% 與 2,057,677% 都放不下
    const large = buildDeckSlides({ ...base, rollup: rollupOf(30000.4) }).find((x) => x.kind === 'summary');
    expect(large.tiles[3].value).toBe('100,001%'); // 100,001.3% 放不下，去掉小數就放得下
    for (const v of [normal, huge, large].map((x) => x.tiles[3].value)) expect(estimateTextWidth(v, 38) * 1.1).toBeLessThanOrEqual(236);
    expect(huge.tiles[2].value).toBe('617,303');
  });

  it('達成率在封面、摘要、疊加效益三張投影片是同一種寫法', () => {
    for (const total of [50.8, 30000.4, 617303]) {
      const input = fixture();
      input.rollup = computeRollup({ momentum: 18, aspiration: 30, plays: [], synergies: { revenue: [0, 0, total - 18], cost: [0, 0, 0] }, yearIndex: 2, metric: 'revenue', taxRate: 0.2 });
      const slides = buildDeckSlides(input);
      const labels = [
        slides.find((x) => x.kind === 'cover').attainment,
        slides.find((x) => x.kind === 'summary').tiles[3].value,
        slides.find((x) => x.key === 'waterfall').attainment,
      ];
      expect(new Set(labels).size).toBe(1);
    }
  });
});

// ── 整份簡報 ────────────────────────────────────────────────────────────────

function fixture({ oppCount = 6, playCount = 2, years = 3, assumptionCount = 3, target = true } = {}) {
  const project = createProjectDoc({ name: '測試專案', uid: 'u1', email: 'a@b.c', displayName: '甲' });
  project.id = 'p1';
  project.settings = { ...project.settings, forecastYears: years };
  if (target) project.targetSnapshot = { aspiration: 30, momentum: 18, growthGap: 12 };
  project.synergies = { revenue: Array.from({ length: years }, () => 0.5), cost: Array.from({ length: years }, () => 0.1) };
  const opportunities = Array.from({ length: oppCount }, (_, i) => ({
    id: `o${i}`, no: i + 1, opportunityName: `機會 ${i + 1}：${LONG.slice(0, 10 + (i % 5) * 6)}`,
    sourceToolNames: ['工具 17', '工具 20'], tam: 10 * (i + 1), estRevenue: 1e7 * (i + 1),
    lastAggregate: {
      total: 12 + (i % 7), axes: { x: 2.5 + (i % 4) * 0.5, y: 2.5 + (i % 3) * 0.5 },
      perDim: { size: { mean: 3 }, potential: { mean: 3.5 }, path: { mean: 4 }, rightToWin: { mean: 2.5 } },
    },
    shortlist: { included: i < 3 },
    excluded: { flag: i === oppCount - 1 && oppCount > 3, reason: '先保留' },
  }));
  const plays = Array.from({ length: playCount }, (_, i) => {
    const p = { id: `play${i}`, ...createPlayDoc({ name: `策略方案 ${i + 1}`, formation: i % 2 ? 'extend' : 'merge', mergeCriteria: ['共同的價值主張或主題'], extendTheme: '延伸主題', sourceOppIds: ['o0', 'o1'], oneLiner: LONG }, opportunities.slice(0, 2), { forecastYears: years }) };
    p.bizplan.fin.pnl.revenue = Array.from({ length: years }, (_, y) => 3 + y * 2 + i);
    p.bizplan.fin.pnl.cogs = Array.from({ length: years }, (_, y) => 1 + y);
    p.bizplan.fin.pnl.opex = Array.from({ length: years }, () => 1);
    p.bizplan.fin.capex = Array.from({ length: years }, () => 0.5);
    p.bizplan.risks = Array.from({ length: 6 }, (_, k) => ({ risk: `風險 ${k + 1}`, likelihood: '中', impact: '高', mitigation: LONG }));
    p.templates.t2.content.usp = Array.from({ length: 20 }, (_, k) => `賣點 ${k + 1}：${LONG}`);
    return p;
  });
  const assumptions = Array.from({ length: assumptionCount }, (_, i) => ({ id: `a${i}`, ...createAssumptionDoc({ text: `假設 ${i + 1}：${LONG}`, targetLabel: '方案 1 營收 Y1', source: '內部資料', confidence: 'medium' }) }));
  const settings = project.settings;
  const taxRate = settings.taxRate ?? 0.2;
  const t = project.targetSnapshot;
  const rollup = computeRollup({ momentum: t?.momentum || 0, aspiration: t?.aspiration || 0, plays, synergies: project.synergies, yearIndex: years - 1, metric: 'revenue', taxRate });
  const totalsTable = yearlyTotals(plays, project.synergies, { years, taxRate });
  const checkRun = runChecks({ momentum: t?.momentum || 0, aspiration: t?.aspiration || 0, opportunities, plays, synergies: project.synergies, assumptions, settings });
  return { project, opportunities, plays, assumptions, rollup, totalsTable, checkRun, years, taxRate, versionLabel: 'v1', generatedAt: Date.UTC(2026, 11, 13, 4) };
}

describe('buildDeckSlides：整份簡報', () => {
  it('依 BCG 五步驟排序，每個方案三張', () => {
    const slides = buildDeckSlides(fixture());
    expect(slides.map((s) => s.key)).toEqual([
      'cover', 'summary', 'longlist-1', 'scoring-1', 'matrix', 'plays-1',
      'play-1-model', 'play-1-market', 'play-1-bizplan',
      'play-2-model', 'play-2-market', 'play-2-bizplan',
      'waterfall', 'totals', 'consensus', 'assumptions-1',
    ]);
  });

  it('頁碼連續、總頁數一致、key 不重複', () => {
    const slides = buildDeckSlides(fixture({ oppCount: 45, assumptionCount: 40, playCount: 3 }));
    expect(slides.map((s) => s.page)).toEqual(slides.map((_, i) => i + 1));
    expect(new Set(slides.map((s) => s.total))).toEqual(new Set([slides.length]));
    expect(new Set(slides.map((s) => s.key)).size).toBe(slides.length);
  });

  it('長清單與假設清單過長會分頁，標題帶頁次，列數不遺失', () => {
    const slides = buildDeckSlides(fixture({ oppCount: 45, assumptionCount: 40 }));
    const longlist = slides.filter((s) => s.key.startsWith('longlist-'));
    expect(longlist.length).toBeGreaterThan(1);
    expect(longlist[0].title).toContain(`（1／${longlist.length}）`);
    expect(longlist.reduce((n, s) => n + s.rows.length, 0)).toBe(45);
    const assumptions = slides.filter((s) => s.key.startsWith('assumptions-'));
    expect(assumptions.reduce((n, s) => n + s.rows.length, 0)).toBe(40);
    expect(assumptions[0].title).toBe(`假設清單（1／${assumptions.length}）`); // 則數在小標，不會連兩組括號
    expect(assumptions[0].kicker).toBe('附錄｜共 40 則');
  });

  it('評分表依總分由高到低、不含保留池；矩陣名次與表格一致', () => {
    const input = fixture({ oppCount: 9 });
    const slides = buildDeckSlides(input);
    const scoring = slides.find((s) => s.key === 'scoring-1');
    expect(scoring.rows).toHaveLength(8); // 9 個機會，1 個在保留池
    const totals = scoring.rows.map((r) => Number(r.cells[6].text));
    expect(totals).toEqual([...totals].sort((a, b) => b - a));
    const matrix = slides.find((s) => s.key === 'matrix');
    expect(matrix.scored).toHaveLength(8);
    expect(Object.values(matrix.rankOf).sort((a, b) => a - b)).toEqual([1, 2, 3, 4, 5, 6, 7, 8]);
    expect(matrix.quadrants.reduce((n, q) => n + q.count, 0)).toBe(8);
    expect(matrix.shortlist.map((o) => o.rank)).toEqual([...matrix.shortlist.map((o) => o.rank)].sort((a, b) => a - b));
  });

  it('六宮格每格的條列不超過行數預算', () => {
    const slides = buildDeckSlides(fixture());
    const width = Math.floor((DECK.bodyWidth - DECK.gridGap * 2) / 3) - DECK.gridBoxPadX * 2 - DECK.gridBullet;
    for (const s of slides.filter((x) => x.kind === 'grid')) {
      expect(s.boxes).toHaveLength(6);
      for (const b of s.boxes) {
        const lines = b.list.items.reduce((n, it) => n + estimateLines(it.label ? `${it.label}：${it.text}` : it.text, width, DECK.gridFont), 0)
          + (b.list.omitted > 0 ? 1 : 0);
        expect(lines).toBeLessThanOrEqual(DECK.gridBoxLines);
      }
    }
    const usp = slides.find((s) => s.key === 'play-1-model').boxes.find((b) => b.title.startsWith('獨特賣點'));
    expect(usp.list.items.length + usp.list.omitted).toBe(20);
  });

  it('財務頁：年數與設定一致；風險超過 4 項時列 3 項並標示其餘', () => {
    const slides = buildDeckSlides(fixture({ years: 5 }));
    const biz = slides.find((s) => s.key === 'play-1-bizplan');
    expect(biz.yearLabels).toEqual(['第一年', '第二年', '第三年', '第四年', '第五年']);
    expect(biz.finRows.every((r) => r.values.length === 5)).toBe(true);
    expect(biz.finRows[0].values[0]).toBe('3'); // 營收第一年
    expect(biz.yearCol * 5).toBeLessThanOrEqual(522 - 130);
    expect(biz.risks).toHaveLength(3);
    expect(biz.risksOmitted).toBe(3);
    expect(biz.feasibility.map((f) => f.answer)).toEqual(['未答', '未答', '未答', '未答']);
  });

  it('瀑布圖：各段首尾相接，總計等於疊加效益；方案過多時併成「其他」', () => {
    const input = fixture({ playCount: 9 });
    const wf = buildDeckSlides(input).find((s) => s.key === 'waterfall');
    const plays = wf.segments.filter((s) => s.kind === 'play');
    expect(plays).toHaveLength(DECK.waterfallMaxPlays);
    expect(plays[plays.length - 1].name).toBe('其他 4 個方案');
    for (let i = 1; i < wf.segments.length - 1; i += 1) expect(wf.segments[i].from).toBeCloseTo(wf.segments[i - 1].to, 6);
    const total = wf.segments[wf.segments.length - 1];
    expect(total.kind).toBe('total');
    expect(total.value).toBeCloseTo(input.rollup.total, 6);
    expect(plays.reduce((n, s) => n + s.value, 0)).toBeCloseTo(input.rollup.playBars.reduce((n, b) => n + b.value, 0), 6);
  });

  it('名次與 P-05 排序表同一份清單：有總分但沒有座標的機會不占名次（P05Matrix 的 scored 篩選）', () => {
    const input = fixture({ oppCount: 4 });
    // o0 總分最高但沒有座標：P-05 的排序表與矩陣都不會列它
    input.opportunities[0].lastAggregate = { total: 99, axes: null, perDim: {} };
    const expected = input.opportunities
      .filter((o) => o.lastAggregate?.axes && !o.excluded?.flag)
      .sort((a, b) => (b.lastAggregate?.total || 0) - (a.lastAggregate?.total || 0))
      .map((o) => o.id);
    const slides = buildDeckSlides(input);
    const matrix = slides.find((s) => s.key === 'matrix');
    expect(matrix.rankOf.o0).toBeUndefined();
    expect(Object.entries(matrix.rankOf).sort((a, b) => a[1] - b[1]).map(([id]) => id)).toEqual(expected);
    const scoring = slides.find((s) => s.key === 'scoring-1');
    expect(scoring.rows.map((r) => r.cells[1].text)).toEqual(expected.map((id) => input.opportunities.find((o) => o.id === id).opportunityName));
    expect(slides.find((s) => s.kind === 'summary').funnel[1]).toEqual({ label: '完成評分', value: expected.length });
  });

  it('分年彙總：各表的方案列加總（含綜效）等於總計；方案過多時併成「其他」', () => {
    const input = fixture({ playCount: 8 });
    const totals = buildDeckSlides(input).find((s) => s.key === 'totals');
    expect(totals.tables.map((t) => t.title)).toEqual(['營收', '成本', '利潤（EBIT）', '資本支出 CAPEX']);
    const num = (v) => Number(String(v).replace(/,/g, ''));
    for (const t of totals.tables) {
      expect(t.rows.length).toBeLessThanOrEqual(DECK.totalsMaxPlays + 2);
      const body = t.rows.slice(0, -1);
      const last = t.rows[t.rows.length - 1];
      expect(last.label).toBe('總計');
      for (let y = 0; y < 3; y += 1) {
        expect(body.reduce((n, r) => n + num(r.values[y]), 0)).toBeCloseTo(num(last.values[y]), 6);
      }
    }
    expect(totals.tables[0].rows.some((r) => r.label === '其他 4 個方案')).toBe(true);
  });

  it('分年彙總：成本綜效是「省下的成本」——成本表列為負數、利潤表列為正數，總計與 yearlyTotals 相同', () => {
    const input = fixture({ playCount: 2 });
    input.project.synergies = { revenue: [1, 1, 1], cost: [2, 2, 2] }; // 夠大，正負號寫反會差 4
    input.totalsTable = yearlyTotals(input.plays, input.project.synergies, { years: 3, taxRate: input.taxRate });
    const totals = buildDeckSlides(input).find((s) => s.key === 'totals');
    const num = (v) => Number(String(v).replace(/,/g, ''));
    const [revenue, cost, profit] = totals.tables;
    const row = (t, label) => t.rows.find((r) => r.label === label).values.map(num);
    expect(row(cost, '成本綜效（節省）')).toEqual([-2, -2, -2]);
    expect(row(profit, '綜效')).toEqual([3, 3, 3]);
    expect(row(revenue, '收入綜效')).toEqual([1, 1, 1]);
    const want = input.totalsTable.totals;
    for (const [t, key] of [[revenue, 'revenue'], [cost, 'cost'], [profit, 'profit']]) {
      const body = t.rows.slice(0, -1);
      for (let y = 0; y < 3; y += 1) {
        expect(row(t, '總計')[y]).toBeCloseTo(want[key][y], 6);
        expect(body.reduce((n, r) => n + num(r.values[y]), 0)).toBeCloseTo(want[key][y], 6);
      }
    }
  });

  it('沒有方案、沒有目標、沒有評分：只出有資料的頁，不丟例外', () => {
    const input = fixture({ oppCount: 0, playCount: 0, assumptionCount: 0, target: false });
    const slides = buildDeckSlides(input);
    expect(slides.map((s) => s.key)).toEqual(['cover', 'summary', 'consensus']);
    expect(slides[0].target).toBeNull();
    expect(slides[1].tiles.find((t) => t.label === '目標達成率').value).toBe('—');
  });

  it('完全沒有輸入也不丟例外', () => {
    expect(buildDeckSlides().map((s) => s.key)).toEqual(['cover', 'consensus']);
    expect(buildDeckSlides({ project: null })[0].projectName).toBe('未命名專案');
  });

  it('封面與頁尾：版本、日期、專案名', () => {
    const slides = buildDeckSlides(fixture());
    expect(slides[0]).toMatchObject({ kind: 'cover', projectName: '測試專案', versionLabel: 'v1', attainment: expect.stringMatching(/%$/) });
    expect(slides[0].dateLabel).toMatch(/^2026\/12\/1[34]$/);
    expect(slides[1].footer).toBe('測試專案｜v1');
  });

  it('投影片尺寸為 16:9', () => {
    expect(SLIDE.width / SLIDE.height).toBeCloseTo(16 / 9, 5);
  });
});
