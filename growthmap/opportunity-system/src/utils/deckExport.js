// 簡報（PDF／PPTX）組版：把第三堂的 state 整理成 @growthmap/deck 的投影片規格（純函式，不碰 DOM、不讀 store）。
// 這個模組靠 @growthmap/deck 的純函式（clampText／paginate），所以呼叫端一律「按下匯出才動態 import 本模組」，
// 避免套件進首屏 bundle。
//
// 規則：
// - 金額單位契約（utils/amount.js）：成長差距（第二堂）是「億」，estRevenue 是「元」→ 並列／加總前一律 toYi()。
// - AI 回傳值型別不可控：所有自由文字欄位一律先經 aiText／aiLines 轉成字串，再摺成單行。
// - 檢查結果直接用 state.lastCheckRun（綜合檢查頁執行的結果），不在這裡重算規則。
import { clampText, paginate, makeNumberFormatter } from '@growthmap/deck';
import { aiText, aiLines } from '../lib/ai/aiText';
import { fmtAmount, fmtYi, toYi } from './amount';
import { OPPORTUNITY_STATUS, OPPORTUNITY_STATUS_LABELS, RATING_MAX } from './constants';
import { BCG_TOOL_LIBRARY } from './toolLibrary';
import { effectiveStatus, isShortlisted } from './opportunityStatus';
import { computeScore, resolveArchetype, recommendedModesOf, canHandoff, computeChecks } from './checkEngine';

export const DECK_FILE_BASE = '識別機會_簡報';
const UNIT_LABEL = '成長藍圖｜第三堂　識別機會 Identify Opportunities';
const BLANK = '尚未填寫';
const FW = '\u3000'; // 全形空白（template literal 內直接寫會被 no-irregular-whitespace 擋）

// 容量常數（單一來源，測試也引用）
export const MAX_OPPORTUNITY_SLIDES = 12; // 「重點機會」每個機會一張的上限
export const TABLE_ROWS_PER_PAGE = 9;
export const MAX_TABLE_PAGES = 8;
const LEVER_UNITS = 10; // 長清單「成長槓桿／面向」欄的字數上限（單行放得下）
export const INSIGHTS_PER_TOOL_CHUNK = 4; // 一個工具的洞察超過這個數才拆頁（拆時平均分配）
export const TOOLS_PER_SLIDE = 3;
export const INSIGHT_SLIDE_BUDGET = 10; // 一張洞察頁可容納的「標題＋洞察」行數合計
export const MAX_INSIGHT_SLIDES = 5;
export const OTHER_NAMES_PER_COLUMN = 8;

const CHAPTERS = [
  { no: '01', title: '成長差距', subtitle: 'Aspiration 與 Momentum 之間要由新機會填補的缺口' },
  { no: '02', title: '工具洞察', subtitle: '各 BCG 分析工具產出的主要洞察' },
  { no: '03', title: '機會長清單', subtitle: '所有增長機會的總表與四象限評分' },
  { no: '04', title: '重點機會', subtitle: '依排序逐一檢視概念、評分與風險' },
  { no: '05', title: '綜合檢查與交付', subtitle: 'CHK-1～5 檢查結果與交付第四堂的狀態' },
];

// ── 文字小工具 ────────────────────────────────────────────
// 任何值 → 單行安全字串（物件／陣列／null 都不會出現 [object Object]）
function oneLine(v) {
  const s = Array.isArray(v) ? aiLines(v).join('；') : aiText(v);
  return s.replace(/\s+/g, ' ').trim();
}

// 字寬估算（比套件的 textUnits 保守：大寫字母與數字較寬，估太小會讓「…」被擠到單獨一行）
function cw(ch) {
  const c = ch.codePointAt(0);
  if (c === 0x20 || c === 0xa0) return 0.3;
  if (c < 0x250) return /[A-Z0-9_]/.test(ch) ? 0.72 : 0.56;
  return 1;
}
function wUnits(s) {
  let u = 0;
  for (const ch of s) u += cw(ch);
  return u;
}
function clampSafe(s, maxUnits) {
  if (wUnits(s) <= maxUnits) return s;
  let out = '';
  let u = 0;
  for (const ch of s) {
    const w = cw(ch);
    if (u + w + 1 > maxUnits) break;
    out += ch;
    u += w;
  }
  return `${out.trimEnd()}…`;
}

// 摘要：超過 maxUnits 截成「…」，並回報是否被截（呼叫端據此加「詳見報告 PDF」註記）
function makeClipper() {
  const state = { trimmed: false };
  const clip = (v, maxUnits, blank = BLANK) => {
    const s = oneLine(v);
    if (!s) return blank;
    const out = clampSafe(s, maxUnits);
    if (out !== s) state.trimmed = true;
    return out;
  };
  return { clip, state };
}

// KPI 大數字：萬億以上改寫成「兆」，避免大字被套件縮字（輸入單位：億）
function fmtYiBig(v, digits = 1) {
  const n = Number(v);
  if (!Number.isFinite(n)) return '—';
  if (Math.abs(n) >= 10000) return `${fmtAmount(n / 10000, 2)} 兆`;
  return `${fmtAmount(n, digits)} 億`;
}

// 保留頭尾的截法：「AVeryLongEnglishIdent12」→「AVeryLong…Ident12」，用於名稱（尾端常是區分用的編號）
function clampMiddle(s, maxUnits) {
  if (wUnits(s) <= maxUnits) return s;
  const chars = Array.from(s);
  const budget = maxUnits - 1; // 「…」算 1
  const tailBudget = Math.min(budget * 0.4, 6);
  let tail = '';
  let tu = 0;
  for (let i = chars.length - 1; i >= 0; i -= 1) {
    const w = cw(chars[i]);
    if (tu + w > tailBudget) break;
    tail = chars[i] + tail;
    tu += w;
  }
  let head = '';
  let hu = 0;
  for (const ch of chars) {
    const w = cw(ch);
    if (hu + w + tu > budget) break;
    head += ch;
    hu += w;
  }
  return `${head.trimEnd()}…${tail.trimStart()}`;
}

// ── 名稱縮短（同一份簡報內不可有兩個不同機會顯示成相同的名稱）─────────────
const sliceUnits = (arr) => arr.reduce((a, ch) => a + cw(ch), 0);

// 保留差異處：group 內名稱第一個不同的位置與最後一個不同的位置之間（前後各留 2 字脈絡）必須完整出現
function clampKeepDiff(full, group, maxUnits) {
  const chars = Array.from(full);
  const others = group.map((g) => Array.from(g));
  let p = Infinity;
  let q = Infinity;
  others.forEach((o) => {
    let i = 0;
    while (i < chars.length && i < o.length && chars[i] === o[i]) i += 1;
    p = Math.min(p, i);
    let j = 0;
    while (j < chars.length - i && j < o.length - i && chars[chars.length - 1 - j] === o[o.length - 1 - j]) j += 1;
    q = Math.min(q, j);
  });
  if (!Number.isFinite(p)) return null;
  const ctx = 2;
  const ds = Math.max(0, p - ctx);
  const de = Math.min(chars.length, chars.length - q + ctx);
  const mid = chars.slice(ds, de);
  const midU = sliceUnits(mid);
  const needLeft = ds > 0;
  const needRight = de < chars.length;
  const free = maxUnits - midU - (needLeft ? 1 : 0) - (needRight ? 1 : 0);
  if (free < 0) return null;
  const leftBudget = needLeft ? (needRight ? free * 0.55 : free) : 0;
  const rightBudget = needRight ? (needLeft ? free - leftBudget : free) : 0;
  let head = '';
  if (needLeft) {
    let u = 0;
    for (let i = 0; i < ds; i += 1) {
      const w = cw(chars[i]);
      if (u + w > leftBudget) break;
      head += chars[i];
      u += w;
    }
  }
  let tail = '';
  if (needRight) {
    let u = 0;
    for (let i = chars.length - 1; i >= de; i -= 1) {
      const w = cw(chars[i]);
      if (u + w > rightBudget) break;
      tail = chars[i] + tail;
      u += w;
    }
  }
  const headFull = needLeft && Array.from(head).length === ds;
  const tailFull = needRight && Array.from(tail).length === chars.length - de;
  return `${head}${needLeft && !headFull ? '…' : ''}${mid.join('')}${needRight && !tailFull ? '…' : ''}${tail}`;
}

// 對一組機會（同一種寬度位置）算出顯示名稱：
// 1) 先保留頭尾截短；2) 截短後撞名者改成「保留差異處」；3) 仍撞名者加上序號「 #n」（n＝長清單表格的「序」欄＝排序名次）
// items：[{ opp, no }]，no＝該機會在排序後的名次（1 起）。回傳 Map(opp → 顯示名稱)
function buildNameLabels(items, maxUnits, blank = '未命名機會') {
  const fullOf = (o) => oneLine(o.opportunityName) || blank;
  const labels = new Map();
  items.forEach(({ opp }) => labels.set(opp, clampMiddle(fullOf(opp), maxUnits)));
  const groupsOf = () => {
    const byLabel = new Map();
    items.forEach((it) => {
      const l = labels.get(it.opp);
      if (!byLabel.has(l)) byLabel.set(l, []);
      byLabel.get(l).push(it);
    });
    return [...byLabel.values()].filter((g) => new Set(g.map((it) => fullOf(it.opp))).size > 1);
  };
  groupsOf().forEach((g) => {
    const fulls = [...new Set(g.map((it) => fullOf(it.opp)))];
    g.forEach((it) => {
      const full = fullOf(it.opp);
      const others = fulls.filter((f) => f !== full);
      const out = clampKeepDiff(full, others, maxUnits);
      if (out) labels.set(it.opp, out);
    });
  });
  // 仍撞名（或保留差異處放不下）→ 加序號
  const dupLabels = new Map();
  items.forEach((it) => {
    const l = labels.get(it.opp);
    if (!dupLabels.has(l)) dupLabels.set(l, new Set());
    dupLabels.get(l).add(fullOf(it.opp));
  });
  items.forEach((it) => {
    const l = labels.get(it.opp);
    if (dupLabels.get(l).size > 1) {
      const tag = ` #${it.no}`;
      labels.set(it.opp, `${clampMiddle(fullOf(it.opp), maxUnits - wUnits(tag))}${tag}`);
    }
  });
  return labels;
}

function fmtDate(d) {
  const t = d instanceof Date ? d : new Date(d);
  if (Number.isNaN(t.getTime())) return '';
  return `${t.getFullYear()}.${String(t.getMonth() + 1).padStart(2, '0')}.${String(t.getDate()).padStart(2, '0')}`;
}

function fmtTimestamp(ms) {
  const n = Number(ms);
  return Number.isFinite(n) && n > 0 ? fmtDate(new Date(n)) : '';
}

// ── 資料整理 ──────────────────────────────────────────────
// 與長清單畫面（OpportunityTable）相同的排序：長清單優先；長清單內 rank 優先再依分數；其餘依來源工具編號
export function sortOpportunities(state) {
  const modes = recommendedModesOf(resolveArchetype(state));
  const scoreOf = (o) => computeScore(o, modes);
  const sorted = [...state.opportunities].sort((a, b) => {
    const aS = isShortlisted(a) ? 0 : 1;
    const bS = isShortlisted(b) ? 0 : 1;
    if (aS !== bS) return aS - bS;
    if (aS === 0) {
      const ar = typeof a.rank === 'number' ? a.rank : 9999;
      const br = typeof b.rank === 'number' ? b.rank : 9999;
      if (ar !== br) return ar - br;
      return scoreOf(b) - scoreOf(a);
    }
    const aMin = (a.usedTools || []).length ? Math.min(...a.usedTools) : 99;
    const bMin = (b.usedTools || []).length ? Math.min(...b.usedTools) : 99;
    return aMin - bMin;
  });
  return sorted.map((opp) => ({ opp, score: scoreOf(opp) }));
}

function ratingsOf(opp) {
  const r = (opp.template3 && opp.template3.ratings) || {};
  const n = (x) => (Number(x) > 0 ? Math.min(RATING_MAX, Number(x)) : 0);
  return { size: n(r.size), potential: n(r.potential), path: n(r.path), rightToWin: n(r.rightToWin) };
}

function ratingsText(opp) {
  const r = ratingsOf(opp);
  const all = [r.size, r.potential, r.path, r.rightToWin];
  if (all.every((x) => x === 0)) return '尚未評分';
  return all.map((x) => (x > 0 ? String(x) : '—')).join(' / ');
}

function revenueYiText(opp) {
  return Number(opp.estRevenue) > 0 ? fmtYi(opp.estRevenue) : '—';
}

function leverDimension(opp) {
  const t1 = opp.template1 || {};
  const a = oneLine(t1.growthLever);
  const b = oneLine(t1.growthDimension);
  if (a && b) return `${a}／${b}`;
  return a || b || '—';
}

function statusLabel(opp) {
  const s = effectiveStatus(opp);
  return OPPORTUNITY_STATUS_LABELS[s] || OPPORTUNITY_STATUS_LABELS[OPPORTUNITY_STATUS.DRAFT];
}

function contentSlide(chapter, title, blocks, extra = {}) {
  return { kind: 'content', title, tag: `${chapter.no}${FW}${chapter.title}`, blocks, ...extra };
}

function sectionSlide(chapter) {
  return { kind: 'section', no: chapter.no, title: chapter.title, subtitle: chapter.subtitle };
}

function pagedTitle(base, i, total) {
  return total > 1 ? `${base}（${i + 1}/${total}）` : base;
}

// ── 各章節 ────────────────────────────────────────────────
function buildGapSlides(state, chapter) {
  const { opportunities, projectMeta } = state;
  const snap = projectMeta && projectMeta.targetSnapshot;
  const shortlisted = opportunities.filter(isShortlisted);
  const sumYi = toYi(shortlisted.reduce((a, o) => a + (Number(o.estRevenue) || 0), 0));
  const allYi = toYi(opportunities.reduce((a, o) => a + (Number(o.estRevenue) || 0), 0));
  const buffer = (projectMeta && projectMeta.bufferRatio) ?? 1.2;

  const revenueKpi = {
    value: shortlisted.length > 0 ? fmtYiBig(sumYi, 2) : '尚未填寫',
    label: '長清單預估營收合計',
    note: shortlisted.length > 0
      ? `長清單 ${shortlisted.length} 個；全部 ${opportunities.length} 個合計 ${fmtYiBig(allYi, 2)}`
      : `尚無納入長清單的機會（全部 ${opportunities.length} 個機會）`,
    tone: 'primary',
  };

  if (!snap || !(Number.isFinite(Number(snap.growthGap)))) {
    return [contentSlide(chapter, '成長差距與機會營收', [
      { type: 'kpis', col: 1, row: 1, items: [revenueKpi] },
      {
        type: 'empty', col: 1, row: 2,
        title: '尚未同步第二堂成長差距',
        hint: '請至首頁成長差距卡按「從第二堂同步」帶入目標',
      },
    ], { rows: [1, 1.4] })];
  }

  const gap = Number(snap.growthGap);
  const aspiration = Number(snap.aspiration) || 0;
  const momentum = Number(snap.momentum) || 0;
  const currency = snap.currency || 'TWD';
  const gapPct = momentum > 0 ? (gap / momentum) * 100 : 0;
  const ratio = gap > 0 ? sumYi / gap : null;

  const cats = ['自然增長', '加速增長目標', '成長差距', '長清單營收'];
  const vals = [momentum, aspiration, gap, sumYi];
  // 圖上的標籤與 KPI 卡引用同一組數字：用同一個 formatter（同單位、同小數位數）；萬億以上卡片改寫成「兆」
  const fmtVal = makeNumberFormatter(vals.map((v) => Math.max(0, v)), { compact: false });
  const yiText = (v) => (Math.abs(v) >= 10000 ? fmtYiBig(v) : `${fmtVal(v)} 億`);
  const kpis = [
    { value: yiText(aspiration), label: '加速增長目標', note: `Aspiration（${currency}）`, tone: 'primary' },
    { value: yiText(momentum), label: '自然增長推估', note: 'Momentum', tone: 'muted' },
    { value: yiText(gap), label: '成長差距', note: `${gapPct.toFixed(0)}% vs 自然增長`, tone: 'warn' },
    shortlisted.length > 0 ? { ...revenueKpi, value: yiText(sumYi) } : revenueKpi,
  ];
  const coverLines = ratio == null
    ? ['成長差距為 0，無法計算']
    : [`${ratio.toFixed(2)} 倍`, '長清單營收合計 ÷ 成長差距', `緩衝 ${buffer} 倍：${ratio >= buffer ? '已達標' : '尚未達標'}`];
  return [contentSlide(chapter, '成長差距與機會營收', [
    { type: 'kpis', col: 1, row: 1, colSpan: 2, items: kpis },
    {
      type: 'bars', col: 1, row: 2, orientation: 'horizontal',
      categories: cats,
      compactAxis: false,
      axisUnit: '億',
      series: [{ name: '億', values: vals.map((v) => Math.max(0, v)), tone: 'primary' }],
    },
    { type: 'panel', col: 2, row: 2, title: '覆蓋倍數', lines: coverLines, tone: ratio != null && ratio < buffer ? 'navy' : 'blue' },
  ], {
    cols: [2, 1],
    rows: [1, 2],
    note: `數字單位：億 ${currency}；機會的預估年營收以「元」填寫，已換算成億後與成長差距並列。`,
  })];
}

function buildInsightSlides(state, chapter) {
  const analyses = state.toolAnalyses || {};
  const chunks = []; // { name, lines, trimmed, toolId }
  BCG_TOOL_LIBRARY.forEach((tool) => {
    const a = analyses[tool.id];
    const insights = a ? aiLines(a.insights).map((s) => s.replace(/\s+/g, ' ').trim()).filter(Boolean) : [];
    if (insights.length === 0) return;
    // 一個工具盡量不拆頁：超過上限才拆，拆時平均分配（9 則 → 3＋3＋3，不會留下只有 1 則的碎頁）
    const parts = Math.ceil(insights.length / INSIGHTS_PER_TOOL_CHUNK);
    const per = Math.ceil(insights.length / parts);
    paginate(insights, per).forEach((p, i, arr) => {
      const { clip, state: cs } = makeClipper();
      chunks.push({
        name: `#${tool.id} ${tool.name}${arr.length > 1 ? `（${i + 1}/${arr.length}）` : ''}`,
        lines: p.map((x) => clip(x, 58)),
        trimmed: cs.trimmed,
        toolId: tool.id,
      });
    });
  });

  if (chunks.length === 0) {
    return [contentSlide(chapter, '工具洞察', [
      { type: 'empty', title: '尚未產出任何工具洞察', hint: '請於「BCG 工具庫」選擇工具並填寫分析，洞察會出現在這裡' },
    ])];
  }

  // 依「標題＋洞察行數」的合計裝箱：裝得下就併在同一張，不留近空頁
  const weightOf = (c) => 1 + c.lines.length;
  const pages = [];
  let hidden = [];
  chunks.forEach((c) => {
    if (hidden.length) { hidden.push(c); return; }
    const cur = pages[pages.length - 1];
    if (cur && cur.items.length < TOOLS_PER_SLIDE && cur.weight + weightOf(c) <= INSIGHT_SLIDE_BUDGET) {
      cur.items.push(c);
      cur.weight += weightOf(c);
    } else if (pages.length < MAX_INSIGHT_SLIDES) {
      pages.push({ items: [c], weight: weightOf(c) });
    } else {
      hidden.push(c);
    }
  });
  const hiddenTools = new Set(hidden.map((c) => c.toolId)).size;
  const hiddenInsights = hidden.reduce((a, c) => a + c.lines.length, 0);
  return pages.map((pg, i) => {
    const isLast = i === pages.length - 1;
    const notes = [];
    if (pg.items.some((c) => c.trimmed)) notes.push('部分洞察已摘要，完整內容詳見報告 PDF');
    if (isLast && hidden.length) notes.push(`另有 ${hiddenTools} 個工具、${hiddenInsights} 則洞察未列入，詳見報告 PDF`);
    return contentSlide(
      chapter,
      pagedTitle('各工具的主要洞察', i, pages.length),
      pg.items.map((c, k) => ({ type: 'text', col: 1, row: k + 1, title: c.name, lines: c.lines, bullets: true })),
      {
        rows: pg.items.map(weightOf),
        ...(notes.length ? { note: `${notes.join('；')}。` } : {}),
      },
    );
  });
}

// 取顯示名稱；與完整名稱不同就標記「已縮短」（呼叫端據此加註記）
function nameLabel(labels, opp, clipState) {
  const text = labels.get(opp);
  if (text !== (oneLine(opp.opportunityName) || '未命名機會')) clipState.trimmed = true;
  return text;
}

function buildTableSlides(state, chapter, sorted) {
  if (sorted.length === 0) {
    return [contentSlide(chapter, '增長機會長清單', [
      { type: 'empty', title: '尚未建立任何增長機會', hint: '回到長清單首頁按「新增增長機會」開始探索' },
    ])];
  }
  const maxRows = TABLE_ROWS_PER_PAGE * MAX_TABLE_PAGES;
  const shown = sorted.slice(0, maxRows);
  const hiddenCount = sorted.length - shown.length;
  // 平均分頁：10 列 → 5＋5，避免最後一頁只剩一列
  const perPage = Math.ceil(shown.length / Math.ceil(shown.length / TABLE_ROWS_PER_PAGE));
  const pages = paginate(shown, perPage);
  const nameLabels = buildNameLabels(shown.map(({ opp }, idx) => ({ opp, no: idx + 1 })), 13);
  const totalYi = toYi(state.opportunities.reduce((a, o) => a + (Number(o.estRevenue) || 0), 0));
  // 預估營收欄：同一欄用同一個小數位數（取整張表需要的最大位數，上限兩位）
  const yiDigits = Math.max(0, ...shown.map(({ opp }) => {
    if (!(Number(opp.estRevenue) > 0)) return 0;
    const t = toYi(opp.estRevenue).toFixed(2);
    return t.endsWith('00') ? 0 : (t.endsWith('0') ? 1 : 2);
  }));
  const revenueCell = (opp) => (Number(opp.estRevenue) > 0
    ? new Intl.NumberFormat('zh-TW', { minimumFractionDigits: yiDigits, maximumFractionDigits: yiDigits }).format(toYi(opp.estRevenue))
    : '—');
  const columns = [
    { label: '序', width: 0.9, align: 'right' },
    { label: '機會名稱', width: 4 },
    { label: '成長槓桿／面向', width: 3 },
    { label: '預估營收（億）', width: 2.1, align: 'right' },
    { label: '四象限評分', width: 1.6, align: 'center' },
    { label: '分數', width: 1.1, align: 'right' },
    { label: '狀態', width: 1.5 },
  ];
  return pages.map((page, i) => {
    const isLast = i === pages.length - 1;
    const { clip, state: clipState } = makeClipper();
    const rows = page.map(({ opp, score }, k) => [
      String(i * perPage + k + 1),
      { text: nameLabel(nameLabels, opp, clipState), bold: true },
      clip(leverDimension(opp), LEVER_UNITS, '—'),
      revenueCell(opp),
      ratingsText(opp),
      String(score),
      statusLabel(opp),
    ]);
    const totalText = `${hiddenCount > 0 ? `全部 ${state.opportunities.length} 項` : `共 ${state.opportunities.length} 項`}預估營收合計 ${fmtAmount(totalYi, 2)} 億`;
    const baseNote = `四象限評分依序為規模／潛力／路徑／勝算（1–5）；營收單位：億${clipState.trimmed ? '；過長的名稱與欄位已縮短（以「…」表示），完整內容詳見報告 PDF' : ''}。`;
    return contentSlide(chapter, pagedTitle('增長機會長清單', i, pages.length), [
      { type: 'table', col: 1, row: 1, columns, rows },
    ], {
      note: isLast
        ? `${totalText}${hiddenCount > 0 ? `；另 ${hiddenCount} 項未列入，詳見報告 PDF` : ''}${clipState.trimmed ? '；過長的名稱與欄位已縮短，詳見報告 PDF' : ''}。`
        : baseNote,
    });
  });
}

function buildFocusSlides(state, chapter, sorted) {
  if (sorted.length === 0) {
    return [contentSlide(chapter, '重點機會', [
      { type: 'empty', title: '尚未有可檢視的機會', hint: '建立並評分機會後，這裡會依排序逐一列出' },
    ])];
  }
  const shown = sorted.slice(0, MAX_OPPORTUNITY_SLIDES);
  const rest = sorted.slice(MAX_OPPORTUNITY_SLIDES);
  const titleLabels = buildNameLabels(shown.map(({ opp }, idx) => ({ opp, no: idx + 1 })), 14);
  const slides = shown.map(({ opp, score }, idx) => {
    const { clip, state: clipState } = makeClipper();
    const t2 = opp.template2 || {};
    const t3 = opp.template3 || {};
    const r = ratingsOf(opp);
    const rated = (x) => (x > 0 ? `${x} / ${RATING_MAX}` : '尚未評分');
    const tools = (opp.usedTools || []).length
      ? opp.usedTools.map((c) => `#${c}`).join(' ')
      : '—';
    const sideLines = [
      `預估營收${FW}${revenueYiText(opp) === '—' ? '尚未填寫' : `${revenueYiText(opp)} 億`}`,
      `EBIT 分級${FW}${clip(t3.ebitBand, 8, '—')}`,
      `CAGR 分級${FW}${clip(t3.cagrBand, 8, '—')}`,
      `排序分數${FW}${score}`,
      `狀態${FW}${statusLabel(opp)}`,
      `成長槓桿${FW}${clip(opp.template1 && opp.template1.growthLever, 10, '—')}`,
      `來源工具${FW}${clip(tools, 14, '—')}`,
    ];
    const blocks = [
      {
        type: 'facts', col: 1, row: 1, rowSpan: 2, columns: 1,
        items: [
          { label: '概念', value: clip(t2.concept, 60) },
          { label: '目標客群', value: clip(t2.targetCustomer, 50) },
          { label: 'USP', value: clip(t2.usp, 60) },
          { label: '做法', value: clip(t2.method || t2.steps || t2.implementationSteps, 60) },
        ],
      },
      {
        type: 'progress', col: 2, row: 1, title: '四象限評分',
        items: [
          { label: '市場規模', value: r.size, max: RATING_MAX, valueLabel: rated(r.size) },
          { label: '操作潛力', value: r.potential, max: RATING_MAX, valueLabel: rated(r.potential) },
          { label: '達成路徑', value: r.path, max: RATING_MAX, valueLabel: rated(r.path) },
          { label: '取勝之道', value: r.rightToWin, max: RATING_MAX, valueLabel: rated(r.rightToWin) },
        ],
      },
      {
        type: 'facts', col: 2, row: 2, columns: 1,
        items: [
          { label: '潛在障礙', value: clip(t3.potentialHurdles, 54) },
          { label: '成功因素', value: clip(t3.successFactors, 54) },
        ],
      },
    ];
    return contentSlide(chapter, nameLabel(titleLabels, opp, clipState), blocks, {
      cols: [1, 1],
      rows: [1.15, 1],
      side: { kicker: `第 ${idx + 1} 名${FW}重點機會`, title: '營收與分級', lines: sideLines },
      ...(clipState.trimmed ? { note: '部分欄位已摘要，完整內容詳見報告 PDF。' } : {}),
    });
  });

  if (rest.length > 0) {
    const restLabels = buildNameLabels(rest.map(({ opp }, i) => ({ opp, no: MAX_OPPORTUNITY_SLIDES + i + 1 })), 16);
    const names = rest.map(({ opp }) => restLabels.get(opp));
    const perCol = OTHER_NAMES_PER_COLUMN;
    const colA = names.slice(0, perCol);
    const colB = names.slice(perCol, perCol * 2);
    const overflow = names.length - colA.length - colB.length;
    const numbered = (arr, offset) => arr.map((n, i) => `${MAX_OPPORTUNITY_SLIDES + offset + i + 1}${FW}${n}`);
    const tail = overflow > 0 ? [`…另 ${overflow} 項`] : [];
    const blocks = [
      { type: 'text', col: 1, row: 1, title: '排序之後的機會', lines: [...numbered(colA, 0), ...(colB.length ? [] : tail)] },
    ];
    if (colB.length) blocks.push({ type: 'text', col: 2, row: 1, lines: [...numbered(colB, perCol), ...tail] });
    const nCols = blocks.length;
    blocks.push({
      type: 'callout', col: 1, row: 2, colSpan: nCols,
      text: `以上 ${rest.length} 個機會未逐頁列出（過長的名稱以「…」縮短），完整內容詳見報告 PDF。`,
    });
    slides.push(contentSlide(chapter, `其餘機會（${rest.length} 項）`, blocks, {
      cols: nCols > 1 ? [1, 1] : [1],
      rows: [3, 1],
    }));
  }
  return slides;
}

const CHECK_STATUS = {
  pass: { label: '通過', tone: 'primary', bold: true },
  warn: { label: '警告', tone: 'warn' },
  fail: { label: '未通過', tone: 'warn', bold: true },
};

function buildCheckSlides(state, chapter) {
  const run = state.lastCheckRun;
  const snapshots = Array.isArray(state.longlistSnapshots) ? state.longlistSnapshots : [];
  const lastHandoff = state.projectMeta && state.projectMeta.lastHandoff;

  const latest = snapshots.length ? snapshots[snapshots.length - 1] : null;
  const lastDate = fmtTimestamp((latest && latest.frozenAt) || (lastHandoff && lastHandoff.frozenAt));
  const version = latest ? latest.version : (lastHandoff && lastHandoff.version);
  const ready = run && Array.isArray(run.results) ? canHandoff(run) : null;

  const deliveryKpis = [
    {
      value: snapshots.length ? `${snapshots.length} 版` : '尚未交付',
      label: '已交付快照',
      note: version ? `最新為 v${version}` : '通過 P0 後於「交付輸出」凍結',
      tone: snapshots.length ? 'primary' : 'muted',
    },
    { value: lastDate || '—', label: '最近交付日', note: lastDate ? '快照不可變，續編會產生新版本' : '尚無交付紀錄' },
    {
      value: ready == null ? '尚未檢查' : (ready ? '可交付' : '尚不可交付'),
      label: 'P0（CHK-1～3）',
      note: ready == null ? '請先執行綜合檢查' : (ready ? 'P0 全數通過' : '需先通過 CHK-1～3'),
      tone: ready ? 'primary' : 'warn',
    },
  ];

  if (!run || !Array.isArray(run.results) || run.results.length === 0) {
    return [contentSlide(chapter, '綜合檢查與交付狀態', [
      {
        type: 'empty', col: 1, row: 1,
        title: '尚未執行綜合檢查',
        hint: '資料有變動後需重新執行；請至「綜合檢查」頁按執行',
      },
      { type: 'kpis', col: 1, row: 2, items: deliveryKpis },
    ], { rows: [1.4, 1] })];
  }

  // 畫面（CheckPanel）：資料一變動，上次檢查就被清掉（→「尚未執行」）；有結果時只標「上次檢查：時間」。
  // 簡報同語意：標出檢查時間；若現在重算的結果與這份不同（例如匯入的舊資料），明說「上表為上次檢查結果」。
  const ranAt = fmtTimestamp(run.ranAt);
  let stale = false;
  try {
    const now = computeChecks(state);
    const sig = (x) => JSON.stringify((x.results || []).map((r) => [r.code, r.status, r.detail && r.detail.message]));
    stale = sig(now) !== sig(run);
  } catch {
    stale = false;
  }
  const { clip } = makeClipper();
  const rows = run.results.map((r) => {
    const m = CHECK_STATUS[r.status] || CHECK_STATUS.warn;
    const d = r.detail || {};
    return [
      { text: `${aiText(r.code)}${FW}${clip(r.title, 16, '')}`, bold: true },
      { text: m.label, tone: m.tone, bold: !!m.bold },
      clip(d.message, 80, '—'),
    ];
  });
  return [contentSlide(chapter, '綜合檢查與交付狀態', [
    {
      type: 'table', col: 1, row: 1, dense: true,
      columns: [
        { label: '檢查項目', width: 3.2 },
        { label: '結果', width: 1, align: 'center' },
        { label: '說明', width: 8 },
      ],
      rows,
    },
    { type: 'kpis', col: 1, row: 2, items: deliveryKpis },
  ], {
    rows: [2.2, 1],
    note: `${stale ? '上表為上次檢查結果（資料已變動，請在平台重新執行綜合檢查）' : '上表為最近一次綜合檢查結果'}${ranAt ? `（檢查日 ${ranAt}）` : ''}；P0（CHK-1～3）全數通過方可交付第四堂。`,
  })];
}

// ── 對外入口 ──────────────────────────────────────────────
// state：OpportunityContext 的 state（opportunities／projectMeta／toolAnalyses／lastCheckRun／longlistSnapshots）
// now：Date（封面日期；測試傳固定值）
export function buildOpportunityDeck(state, { now = new Date() } = {}) {
  const safe = {
    opportunities: Array.isArray(state && state.opportunities) ? state.opportunities.filter((o) => o && typeof o === 'object') : [],
    projectMeta: (state && state.projectMeta) || {},
    toolAnalyses: (state && state.toolAnalyses) || {},
    lastCheckRun: (state && state.lastCheckRun) || null,
    longlistSnapshots: (state && state.longlistSnapshots) || [],
  };
  // 防禦：每個機會的子物件都補成物件，避免舊資料缺欄時拋錯
  safe.opportunities = safe.opportunities.map((o) => ({
    ...o,
    template1: o.template1 || {},
    template2: o.template2 || {},
    template3: o.template3 || {},
    usedTools: Array.isArray(o.usedTools) ? o.usedTools : [],
  }));

  const sorted = sortOpportunities(safe);
  const company = oneLine(safe.projectMeta.targetSnapshot && safe.projectMeta.targetSnapshot.companyName);

  const slides = [
    {
      kind: 'cover',
      hero: 'OPPORTUNITY',
      title: '識別成長機會',
      subtitle: '第三堂　Identify Opportunities',
      ...(company ? { kicker: clampText(company, 24) } : {}),
      date: fmtDate(now),
    },
    { kind: 'agenda', title: '本堂內容', items: CHAPTERS.map((c) => c.title) },
  ];

  const builders = [
    () => buildGapSlides(safe, CHAPTERS[0]),
    () => buildInsightSlides(safe, CHAPTERS[1]),
    () => buildTableSlides(safe, CHAPTERS[2], sorted),
    () => buildFocusSlides(safe, CHAPTERS[3], sorted),
    () => buildCheckSlides(safe, CHAPTERS[4]),
  ];
  CHAPTERS.forEach((c, i) => {
    slides.push(sectionSlide(c));
    slides.push(...builders[i]());
  });

  slides.push({ kind: 'closing', title: '謝謝聆聽', subtitle: '下一堂：評估策略' });
  return { meta: { unit: UNIT_LABEL, fileBase: DECK_FILE_BASE }, slides };
}
