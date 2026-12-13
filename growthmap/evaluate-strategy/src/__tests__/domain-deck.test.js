import { describe, it, expect } from 'vitest';
import { validateDeck } from '@growthmap/deck';
import {
  tableDecimals, deckDecimals, DECK, estimateLines, clampText, fitList, paginateTable, fitNumberRows, buildDeckSlides, waterfallSteps,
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
    const pages = paginateTable(columns, rows, { width: 456 });
    expect(pages.length).toBeGreaterThan(1);
    expect(pages.flat()).toHaveLength(60);
    for (const page of pages) {
      expect(page.reduce((s, r) => s + r.height, 0)).toBeLessThanOrEqual(DECK.tableRoom);
    }
  });

  it('單行資料每頁 13 列（列高 36）；兩行的列較高、每頁列數較少', () => {
    const one = paginateTable([{ label: 'A', width: 400 }], Array.from({ length: 30 }, (_, i) => [`第 ${i}`]));
    expect(one[0]).toHaveLength(13);
    const two = paginateTable([{ label: 'A', width: 400, maxLines: 2 }], Array.from({ length: 30 }, () => [LONG]), { width: 400 });
    expect(two[0].length).toBeLessThan(13);
    expect(two[0][0].lines).toBe(2);
  });

  it('空白儲存格以「—」顯示（欄位 empty:\'\' 則留白）；數字 0 保留', () => {
    const [page] = paginateTable([{ label: 'A', width: 100 }, { label: 'B', width: 100 }, { label: 'C', width: 100, empty: '' }], [[0, '', '']]);
    expect(page[0].cells.map((c) => c.text)).toEqual(['0', '—', '']);
  });

  it('超過欄位行數上限的文字會截短，並以「…」收尾', () => {
    const [page] = paginateTable(columns, [[1, LONG.repeat(5)]], { width: 456 });
    expect(page[0].cells[1].text.endsWith('…')).toBe(true);
    expect(page[0].lines).toBeLessThanOrEqual(2);
  });

  it('資料列比欄位多：多出來的儲存格略過，不丟例外', () => {
    const pages = paginateTable([{ label: 'A', width: 200 }], [['a', '多的', '更多的'], []]);
    expect(pages[0][0].cells).toHaveLength(1);
    expect(pages[0][1].cells).toHaveLength(0);
  });
});

describe('fitNumberRows：分年數字表的數字寫法與欄寬', () => {
  const rows = (vals) => [{ label: '營收', strong: true, raw: vals }, { label: '資本支出', raw: vals.map(() => 1) }];
  const widthOf = (text) => Math.ceil(estimateTextWidth(text, 14) * 1.1);
  const all = (r) => r.rows.flatMap((x) => x.values);

  it('規則 1、2：預設完整數字＋千分位；表內全是整數 → 0 位小數', () => {
    const r = fitNumberRows(rows([8, 14, 22000]), { available: 522, minLabel: 130, years: 3, minCol: 96 });
    expect(r.rows[0].values).toEqual(['8', '14', '22,000']);
    expect(r.unit).toBeNull();
    expect(r.yearCol).toBe(96);
    expect(r.labelWidth).toBe(522 - 96 * 3);
  });

  it('規則 2：有任何小數 → 整張表每個儲存格都 1 位小數（8.0／14.0／22.0、3.0／5.5／9.0）', () => {
    const r = fitNumberRows([
      { label: '營收', raw: [8, 14, 22] },
      { label: '毛利', raw: [3, 5.5, 9] },
    ], { available: 522, minLabel: 130, years: 3, minCol: 96 });
    expect(r.rows[0].values).toEqual(['8.0', '14.0', '22.0']);
    expect(r.rows[1].values).toEqual(['3.0', '5.5', '9.0']);
  });

  it('規則 2：呼叫端可傳入全簡報共用的位數（同一個值在不同表寫法相同）', () => {
    const r = fitNumberRows(rows([8, 14, 22]), { available: 522, minLabel: 130, years: 3, minCol: 96, decimals: 1 });
    expect(r.rows[0].values).toEqual(['8.0', '14.0', '22.0']);
  });

  it('0.04 這種值不顯示成 0.0：該表改 2 位小數，其他格同位數', () => {
    const r = fitNumberRows([{ label: 'x', raw: [0.04, 3, 5.5] }], { available: 522, minLabel: 130, years: 3, minCol: 96 });
    expect(r.rows[0].values).toEqual(['0.04', '3.00', '5.50']);
  });

  it('大數字：欄寬跟著加寬、每個數字都比欄寬窄，仍不縮寫', () => {
    const r = fitNumberRows(rows([3, 5, 123456.7]), { available: 522, minLabel: 130, years: 3, minCol: 96 });
    expect(r.rows[0].values).toEqual(['3.0', '5.0', '123,456.7']);
    expect(r.unit).toBeNull();
    for (const v of all(r)) expect(widthOf(v)).toBeLessThan(r.yearCol);
  });

  it('規則 3(c)：完整數字放不下才縮寫成萬，整張表同一單位、同一小數位數，回報 unit', () => {
    const r = fitNumberRows([{ label: '營收', raw: [3000, 5000, 8000, 12000, 123456789] }], { available: 522, minLabel: 130, years: 5, minCol: 72 });
    expect(r.unit).toBe('萬');
    expect(r.rows[0].values).toEqual(['0.30萬', '0.50萬', '0.80萬', '1.20萬', '12,345.68萬']); // 最小非 0 值 3000 → 0.3 萬 → 至少兩位有效數字
    for (const v of all(r)) expect(widthOf(v)).toBeLessThanOrEqual(r.yearCol);
  });

  it('極大值與極小值同表：不得有任何非 0 的值顯示成 0 或 0.0（做不到就不縮寫、維持完整數字）', () => {
    const r = fitNumberRows([{ label: 'x', raw: [0.1, 3, 5, 8, 123456.7] }], { available: 522, minLabel: 130, years: 5, minCol: 72 });
    expect(r.unit).toBeNull();
    expect(r.rows[0].values).toEqual(['0.1', '3.0', '5.0', '8.0', '123,456.7']);
    const q = fitNumberRows([{ label: 'x', raw: [12, 0.5, 3, 8, 123456789] }], { available: 522, minLabel: 130, years: 5, minCol: 72 });
    for (const i of [0, 1, 2, 3, 4]) expect(q.rows[0].values[i]).not.toMatch(/^-?0(\.0+)?(萬|億)?$/);
  });

  it('億級縮寫、缺值顯示「—」、0 照寫、四捨五入成 0 不留負號', () => {
    const r = fitNumberRows([{ label: 'x', raw: [2.5e9, undefined, 0, 1e9, 1e9] }], { available: 400, minLabel: 150, years: 5, minCol: 72 });
    expect(r.unit).toBe('億');
    expect(r.rows[0].values).toEqual(['25', '—', '0', '10', '10'].map((v, i) => (i === 1 || i === 2 ? v : `${v}億`)));
    const z = fitNumberRows([{ label: 'x', raw: [-0.01, 1] }], { available: 400, minLabel: 150, years: 2, minCol: 72, decimals: 1 });
    expect(z.rows[0].values[0]).toBe('0.0');
  });
});

describe('tableDecimals／deckDecimals', () => {
  it('全整數 → 0；有小數 → 1；整張簡報共用同一個位數', () => {
    expect(tableDecimals([1, 2, 3])).toBe(0);
    expect(tableDecimals([1, 2.5])).toBe(1);
    expect(tableDecimals([])).toBe(0);
    expect(tableDecimals([0.04, 3, 5.5])).toBe(2); // 0.04 不可顯示成 0.0
    expect(tableDecimals([0.06, 3])).toBe(1);
    expect(tableDecimals([0.004, 3])).toBe(2); // 上限 2 位
    const input = fixture();
    expect(deckDecimals(input.plays, input.totalsTable, input.taxRate)).toBe(1);
  });
});

describe('fitNumberRows：套件表格的儲存格內距', () => {
  it('gap 加大＝欄寬加寬；標籤欄預留內距後再截斷', () => {
    const rows = [{ label: '資本支出 CAPEX（含設備與土地購置費用）', raw: [123456.7, 1, 1] }];
    const a = fitNumberRows(rows, { available: 556, minLabel: 140, years: 3, minCol: 96 });
    const b = fitNumberRows(rows, { available: 556, minLabel: 140, years: 3, minCol: 96, gap: 34, labelPad: 34 });
    expect(b.yearCol).toBeGreaterThanOrEqual(a.yearCol);
    expect(estimateTextWidth(b.rows[0].label, 14)).toBeLessThanOrEqual(b.labelWidth - 34);
  });
});

describe('極端數字：大數字與百分比不會超出版面', () => {
  const kpiOf = (deck, label) => deck.slides.find((x) => x.title === '評估結論一覽').blocks[0].items.find((i) => i.label.startsWith(label));
  const base = { project: { name: 'x', targetSnapshot: { aspiration: 30, momentum: 18, growthGap: 12 } }, opportunities: [], plays: [], assumptions: [], years: 3, taxRate: 0.2 };
  // 用真的 computeRollup 產生（疊加效益＝自然增長 18＋收入綜效）
  const rollupOf = (total) => computeRollup({ momentum: 18, aspiration: 30, plays: [], synergies: { revenue: [0, 0, total - 18], cost: [0, 0, 0] }, yearIndex: 2, metric: 'revenue', taxRate: 0.2 });

  it('達成率：一般情況保留一位小數；放不下先去小數、再不行改縮寫，永遠在 KPI 卡的寬度內', () => {
    const normal = kpiOf(buildDeckSlides({ ...base, rollup: rollupOf(50.8) }), '目標達成率').value;
    expect(normal).toBe('169.3%');
    const huge = kpiOf(buildDeckSlides({ ...base, rollup: rollupOf(617303) }), '目標達成率').value;
    expect(huge).toBe('205.8萬%'); // 2,057,676.7% 與 2,057,677% 都放不下
    const large = kpiOf(buildDeckSlides({ ...base, rollup: rollupOf(30000.4) }), '目標達成率').value;
    expect(large).toBe('100,001%'); // 100,001.3% 放不下，去掉小數就放得下
    for (const v of [normal, huge, large]) expect(estimateTextWidth(v, 42) * 1.1).toBeLessThanOrEqual(226);
    expect(kpiOf(buildDeckSlides({ ...base, rollup: rollupOf(617303) }), '疊加效益').value).toBe('617,303');
  });

  it('達成率在摘要與疊加效益兩張投影片是同一種寫法', () => {
    for (const total of [50.8, 30000.4, 617303]) {
      const input = fixture();
      input.rollup = computeRollup({ momentum: 18, aspiration: 30, plays: [], synergies: { revenue: [0, 0, total - 18], cost: [0, 0, 0] }, yearIndex: 2, metric: 'revenue', taxRate: 0.2 });
      const deck = buildDeckSlides(input);
      const fromSummary = kpiOf(deck, '目標達成率').value;
      const facts = deck.slides.find((x) => x.title?.startsWith('疊加效益與目標達成')).blocks.find((b) => b.type === 'facts');
      expect(facts.items.find((i) => i.label === '達成率').value).toBe(fromSummary);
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

// ── 整份簡報（Deck 規格）────────────────────────────────────────────────────

const slidesOf = (deck) => deck.slides;
const tagged = (deck, prefix) => deck.slides.filter((s) => s.kind === 'content' && s.tag?.startsWith(prefix));
const tableOf = (slide) => slide.blocks.find((b) => b.type === 'table');
const cellText = (c) => (c && typeof c === 'object' ? c.text : c);
const num = (v) => Number(String(v).replace(/,/g, ''));
// 每張投影片、每個區塊裡出現過的所有字串（斷言「不出 NaN／undefined」用）
const everyString = (value, out = []) => {
  if (typeof value === 'string') out.push(value);
  else if (Array.isArray(value)) value.forEach((v) => everyString(v, out));
  else if (value && typeof value === 'object') Object.values(value).forEach((v) => everyString(v, out));
  return out;
};

describe('buildDeckSlides：骨架', () => {
  it('回傳 Deck：meta 與 slides；通過套件的 validateDeck', () => {
    const deck = buildDeckSlides(fixture());
    expect(deck.meta.unit).toBe('成長藍圖｜第四堂　評估策略 Evaluate');
    expect(deck.meta.fileBase).toBe('評估策略簡報_測試專案_v1');
    expect(validateDeck(deck)).toEqual([]);
  });

  it('第一張封面、第二張目錄、最後一張結尾；六個章節頁（01–06）依序出現', () => {
    const deck = buildDeckSlides(fixture());
    const slides = slidesOf(deck);
    expect(slides[0]).toMatchObject({ kind: 'cover', hero: 'EVALUATE', title: '評估策略', subtitle: '測試專案' });
    expect(slides[0].date).toMatch(/^2026\.12\.1[34]｜v1$/);
    expect(slides[1].kind).toBe('agenda');
    expect(slides[slides.length - 1].kind).toBe('closing');
    const sections = slides.filter((s) => s.kind === 'section');
    expect(sections.map((s) => s.no)).toEqual(['01', '02', '03', '04', '05', '06']);
    expect(slides[1].items).toEqual(sections.map((s) => s.title));
    // 章節頁與內容頁的順序：每個章節頁之後的內容頁標籤都屬於該章
    let current = null;
    for (const s of slides) {
      if (s.kind === 'section') current = s.no;
      else if (s.kind === 'content' && current && s.tag?.match(/^0\d/)) expect(s.tag.slice(0, 2)).toBe(current);
    }
  });

  it('摘要頁緊接目錄：目標、自然增長、疊加效益、達成率四張數字卡，數字與輸入一致', () => {
    const input = fixture();
    const summary = buildDeckSlides(input).slides[2];
    expect(summary).toMatchObject({ kind: 'content', title: '評估結論一覽' });
    const [target, momentum, total, pct] = summary.blocks[0].items;
    expect(target.value).toBe('30');
    expect(momentum.value).toBe('18');
    expect(total.value).toBe(amountText(input.rollup.total));
    expect(pct.value).toBe(`${input.rollup.attainmentPct}%`);
    const funnel = summary.blocks[1];
    expect(funnel.series[0].values).toEqual([6, 5, 3, 2]); // 長清單 6、完成評分 5（1 個在保留池）、短名單 3、方案 2
  });

  it('頁尾沒有逐頁的專案名：專案名只在封面與結尾', () => {
    const deck = buildDeckSlides(fixture());
    expect(deck.slides[0].subtitle).toBe('測試專案');
    expect(deck.slides[deck.slides.length - 1].subtitle).toBe('測試專案｜v1');
  });
});

const amountText = (v) => Number(v).toLocaleString('zh-TW', { maximumFractionDigits: 1 });

describe('buildDeckSlides：長清單與評分', () => {
  it('長清單與假設清單過長會分頁，標題帶頁次，列數不遺失', () => {
    const deck = buildDeckSlides(fixture({ oppCount: 45, assumptionCount: 40 }));
    const longlist = tagged(deck, '01');
    expect(longlist.length).toBeGreaterThan(1);
    expect(longlist[0].title).toBe(`新增長機會長清單（1／${longlist.length}）`);
    expect(longlist.reduce((n, s) => n + tableOf(s).rows.length, 0)).toBe(45);
    for (const s of longlist) expect(tableOf(s).rows.length).toBeLessThanOrEqual(13);
    const assumptions = deck.slides.filter((s) => s.title?.startsWith('假設清單'));
    expect(assumptions.reduce((n, s) => n + tableOf(s).rows.length, 0)).toBe(40);
    expect(assumptions[0].title).toBe(`假設清單（1／${assumptions.length}）`);
    expect(assumptions[0].note).toBe('共 40 則假設');
  });

  it('評分表依總分由高到低、不含保留池；矩陣名次與表格一致', () => {
    const deck = buildDeckSlides(fixture({ oppCount: 9 }));
    const scoring = tagged(deck, '02').find((s) => s.title.startsWith('四維評估'));
    const rows = tableOf(scoring).rows;
    expect(rows).toHaveLength(8); // 9 個機會，1 個在保留池
    expect(rows.map((r) => cellText(r[0]))).toEqual(['1', '2', '3', '4', '5', '6', '7', '8']);
    const totals = rows.map((r) => Number(cellText(r[6])));
    expect(totals).toEqual([...totals].sort((a, b) => b - a));
    const matrix = deck.slides.find((s) => s.title === '優先排序矩陣').blocks[0];
    expect(matrix.points.map((p) => p.no)).toEqual(['1', '2', '3', '4', '5', '6', '7', '8']);
    // 圖例名稱與評分表同一名次（名稱都在 14 字內時完全相同）
    const tableNames = rows.map((r) => cellText(r[1]));
    matrix.points.forEach((p, i) => expect(tableNames[i].startsWith(p.label.replace('…', ''))).toBe(true));
    // 象限標題帶數量，合計＝評分機會數
    const counts = matrix.quadrants.map((q) => Number(q.match(/（(\d+)）$/)[1]));
    expect(counts.reduce((a, b) => a + b, 0)).toBe(8);
    expect(matrix.points.filter((p) => p.tone === 'dark')).toHaveLength(3); // 短名單深色
  });

  it('名次與 P-05 排序表同一份清單：有總分但沒有座標的機會不占名次（P05Matrix 的 scored 篩選）', () => {
    const input = fixture({ oppCount: 4 });
    // o0 總分最高但沒有座標：P-05 的排序表與矩陣都不會列它
    input.opportunities[0].lastAggregate = { total: 99, axes: null, perDim: {} };
    const expected = input.opportunities
      .filter((o) => o.lastAggregate?.axes && !o.excluded?.flag)
      .sort((a, b) => (b.lastAggregate?.total || 0) - (a.lastAggregate?.total || 0))
      .map((o) => o.opportunityName);
    const deck = buildDeckSlides(input);
    const scoring = tagged(deck, '02').find((s) => s.title.startsWith('四維評估'));
    // 欄寬放不下的名稱會被截短（以「…」收尾）：比對前綴
    const shown = tableOf(scoring).rows.map((r) => cellText(r[1]));
    expect(shown).toHaveLength(expected.length);
    shown.forEach((name, i) => expect(expected[i].startsWith(name.replace(/…$/, ''))).toBe(true));
    expect(shown[0]).not.toBe(shown[1]);
    const funnel = deck.slides[2].blocks[1];
    expect(funnel.series[0].values[1]).toBe(expected.length);
    expect(deck.slides.find((s) => s.title === '優先排序矩陣').blocks[0].points).toHaveLength(expected.length);
  });

  it('矩陣：座標在 0–1、分隔線在範圍內；超過 30 點只畫前 30 名並在註記交代', () => {
    const deck = buildDeckSlides(fixture({ oppCount: 45 }));
    const slide = deck.slides.find((s) => s.title === '優先排序矩陣');
    const m = slide.blocks[0];
    expect(m.points).toHaveLength(DECK.matrixMaxPoints);
    for (const p of m.points) {
      expect(p.x).toBeGreaterThanOrEqual(0); expect(p.x).toBeLessThanOrEqual(1);
      expect(p.y).toBeGreaterThanOrEqual(0); expect(p.y).toBeLessThanOrEqual(1);
    }
    expect(m.xDivider).toBeGreaterThan(0); expect(m.xDivider).toBeLessThan(1);
    expect(slide.note).toContain('僅標示名次前 30 名');
    expect(m.points.map((p) => p.no)).toEqual(Array.from({ length: 30 }, (_, i) => String(i + 1)));
  });
});

describe('buildDeckSlides：策略方案與商業計劃', () => {
  it('每個方案四張（商業模式、市場評估、財務與資源、風險與 KSF），側欄標示方案名與第幾個', () => {
    const deck = buildDeckSlides(fixture());
    const plays = tagged(deck, '04');
    expect(plays.map((s) => s.title)).toEqual([
      '機會洞察與商業模式', '市場評估與取勝之道', '財務預估與資源', '風險與關鍵成功因子',
      '機會洞察與商業模式', '市場評估與取勝之道', '財務預估與資源', '風險與關鍵成功因子',
    ]);
    expect(plays[0].side).toMatchObject({ kicker: '策略方案 1／2', title: '策略方案 1' });
    expect(plays[4].side.kicker).toBe('策略方案 2／2');
    expect(plays[0].tag).toBe('04\u3000方案 1／2');
  });

  it('六格文字區塊：每格不超過視覺行數預算；放不下時有「…另 n 項」，投影片有註記', () => {
    const deck = buildDeckSlides(fixture());
    const model = tagged(deck, '04')[0];
    expect(model.blocks).toHaveLength(6);
    for (const b of model.blocks) {
      expect(b.type).toBe('text');
      const lines = b.lines.reduce((n, l) => n + estimateLines(l, DECK.boxWidth, 16), 0);
      expect(lines).toBeLessThanOrEqual(DECK.boxLines + 1); // 項目符號行寬略窄的容差
    }
    const usp = model.blocks.find((b) => b.title.startsWith('獨特賣點'));
    expect(usp.lines.some((l) => /^…另 \d+ 項$/.test(l))).toBe(true);
    const omitted = Number(usp.lines.find((l) => l.startsWith('…另')).match(/\d+/)[0]);
    expect(usp.lines.length - 1 + omitted).toBeGreaterThanOrEqual(20 - 1); // 20 項賣點：顯示的 + 另 n 項
    expect(model.note).toContain('匯出報告 PDF');
  });

  it('財務頁：年數與設定一致；營收第一年的數字與輸入一致', () => {
    const deck = buildDeckSlides(fixture({ years: 5 }));
    const fin = tagged(deck, '04').find((s) => s.title === '財務預估與資源');
    const t = tableOf(fin);
    expect(t.columns.map((c) => c.label)).toEqual(['財務預估', '第一年', '第二年', '第三年', '第四年', '第五年']);
    expect(t.rows.every((r) => r.length === 6)).toBe(true);
    expect(cellText(t.rows[0][1])).toBe('3.0'); // 營收第一年（整份簡報的財務表有小數，所以統一 1 位）
    expect(fin.blocks.find((b) => b.type === 'progress').items).toHaveLength(4);
    expect(fin.blocks.find((b) => b.type === 'facts').items.map((i) => i.label)).toEqual(['人力 FTE', '資本', '管理層', '執行時序']);
    expect(fin.blocks.find((b) => b.type === 'progress').items.map((i) => i.valueLabel)).toEqual(['未答', '未答', '未答', '未答']);
  });

  it('風險超過 4 項時列 3 項並以一列標示其餘；KSF 兩個清單照常', () => {
    const deck = buildDeckSlides(fixture());
    const risk = tagged(deck, '04').find((s) => s.title === '風險與關鍵成功因子');
    const rows = tableOf(risk).rows;
    expect(rows).toHaveLength(4);
    expect(cellText(rows[3][0])).toBe('…另 3 項風險');
    expect(risk.blocks.filter((b) => b.type === 'text').map((b) => b.title)).toEqual(['入場門檻（KSF）', '致勝關鍵（KSF）']);
    expect(risk.rows.reduce((a, b) => a + b, 0)).toBe(500);
  });
});

describe('buildDeckSlides：疊加效益與分年彙總', () => {
  it('瀑布圖：各段首尾相接，總計等於疊加效益；方案過多時併成「其他」；目標線', () => {
    const input = fixture({ playCount: 9 });
    const slide = buildDeckSlides(input).slides.find((s) => s.title?.startsWith('疊加效益與目標達成'));
    const wf = slide.blocks[0];
    expect(wf.type).toBe('waterfall');
    expect(wf.steps.length).toBeLessThanOrEqual(14);
    const plays = wf.steps.filter((s) => s.kind === 'delta').slice(0, -1); // 最後一個 delta 是綜效
    expect(plays).toHaveLength(DECK.waterfallMaxPlays);
    expect(plays[plays.length - 1].label).toBe('其他 4 個方案');
    expect(wf.steps[0]).toMatchObject({ kind: 'base', value: 18 });
    const last = wf.steps[wf.steps.length - 1];
    expect(last.kind).toBe('total');
    expect(last.value).toBeCloseTo(input.rollup.total, 6);
    const sum = wf.steps.slice(0, -1).reduce((n, s) => n + s.value, 0);
    expect(sum).toBeCloseTo(input.rollup.total, 6); // 起點＋各增量＝總計
    expect(plays.reduce((n, s) => n + s.value, 0)).toBeCloseTo(input.rollup.playBars.reduce((n, b) => n + b.value, 0), 6);
    expect(wf.target).toEqual({ value: 30, label: '目標 30' });
    expect(waterfallSteps(input.rollup)).toEqual(wf.steps);
  });

  it('疊加效益頁的事實欄：目標、疊加效益、達成率、差距與 rollup 一致；未達標時列出回頭路徑', () => {
    const input = fixture();
    const slide = buildDeckSlides(input).slides.find((s) => s.title?.startsWith('疊加效益與目標達成'));
    const facts = slide.blocks.find((b) => b.type === 'facts');
    expect(facts.items.map((i) => i.value)).toEqual(['30', amountText(input.rollup.total), `${input.rollup.attainmentPct}%`, `超出 ${amountText(-input.rollup.gapAmount)}`]);
    // 目標調高到 1000：未達標
    input.rollup = computeRollup({ momentum: 18, aspiration: 1000, plays: input.plays, synergies: input.project.synergies, yearIndex: 2, metric: 'revenue', taxRate: 0.2 });
    const unmet = buildDeckSlides(input).slides.find((s) => s.title?.startsWith('疊加效益與目標達成'));
    const callout = unmet.blocks.find((b) => b.type === 'callout');
    expect(callout.title).toBe('尚未達標，回頭路徑');
    expect(callout.text).toHaveLength(3);
  });

  it('分年彙總：各表的方案列加總（含綜效）等於總計；方案過多時併成「其他」', () => {
    const input = fixture({ playCount: 8 });
    const deck = buildDeckSlides(input);
    const tables = tagged(deck, '05').flatMap((s) => s.blocks.filter((b) => b.type === 'table'));
    expect(tables.map((t) => t.columns[0].label)).toEqual(['營收', '成本', '利潤（EBIT）', '資本支出']);
    for (const t of tables) {
      expect(t.rows.length).toBeLessThanOrEqual(DECK.totalsMaxPlays + 2);
      const body = t.rows.slice(0, -1);
      const last = t.rows[t.rows.length - 1];
      expect(cellText(last[0])).toBe('總計');
      for (let y = 1; y <= 3; y += 1) {
        expect(body.reduce((n, r) => n + num(cellText(r[y])), 0)).toBeCloseTo(num(cellText(last[y])), 6);
      }
      expect(t.totalRow).toBe(true);
    }
    expect(tables[0].rows.some((r) => cellText(r[0]) === '其他 4 個方案')).toBe(true);
  });

  it('分年彙總：方案少時四張表合併在同一頁；多時拆成兩頁', () => {
    const few = buildDeckSlides(fixture({ playCount: 2 }));
    expect(tagged(few, '05').filter((s) => s.title.startsWith('分年彙總'))).toHaveLength(1);
    const many = buildDeckSlides(fixture({ playCount: 5 }));
    expect(tagged(many, '05').filter((s) => s.title.startsWith('分年彙總'))).toHaveLength(2);
  });

  it('分年彙總：成本綜效是「省下的成本」——成本表列為負數、利潤表列為正數，總計與 yearlyTotals 相同', () => {
    const input = fixture({ playCount: 2 });
    input.project.synergies = { revenue: [1, 1, 1], cost: [2, 2, 2] }; // 夠大，正負號寫反會差 4
    input.totalsTable = yearlyTotals(input.plays, input.project.synergies, { years: 3, taxRate: input.taxRate });
    const deck = buildDeckSlides(input);
    const [revenue, cost, profit] = tagged(deck, '05').flatMap((s) => s.blocks.filter((b) => b.type === 'table'));
    const row = (t, label) => t.rows.find((r) => cellText(r[0]) === label).slice(1).map((c) => num(cellText(c)));
    expect(row(cost, '成本綜效（節省）')).toEqual([-2, -2, -2]);
    expect(row(profit, '綜效')).toEqual([3, 3, 3]);
    expect(row(revenue, '收入綜效')).toEqual([1, 1, 1]);
    const want = input.totalsTable.totals;
    for (const [t, key] of [[revenue, 'revenue'], [cost, 'cost'], [profit, 'profit']]) {
      const body = t.rows.slice(0, -1);
      for (let y = 0; y < 3; y += 1) {
        expect(row(t, '總計')[y]).toBeCloseTo(want[key][y], 6);
        expect(body.reduce((n, r) => n + num(cellText(r[y + 1])), 0)).toBeCloseTo(want[key][y], 6);
      }
    }
  });
});

describe('buildDeckSlides：空資料與極端資料', () => {
  it('沒有方案、沒有目標、沒有評分：骨架完整、缺資料處是佔位，通過 validateDeck', () => {
    const deck = buildDeckSlides(fixture({ oppCount: 0, playCount: 0, assumptionCount: 0, target: false }));
    expect(validateDeck(deck)).toEqual([]);
    expect(deck.slides[0].kind).toBe('cover');
    expect(deck.slides[deck.slides.length - 1].kind).toBe('closing');
    expect(deck.slides.filter((s) => s.kind === 'section')).toHaveLength(6);
    const empties = deck.slides.flatMap((s) => (s.blocks || []).filter((b) => b.type === 'empty'));
    expect(empties.map((b) => b.title)).toEqual(expect.arrayContaining(['尚未承接長清單', '尚未完成評分', '尚未建立策略方案', '尚未建立商業計劃', '尚未取得疊加效益', '尚未建立假設']));
    const summary = deck.slides[2].blocks[0].items;
    expect(summary.map((i) => i.value)).toEqual(['尚未設定', '尚未設定', expect.any(String), '尚未取得']);
  });

  it('完全沒有輸入也不丟例外；不出現 NaN、undefined、null 字樣', () => {
    for (const deck of [buildDeckSlides(), buildDeckSlides({ project: null }), buildDeckSlides(fixture({ oppCount: 0, playCount: 0, assumptionCount: 0, target: false }))]) {
      expect(validateDeck(deck)).toEqual([]);
      const text = everyString(deck).join('\n');
      expect(text).not.toMatch(/NaN|undefined|null|Infinity/);
    }
    expect(buildDeckSlides({ project: null }).slides[0].subtitle).toBe('未命名專案');
  });

  it('一般資料：不含 NaN／undefined', () => {
    const deck = buildDeckSlides(fixture());
    expect(validateDeck(deck)).toEqual([]);
    expect(everyString(deck).join('\n')).not.toMatch(/NaN|undefined|null|Infinity/);
  });

  it('極端資料（5 方案、5 年、45 機會、40 假設、超長文字）：通過 validateDeck，每頁列數與文字量都在預算內', () => {
    const input = fixture({ oppCount: 45, playCount: 5, years: 5, assumptionCount: 40 });
    input.project.name = '興濠企業 2027–2031 加速增長策略評估（涼感機能服飾事業部・含跨境與企業通路）專案'.repeat(2);
    input.opportunities.forEach((o, i) => { o.opportunityName = `${o.opportunityName}${LONG}`; o.tam = 1234567.89 * (i + 1); });
    input.plays.forEach((p, i) => { p.name = `${LONG}${i}`; p.bizplan.fin.pnl.revenue = [3, 5, 8, 12, 123456789.1]; });
    input.totalsTable = yearlyTotals(input.plays, input.project.synergies, { years: 5, taxRate: input.taxRate });
    const deck = buildDeckSlides(input);
    expect(validateDeck(deck)).toEqual([]);
    expect(everyString(deck).join('\n')).not.toMatch(/NaN|undefined|null|Infinity/);
    for (const s of deck.slides.filter((x) => x.kind === 'content')) {
      for (const b of s.blocks) {
        if (b.type === 'table') expect(b.rows.length).toBeLessThanOrEqual(14);
        if (b.type === 'text') expect(b.lines.length).toBeLessThanOrEqual(10);
        if (b.type === 'matrix') expect(b.points.length).toBeLessThanOrEqual(30);
        if (b.type === 'waterfall') expect(b.steps.length).toBeLessThanOrEqual(14);
      }
      expect(s.title.length).toBeLessThanOrEqual(24);
    }
    // 封面副標與結尾副標被截短、有「…」
    expect(deck.slides[0].subtitle.endsWith('…')).toBe(true);
    // 5 年財務表：最大的數字放得進欄寬（縮寫），表的年欄數＝5
    const fin = tagged(deck, '04').find((s) => s.title === '財務預估與資源');
    expect(tableOf(fin).columns).toHaveLength(6);
    expect(cellText(tableOf(fin).rows[0][5])).toMatch(/億|萬|,/);
  });

  it('檔名素材：fileBase 含專案名與版本', () => {
    expect(buildDeckSlides({ project: { name: '甲專案' }, versionLabel: '草稿' }).meta.fileBase).toBe('評估策略簡報_甲專案_草稿');
  });
});

describe('數字寫法一致、空專案標示、檔名', () => {
  it('完整數字放得下就不縮寫：整張表每個數字同一小數位數，前幾欄與最後一欄寫法一致', () => {
    const opts = { available: 556, minLabel: 110, years: 5, minCol: 82, gap: 34, labelPad: 34 };
    const r = fitNumberRows([
      { label: 'a', raw: [3, 5, 8, 12, 123456.7] },
      { label: 'b', raw: [1, 2, 3, 5, 63456.7] },
    ], opts);
    expect(r.unit).toBeNull();
    const all = r.rows.flatMap((x) => x.values);
    expect(all.every((v) => /\.\d$/.test(v))).toBe(true);
  });

  it('分年彙總：極端大數字時，每張表每個數字（0 除外）寫法一致', () => {
    const input = fixture({ playCount: 5, years: 5 });
    input.plays.forEach((p) => { p.bizplan.fin.pnl.revenue = [3, 5, 8, 12, 123456789.1]; });
    input.totalsTable = yearlyTotals(input.plays, input.project.synergies, { years: 5, taxRate: input.taxRate });
    const tables = tagged(buildDeckSlides(input), '05').flatMap((s) => s.blocks.filter((b) => b.type === 'table'));
    const cells = tables.flatMap((t) => t.rows.flatMap((r) => r.slice(1).map(cellText)));
    const units = new Set(cells.filter((c) => c !== '0').map((c) => c.replace(/[\d.,-]/g, '')));
    expect(units.size).toBe(1);
  });

  it('並排的分年彙總表不置中：由頁面頂端開始排，表頭對齊', () => {
    const slides = tagged(buildDeckSlides(fixture({ playCount: 5 })), '05').filter((s) => s.title.startsWith('分年彙總'));
    for (const slide of slides) for (const b of slide.blocks) expect(b.valign).toBeUndefined();
  });

  it('沒有任何方案：疊加效益與自然增長標示「尚無方案」，章節副標不寫達成率，計數全 0 時改用空白區塊；數字不變', () => {
    const input = fixture({ oppCount: 0, playCount: 0, assumptionCount: 0 });
    const deck = buildDeckSlides(input);
    const summary = deck.slides[2];
    const [, momentum, total, pct] = summary.blocks[0].items;
    expect(momentum.label).toBe('自然增長（尚無方案）');
    expect(total.label).toBe('疊加效益（尚無方案）');
    expect(total.value).toBe(amountText(input.rollup.total));
    expect(pct.value).toBe(`${input.rollup.attainmentPct}%`);
    expect(summary.blocks[1].type).toBe('empty');
    const section5 = deck.slides.find((x) => x.kind === 'section' && x.no === '05');
    expect(section5.subtitle).toBe('步驟五｜尚無策略方案，目前只有自然增長');
    const facts = deck.slides.find((x) => x.title?.startsWith('疊加效益與目標達成')).blocks.find((b) => b.type === 'facts');
    expect(facts.items[1].label).toBe('疊加效益（尚無方案）');
  });

  it('有方案時標題照舊', () => {
    const deck = buildDeckSlides(fixture());
    const [, momentum, total] = deck.slides[2].blocks[0].items;
    expect([momentum.label, total.label]).toEqual(['自然增長', '疊加效益']);
    expect(deck.slides[2].blocks[1].type).toBe('bars');
  });

  it('草稿與正式版的檔名用同一套：評估策略簡報_專案名_草稿／vN', () => {
    expect(buildDeckSlides({ project: { name: '甲' }, versionLabel: '草稿' }).meta.fileBase).toBe('評估策略簡報_甲_草稿');
    expect(buildDeckSlides({ project: { name: '甲' }, versionLabel: 'v3' }).meta.fileBase).toBe('評估策略簡報_甲_v3');
  });
});
