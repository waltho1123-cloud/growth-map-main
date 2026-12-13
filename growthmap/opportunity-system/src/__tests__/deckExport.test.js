import { validateDeck } from '@growthmap/deck';
import {
  buildOpportunityDeck,
  DECK_FILE_BASE,
  MAX_OPPORTUNITY_SLIDES,
  TABLE_ROWS_PER_PAGE,
  MAX_TABLE_PAGES,
} from '../utils/deckExport';
import { createEmptyOpportunity, createDefaultProjectMeta } from '../utils/schema';
import { computeChecks } from '../utils/checkEngine';
import { toYi, fmtAmount, fmtYi } from '../utils/amount';

const NOW = new Date(2026, 11, 14);

function mkOpp(i, over = {}) {
  const base = createEmptyOpportunity();
  return {
    ...base,
    id: `o${i}`,
    opportunityName: `機會 ${i}`,
    status: 'shortlisted',
    estRevenue: 50000000 * (i + 1), // 元
    usedTools: [17, 18],
    template1: { ...base.template1, growthLever: '拓展鄰近機會', growthDimension: '新產品', companyType: '堡壘' },
    template2: { ...base.template2, concept: `概念 ${i}`, targetCustomer: '中小企業', usp: '獨特價值', method: '直營通路' },
    template3: {
      ...base.template3,
      ratings: { size: 4, potential: 3, path: 5, rightToWin: 2 },
      ebitBand: '>5%', cagrBand: '>15%', potentialHurdles: '法規', successFactors: '夥伴',
    },
    ...over,
  };
}

function mkState(n, over = {}) {
  return {
    opportunities: Array.from({ length: n }, (_, i) => mkOpp(i)),
    projectMeta: {
      ...createDefaultProjectMeta(),
      targetSnapshot: { aspiration: 10, momentum: 6, growthGap: 4, currency: 'TWD', companyName: '示範企業' },
    },
    toolAnalyses: {
      17: { inputs: {}, insights: ['洞察 A', '洞察 B'], opportunitiesNote: [], status: 'completed', updatedAt: 1 },
    },
    lastCheckRun: null,
    longlistSnapshots: [],
    ...over,
  };
}

const allStrings = (deck) => JSON.stringify(deck);
const slidesOf = (deck, kind) => deck.slides.filter((s) => s.kind === kind);
const contentOf = (deck, tag) => deck.slides.filter((s) => s.kind === 'content' && s.tag && s.tag.includes(tag));

function expectSkeleton(deck) {
  expect(deck.slides[0].kind).toBe('cover');
  expect(deck.slides[1].kind).toBe('agenda');
  expect(deck.slides[deck.slides.length - 1].kind).toBe('closing');
  expect(slidesOf(deck, 'section')).toHaveLength(5);
  expect(slidesOf(deck, 'section').map((s) => s.no)).toEqual(['01', '02', '03', '04', '05']);
  expect(deck.meta.fileBase).toBe(DECK_FILE_BASE);
  const json = allStrings(deck);
  expect(json).not.toMatch(/NaN|undefined|\[object Object\]|null/);
}

describe('buildOpportunityDeck：骨架與合法性', () => {
  test('一般資料：validateDeck 為空、骨架正確', () => {
    const deck = buildOpportunityDeck(mkState(8), { now: NOW });
    expect(validateDeck(deck)).toEqual([]);
    expectSkeleton(deck);
    expect(deck.slides[0].date).toBe('2026.12.14');
    expect(deck.slides[0].kicker).toBe('示範企業');
  });

  test('空資料（全新使用者）：仍是完整簡報、缺資料處寫提示', () => {
    const deck = buildOpportunityDeck({
      opportunities: [], projectMeta: createDefaultProjectMeta(), toolAnalyses: {}, lastCheckRun: null, longlistSnapshots: [],
    }, { now: NOW });
    expect(validateDeck(deck)).toEqual([]);
    expectSkeleton(deck);
    const json = allStrings(deck);
    expect(json).toContain('尚未同步第二堂成長差距');
    expect(json).toContain('尚未產出任何工具洞察');
    expect(json).toContain('尚未建立任何增長機會');
    expect(json).toContain('尚未執行綜合檢查');
    expect(json).not.toContain('0%');
  });

  test('state 缺欄位（undefined／機會缺 template）也不拋錯', () => {
    const deck = buildOpportunityDeck({ opportunities: [{ id: 'x' }, null] }, { now: NOW });
    expect(validateDeck(deck)).toEqual([]);
    expectSkeleton(deck);
    expect(buildOpportunityDeck(undefined, { now: NOW }).slides.length).toBeGreaterThan(8);
  });

  test('極端資料：validateDeck 為空', () => {
    const long = '很長的文字內容 '.repeat(60);
    const T = 'ThisIsAVeryLongEnglishStringWithoutSpaces'.repeat(5);
    const st = mkState(70, {
      opportunities: Array.from({ length: 70 }, (_, i) => mkOpp(i, {
        opportunityName: i % 2 ? long : T,
        estRevenue: 123456789012,
        template2: { concept: long, targetCustomer: T, usp: long, method: long },
        template3: { ratings: { size: 5, potential: 5, path: 5, rightToWin: 5 }, ebitBand: long, cagrBand: long, potentialHurdles: long, successFactors: long },
        usedTools: Array.from({ length: 24 }, (_, k) => k + 1),
      })),
      toolAnalyses: Object.fromEntries(Array.from({ length: 24 }, (_, k) => [k + 1, { insights: Array.from({ length: 10 }, (_, j) => long + j) }])),
    });
    const deck = buildOpportunityDeck(st, { now: NOW });
    expect(validateDeck(deck)).toEqual([]);
    expectSkeleton(deck);
  });
});

describe('金額單位（元→億）與成長差距', () => {
  test('長清單合計（億）＝ toYi 加總；與 KPI、長條圖一致', () => {
    const st = mkState(3); // 5000 萬 + 1 億 + 1.5 億 = 2.75 億
    const deck = buildOpportunityDeck(st, { now: NOW });
    const sumYi = st.opportunities.reduce((a, o) => a + toYi(o.estRevenue), 0);
    expect(sumYi).toBeCloseTo(3.0, 10); // 0.5 + 1 + 1.5
    const gap = contentOf(deck, '成長差距')[0];
    const kpis = gap.blocks.find((b) => b.type === 'kpis').items;
    expect(kpis.find((k) => k.label === '長清單預估營收合計').value).toBe(`${fmtAmount(sumYi, 2)} 億`);
    expect(kpis.find((k) => k.label === '加速增長目標').value).toBe('10 億');
    expect(kpis.find((k) => k.label === '成長差距').value).toBe('4 億');
    expect(JSON.stringify(gap)).toContain(`${(sumYi / 4).toFixed(2)} 倍`);
    const bars = gap.blocks.find((b) => b.type === 'bars');
    expect(bars.series[0].values[3]).toBeCloseTo(sumYi, 10);
  });

  test('長清單表格的每列營收是 fmtYi、合計列是全部機會 toYi 加總', () => {
    const st = mkState(3);
    const deck = buildOpportunityDeck(st, { now: NOW });
    const table = contentOf(deck, '機會長清單')[0].blocks[0];
    // 同一欄統一小數位數，數值仍與 fmtYi／toYi 一致
    const rowRevenues = table.rows.slice(0, 3).map((r) => Number(r[3])).sort((a, b) => a - b);
    expect(rowRevenues).toEqual(st.opportunities.map((o) => Number(fmtYi(o.estRevenue))).sort((a, b) => a - b));
    const sumAll = st.opportunities.reduce((a, o) => a + toYi(o.estRevenue), 0);
    expect(contentOf(deck, '機會長清單')[0].note).toContain(`預估營收合計 ${fmtAmount(sumAll, 2)} 億`);
  });

  test('只算長清單：非長清單的機會不計入覆蓋倍數合計', () => {
    const st = mkState(2);
    st.opportunities.push(mkOpp(9, { status: 'draft', estRevenue: 9e9 }));
    const deck = buildOpportunityDeck(st, { now: NOW });
    const k = contentOf(deck, '成長差距')[0].blocks.find((b) => b.type === 'kpis').items;
    expect(k.find((x) => x.label === '長清單預估營收合計').value).toBe(`${fmtAmount(toYi(5e7) + toYi(1e8), 2)} 億`);
  });

  test('沒有第二堂快照：成長差距頁顯示尚未同步，仍列出營收合計', () => {
    const st = mkState(2);
    st.projectMeta.targetSnapshot = null;
    const deck = buildOpportunityDeck(st, { now: NOW });
    const s = contentOf(deck, '成長差距')[0];
    expect(s.blocks.some((b) => b.type === 'empty')).toBe(true);
    expect(s.blocks.find((b) => b.type === 'kpis').items).toHaveLength(1);
  });

  test('成長差距為 0：覆蓋倍數顯示 —，不出現 Infinity／NaN', () => {
    const st = mkState(2);
    st.projectMeta.targetSnapshot = { aspiration: 5, momentum: 5, growthGap: 0, currency: 'TWD' };
    const deck = buildOpportunityDeck(st, { now: NOW });
    expect(allStrings(deck)).not.toMatch(/Infinity|NaN/);
    expect(JSON.stringify(contentOf(deck, '成長差距')[0])).toContain('成長差距為 0');
  });
});

describe('AI 欄位型別防護', () => {
  test('洞察與機會文字是物件／陣列／null 時，投影片文字都是字串、沒有 [object Object]', () => {
    const st = mkState(2, {
      toolAnalyses: {
        17: { insights: [{ text: '物件洞察' }, { insight: '另一個', extra: 1 }, null, ['巢狀陣列'], 42] },
        18: { insights: { a: '物件式洞察 A', b: { content: '深一層' } } },
        19: { insights: null },
        20: { insights: undefined },
        21: { insights: '單一字串洞察' },
      },
    });
    st.opportunities[0].opportunityName = { title: '物件名稱' };
    st.opportunities[0].template2.concept = { content: '物件概念' };
    st.opportunities[0].template2.usp = ['陣列', { text: '混合' }];
    st.opportunities[0].template3.potentialHurdles = null;
    st.opportunities[0].template3.successFactors = { weird: { deeper: 1 } };
    const deck = buildOpportunityDeck(st, { now: NOW });
    expect(validateDeck(deck)).toEqual([]);
    const json = allStrings(deck);
    expect(json).not.toContain('[object Object]');
    expect(json).toContain('物件洞察');
    expect(json).toContain('單一字串洞察');
    expect(json).toContain('物件概念');
    // 工具 19、20 沒有洞察 → 不列
    expect(json).not.toContain('#19 ');
    expect(json).not.toContain('#20 ');
  });
});

describe('分頁與上限', () => {
  test('長清單表格：列數多時張數增加，每頁資料列不超過上限', () => {
    const small = buildOpportunityDeck(mkState(5), { now: NOW });
    const big = buildOpportunityDeck(mkState(25), { now: NOW });
    const tableSlides = (d) => contentOf(d, '機會長清單');
    expect(tableSlides(small)).toHaveLength(1);
    expect(tableSlides(buildOpportunityDeck(mkState(TABLE_ROWS_PER_PAGE), { now: NOW }))).toHaveLength(1);
    expect(TABLE_ROWS_PER_PAGE).toBeGreaterThanOrEqual(9);
    expect(tableSlides(big)).toHaveLength(Math.ceil(25 / TABLE_ROWS_PER_PAGE));
    tableSlides(big).forEach((s, i, arr) => {
      const t = s.blocks[0];
      const dataRows = t.rows.length;
      expect(dataRows).toBeLessThanOrEqual(TABLE_ROWS_PER_PAGE);
      expect(s.title).toContain(`（${i + 1}/${arr.length}）`);
    });
  });

  test('表格頁數有上限，超過的機會有交代', () => {
    const n = TABLE_ROWS_PER_PAGE * MAX_TABLE_PAGES + 7;
    const deck = buildOpportunityDeck(mkState(n), { now: NOW });
    const slides = contentOf(deck, '機會長清單');
    expect(slides).toHaveLength(MAX_TABLE_PAGES);
    expect(slides[slides.length - 1].note).toContain('另 7 項未列入');
    expect(slides[slides.length - 1].note).toContain(`全部 ${n} 項預估營收合計`);
  });

  test('重點機會超過 12 個：只有 12 張個別頁＋一張其餘清單（含「詳見報告 PDF」）', () => {
    const deck = buildOpportunityDeck(mkState(20), { now: NOW });
    const focus = contentOf(deck, '重點機會');
    expect(focus).toHaveLength(MAX_OPPORTUNITY_SLIDES + 1);
    expect(focus.slice(0, 12).every((s) => s.side)).toBe(true);
    const last = focus[12];
    expect(last.title).toBe('其餘機會（8 項）');
    expect(JSON.stringify(last)).toContain('詳見報告 PDF');
    // 剛好 12 個：不產生清單頁
    expect(contentOf(buildOpportunityDeck(mkState(12), { now: NOW }), '重點機會')).toHaveLength(12);
  });

  test('其餘機會很多時清單頁以「…另 n 項」交代', () => {
    const deck = buildOpportunityDeck(mkState(12 + 30), { now: NOW });
    const last = contentOf(deck, '重點機會').pop();
    expect(JSON.stringify(last)).toContain('…另 14 項');
    expect(validateDeck(deck)).toEqual([]);
  });

  test('工具洞察：一張 2 個工具；洞察多時分段並標頁碼；沒有洞察的工具不列', () => {
    const ins = (n) => Array.from({ length: n }, (_, i) => `洞察 ${i + 1}`);
    const st = mkState(1, { toolAnalyses: { 17: { insights: ins(9) }, 18: { insights: ins(2) }, 19: { insights: [] } } });
    const deck = buildOpportunityDeck(st, { now: NOW });
    const slides = contentOf(deck, '工具洞察');
    // 17 → 3 段（4+4+1）、18 → 1 段，共 4 段 / 每張 2 段 → 2 張
    expect(slides).toHaveLength(2);
    expect(JSON.stringify(deck)).toContain('#17 ');
    expect(JSON.stringify(deck)).toContain('（1/3）');
    expect(JSON.stringify(deck)).not.toContain('#19 ');
  });

  test('被截斷的長文字有「…」並於投影片註記詳見報告 PDF', () => {
    const st = mkState(1);
    st.opportunities[0].template2.concept = '很長的概念說明'.repeat(30);
    const deck = buildOpportunityDeck(st, { now: NOW });
    const slide = contentOf(deck, '重點機會')[0];
    const facts = slide.blocks.find((b) => b.type === 'facts');
    expect(facts.items[0].value).toMatch(/…$/);
    expect(slide.note).toContain('詳見報告 PDF');
  });
});

describe('綜合檢查與交付', () => {
  test('有 lastCheckRun：表格列＝檢查引擎的結果（代碼、狀態、說明原樣）', () => {
    const st = mkState(8);
    st.lastCheckRun = computeChecks(st);
    const deck = buildOpportunityDeck(st, { now: NOW });
    const slide = contentOf(deck, '綜合檢查')[0];
    const table = slide.blocks.find((b) => b.type === 'table');
    expect(table.rows).toHaveLength(5);
    const labels = { pass: '通過', warn: '警告', fail: '未通過' };
    st.lastCheckRun.results.forEach((r, i) => {
      expect(table.rows[i][0].text).toContain(r.code);
      expect(table.rows[i][1].text).toBe(labels[r.status]);
      const msg = r.detail.message;
      expect(table.rows[i][2].replace(/…$/, '')).toBe(msg.length > 0 ? table.rows[i][2].replace(/…$/, '') : '—');
      expect(msg.startsWith(table.rows[i][2].replace(/…$/, ''))).toBe(true);
    });
  });

  test('交付狀態：有快照顯示版本與張數', () => {
    const st = mkState(2);
    st.longlistSnapshots = [{ version: 1, frozenAt: new Date(2026, 10, 1).getTime() }, { version: 2, frozenAt: new Date(2026, 10, 20).getTime() }];
    st.lastCheckRun = computeChecks(st);
    const deck = buildOpportunityDeck(st, { now: NOW });
    const k = contentOf(deck, '綜合檢查')[0].blocks.find((b) => b.type === 'kpis').items;
    expect(k[0].value).toBe('2 版');
    expect(k[0].note).toBe('最新為 v2');
    expect(k[1].value).toBe('2026.11.20');
  });
});

describe('簡報修正（驗證員回饋）', () => {
  const T = 'AVeryLongEnglishIdentifierWithoutSpaces';
  const tableOf = (deck) => contentOf(deck, '機會長清單').flatMap((s) => s.blocks[0].rows);

  test('長名稱保留頭尾：12 筆同前綴的名稱截短後仍可區分，且有說明', () => {
    const st = mkState(12);
    st.opportunities = st.opportunities.map((o, i) => ({ ...o, opportunityName: `${T}${i + 1}` }));
    const deck = buildOpportunityDeck(st, { now: NOW });
    const names = tableOf(deck).map((r) => r[1].text);
    expect(new Set(names).size).toBe(12);
    names.forEach((n) => expect(n).toContain('…'));
    expect(contentOf(deck, '機會長清單')[0].note).toContain('已縮短');
  });

  test('成長槓桿／面向欄截成一行放得下的長度', () => {
    const st = mkState(3);
    st.opportunities[0].template1.growthLever = 'ExtremelyLongGrowthLeverName_ABCDEFGHIJ';
    const deck = buildOpportunityDeck(st, { now: NOW });
    const cells = tableOf(deck).map((r) => r[2]);
    const long = cells.find((c) => c.includes('…'));
    expect(long).toBeTruthy();
    expect(long.length).toBeLessThanOrEqual(18);
  });

  test('預估營收欄同一張表用同一個小數位數', () => {
    const st = mkState(4);
    [250000000, 180000000, 95000000, 42000000].forEach((v, i) => { st.opportunities[i].estRevenue = v; });
    const deck = buildOpportunityDeck(st, { now: NOW });
    const vals = tableOf(deck).map((r) => r[3]);
    const decimals = new Set(vals.map((v) => (v.split('.')[1] || '').length));
    expect(decimals.size).toBe(1);
    expect(vals).toContain('0.95');
    expect(vals).toContain('2.50');
  });

  test('KPI 大數字改寫成「兆」，不用長數字', () => {
    const st = mkState(2);
    st.projectMeta.targetSnapshot = { aspiration: 98765, momentum: 55555, growthGap: 43210, currency: 'TWD' };
    const kpis = buildOpportunityDeck(st, { now: NOW }).slides.find((x) => x.title === '成長差距與機會營收').blocks[0].items;
    expect(kpis[0].value).toBe('9.88 兆');
    expect(kpis[2].value).toBe('4.32 兆');
    kpis.forEach((k) => expect(k.value.length).toBeLessThanOrEqual(8));
  });

  test('長條圖座標軸：單位是億，不縮寫成萬', () => {
    const bars = buildOpportunityDeck(mkState(2), { now: NOW }).slides
      .find((x) => x.title === '成長差距與機會營收').blocks.find((b) => b.type === 'bars');
    expect(bars.compactAxis).toBe(false);
    expect(bars.axisUnit).toBe('億');
  });

  test('一個工具的洞察不拆頁（4 則仍同一塊），裝得下就併在同一張', () => {
    const st = mkState(2);
    st.toolAnalyses = {
      17: { insights: ['a1', 'a2', 'a3', 'a4'], status: 'completed' },
      19: { insights: ['b1'], status: 'completed' },
      24: { insights: ['c1', 'c2'], status: 'completed' },
    };
    const slides = contentOf(buildOpportunityDeck(st, { now: NOW }), '工具洞察');
    expect(slides).toHaveLength(1);
    expect(slides[0].blocks).toHaveLength(3);
    expect(slides[0].blocks[0].lines).toHaveLength(4);
    expect(slides[0].blocks[0].title).not.toContain('（1/');
  });

  test('洞察超過上限才拆頁，拆時平均分配（9 則 → 3＋3＋3），被截斷的頁都有說明', () => {
    const st = mkState(2);
    st.toolAnalyses = { 17: { insights: Array.from({ length: 9 }, (_, i) => `洞察${i} ${'很長的內容'.repeat(30)}`), status: 'completed' } };
    const slides = contentOf(buildOpportunityDeck(st, { now: NOW }), '工具洞察');
    const lens = slides.flatMap((s) => s.blocks.map((b) => b.lines.length));
    expect(lens).toEqual([3, 3, 3]);
    slides.forEach((s) => expect(s.note).toContain('已摘要'));
  });

  test('截斷後的文字不會只剩單獨的「…」', () => {
    const st = mkState(1);
    st.opportunities[0].template2.targetCustomer = 'AVeryLongEnglishIdentifier'.repeat(6);
    const deck = buildOpportunityDeck(st, { now: NOW });
    const slide = contentOf(deck, '重點機會')[0];
    const v = slide.blocks[0].items.find((i) => i.label === '目標客群').value;
    expect(v.length).toBeGreaterThan(5);
    expect(v.endsWith('…')).toBe(true);
    expect(v.replace(/…$/, '').length).toBeLessThan(90);
  });

  const FW = '\u3000';
  function collisionState(namer) {
    const st = mkState(15);
    st.opportunities = st.opportunities.map((o, i) => ({ ...o, opportunityName: namer(i + 1) }));
    return st;
  }
  const positions = (deck) => {
    const table = tableOf(deck).map((r) => r[1].text);
    const titles = contentOf(deck, '重點機會').filter((s) => !s.title.startsWith('其餘')).map((s) => s.title);
    const rest = contentOf(deck, '重點機會').filter((s) => s.title.startsWith('其餘'))
      .flatMap((s) => s.blocks.filter((b) => b.type === 'text').flatMap((b) => b.lines))
      .filter((l) => !l.startsWith('…'))
      .map((l) => l.split(FW).slice(1).join(FW));
    return { table, titles, rest };
  };

  test.each([
    ['只差中間數字', (n) => `Mixed 中英文 Name ${n} 跨境電商 Cross-border`],
    ['中英文夾雜', (n) => `跨境電商與直播帶貨整合平台${n} Cross-border Commerce`],
    ['差異在前面', (n) => `${n} 這是一個名稱非常非常長的成長機會方向用來測試中文長名稱的截斷`],
    ['超長英文只差結尾', (n) => `AVeryLongEnglishIdentifierWithoutSpacesToCheckOverflow_ABCDEFGHIJ${n}`],
  ])('長名稱截短後兩兩不同（表格、詳情頁標題、其餘清單）：%s', (_label, namer) => {
    const deck = buildOpportunityDeck(collisionState(namer), { now: NOW });
    const { table, titles, rest } = positions(deck);
    expect(table).toHaveLength(15);
    expect(titles).toHaveLength(12);
    expect(rest).toHaveLength(3);
    [table, titles, rest].forEach((arr) => expect(new Set(arr).size).toBe(arr.length));
  });

  test('加序號時，序號就是長清單表格「序」欄的名次，各處一致', () => {
    const deck = buildOpportunityDeck(collisionState((n) => `StartStartStartStart-${Array.from({ length: 20 }, (_, k) => String.fromCharCode(97 + ((k * n + n) % 26))).join('')}-EndEndEndEnd`), { now: NOW });
    const { table, titles } = positions(deck);
    const rows = tableOf(deck);
    rows.forEach((r) => {
      const m = r[1].text.match(/ #(\d+)$/);
      if (m) expect(m[1]).toBe(r[0]);
    });
    titles.forEach((t, i) => {
      const m = t.match(/ #(\d+)$/);
      if (m) expect(m[1]).toBe(String(i + 1));
    });
    expect(table.some((t) => / #\d+$/.test(t))).toBe(true);
  });

  test('沒被截短或截短後沒撞名的名稱維持原樣', () => {
    const deck = buildOpportunityDeck(mkState(3), { now: NOW });
    expect(tableOf(deck).map((r) => r[1].text)).toEqual(['機會 0', '機會 1', '機會 2']);
    const st = mkState(2);
    st.opportunities[0].opportunityName = '這是一個名稱非常非常長的成長機會方向用來測試';
    const names = tableOf(buildOpportunityDeck(st, { now: NOW })).map((r) => r[1].text);
    expect(names.some((n) => / #\d+$/.test(n))).toBe(false);
  });

  test('第 4 頁：圖上標籤不自己傳格式（交給套件）、KPI 與圖用同一個 formatter', () => {
    const slide = buildOpportunityDeck(mkState(3), { now: NOW }).slides.find((x) => x.title === '成長差距與機會營收');
    const bars = slide.blocks.find((b) => b.type === 'bars');
    expect(bars.valueLabels).toBeUndefined();
    const k = slide.blocks[0].items.map((i) => i.value);
    const decs = new Set(k.slice(0, 4).map((v) => (v.replace(' 億', '').split('.')[1] || '').length));
    expect(decs.size).toBe(1);
  });

  test('綜合檢查頁：結果與目前資料不一致時，明說是上次檢查結果', () => {
    const st = mkState(3);
    st.lastCheckRun = computeChecks(st);
    const fresh = contentOf(buildOpportunityDeck(st, { now: NOW }), '綜合檢查')[0];
    expect(fresh.note).not.toContain('資料已變動');
    st.opportunities = st.opportunities.map((o) => ({ ...o, estRevenue: 1 }));
    const stale = contentOf(buildOpportunityDeck(st, { now: NOW }), '綜合檢查')[0];
    expect(stale.note).toContain('上次檢查結果');
    expect(stale.note).toContain('重新執行綜合檢查');
  });
});
