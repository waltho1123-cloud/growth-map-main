// 把第一堂（Momentum Case）的資料整理成簡報規格（@growthmap/deck 的 Deck）。
// 純函式：不碰 DOM、不讀 store——資料由呼叫端傳入。
// 本模組有靜態 import '@growthmap/deck'，所以只能由 lib/deck/exportDeck 以動態 import 載入（按下匯出才進來）。
import { clampText, makeNumberFormatter, paginate, textUnits } from '@growthmap/deck';
import type { Block, CellValue, ContentSlide, Deck, Slide, TreeNode } from '@growthmap/deck';
import type { DriverData, TreeNodeData, WickedChallenge } from '@/types';
import { buildNames, driverValue, type WaterfallMode } from '@/lib/waterfall';

export interface MomentumDeckInput {
  tree: TreeNodeData;
  drivers: DriverData[];
  wickedChallenges: WickedChallenge[];
}

export const DECK_FILE_BASE = 'Momentum_Case_簡報';
const UNIT = '成長藍圖｜第一堂　成長動能 Momentum Case';
const UNFILLED = '尚未填寫';

// ── 版面上限（單一投影片放得舒服的量；套件另有縮字／截斷的安全網） ──
/** 一張樹投影片最多幾片葉、幾層；樹很小（≤ KPI_MAX_LEAVES 片葉）時才在上方加數字卡，否則整頁留給樹 */
export const KPI_MAX_LEAVES = 8;
export const TREE_MAX_LEAVES = 20;
export const TREE_MAX_DEPTH = 4;
/** 驅動因子總表每頁列數 */
export const TABLE_ROWS_PER_PAGE = 8;
/** 瀑布圖：因子數 ≤ WATERFALL_SINGLE_MAX 時每個因子一根長條 */
export const WATERFALL_SINGLE_MAX = 10;
/** 瀑布圖：因子超過 WATERFALL_SINGLE_MAX 時，只畫「|貢獻| 最大的 WATERFALL_TOP 個」＋「其他 n 項」＋合計，永遠一張 */
export const WATERFALL_TOP = 9;
/** 歷史 vs 未來對照長條：因子超過 COMPARE_MAX 時只畫「|變化| 最大的 COMPARE_MAX 個」，一張 */
export const COMPARE_MAX = 10;
/** 營收拆解明細頁：最多幾張、每張最多幾片末層葉子／幾列（超過的子樹在最後一張註記） */
export const TREE_DETAIL_MAX_SLIDES = 4;
export const TREE_DETAIL_LEAVES = 16;
export const TREE_DETAIL_ROWS = 6;

// 全形空白（模板字串裡直接寫會被 no-irregular-whitespace 擋下）
const SP = '\u3000';
/** 整份簡報的負號一律用排版負號（U+2212）：避免 ASCII 連字號在不同字重／字型下長短不一；只套在數字格式化，名稱裡的連字號不動 */
const MINUS = '\u2212';
const neg = (t: string) => t.replace('-', MINUS);
/** 千分位＋固定小數位（名稱以外的數字一律用這支，與座標軸的「1,000%」同一種寫法） */
const thousands = (v: number, digits = 1) => v.toLocaleString('en-US', { minimumFractionDigits: digits, maximumFractionDigits: digits });
const pad2 = (n: number) => String(n).padStart(2, '0');
const sectionTag = (no: number, title: string) => `${pad2(no)}${SP}${title}`;
const pageSuffix = (i: number, n: number) => (n > 1 ? `（${i + 1}/${n}）` : '');
const fmtPct = (v: number) => (Math.abs(v) < 0.05 ? '0.0%' : neg(`${thousands(v)}%`));
const blank = (s: string | undefined | null) => !s || !s.trim();
const nameOf = (s: string | undefined | null) => (blank(s) ? '（未命名）' : s!.trim());

/** 簡報日期：2026.12.14 */
export function formatDeckDate(now: Date): string {
  return `${now.getFullYear()}.${pad2(now.getMonth() + 1)}.${pad2(now.getDate())}`;
}

// ───────────────────────── 營收拆解樹 ─────────────────────────

function toDeckTree(node: TreeNodeData, isRoot = false): TreeNode {
  const kids = node.children ?? [];
  const leaf = kids.length === 0;
  return {
    label: clampText(nameOf(node.name), leaf && !isRoot ? 14 : 10),
    badge: leaf ? undefined : node.logic === 'multiply' ? '×' : '＋',
    children: leaf ? undefined : kids.map((c) => toDeckTree(c)),
  };
}

const dataLeaves = (n: TreeNodeData): number => (n.children.length === 0 ? 1 : n.children.reduce((s, c) => s + dataLeaves(c), 0));
const dataDepth = (n: TreeNodeData): number => 1 + (n.children.length ? Math.max(...n.children.map(dataDepth)) : 0);
const dataNodes = (n: TreeNodeData): number => 1 + n.children.reduce((s, c) => s + dataNodes(c), 0);
const fits = (n: TreeNodeData, maxDepth = TREE_MAX_DEPTH) => dataLeaves(n) <= TREE_MAX_LEAVES && dataDepth(n) <= maxDepth;

/** 取出可獨立成一列的子樹（深度與葉數都在上限內）；太大的往下展開 */
function collectUnits(node: TreeNodeData, out: TreeNodeData[]): void {
  for (const child of node.children) {
    if (dataDepth(child) <= TREE_MAX_DEPTH && dataLeaves(child) <= TREE_DETAIL_LEAVES) out.push(child);
    else if (child.children.length) collectUnits(child, out);
    else out.push(child);
  }
}

export interface TreePlan {
  overview: TreeNodeData;
  /** 明細頁：每張是若干個子樹（各占一列，列高依末層葉數比例） */
  detail: TreeNodeData[][];
  /** 放不下而改註記的子樹數 */
  overflowUnits: number;
}

const cutDepth = (n: TreeNodeData, depth: number): TreeNodeData => ({
  ...n,
  children: depth <= 1 ? [] : n.children.map((c) => cutDepth(c, depth - 1)),
});

/** 總覽取到的資料樹（根＋兩～三層），與 overviewTree 同一套判斷 */
function overviewData(node: TreeNodeData): TreeNodeData {
  let t = cutDepth(node, 3);
  if (dataLeaves(t) > TREE_MAX_LEAVES) t = cutDepth(node, 2);
  return t;
}

export function planTree(tree: TreeNodeData): TreePlan {
  const units: TreeNodeData[] = [];
  collectUnits(tree, units);
  const detail: TreeNodeData[][] = [];
  let cur: TreeNodeData[] = [];
  let leaves = 0;
  let used = 0;
  const closeSlide = () => { if (cur.length) { detail.push(cur); cur = []; leaves = 0; } };
  for (const u of units) {
    const lv = dataLeaves(u);
    if (cur.length && (leaves + lv > TREE_DETAIL_LEAVES || cur.length >= TREE_DETAIL_ROWS)) closeSlide();
    if (detail.length >= TREE_DETAIL_MAX_SLIDES) break;
    cur.push(u);
    leaves += lv;
    used += 1;
  }
  closeSlide();
  return { overview: overviewData(tree), detail: detail.slice(0, TREE_DETAIL_MAX_SLIDES), overflowUnits: units.length - used };
}

const idsOf = (n: TreeNodeData, set: Set<string>) => { set.add(n.id); n.children.forEach((c) => idsOf(c, set)); };

/** 覆蓋檢查：每個節點都出現在總覽或某張明細頁，或被明確交代（總覽的「…另 n 個」、明細最後一張的「…另 n 個子樹」） */
export function treeCoverage(tree: TreeNodeData) {
  const all = new Set<string>(); idsOf(tree, all);
  const plan = planTree(tree);
  const shown = new Set<string>(); idsOf(plan.overview, shown);
  plan.detail.forEach((s) => s.forEach((u) => idsOf(u, shown)));
  const missing = [...all].filter((id) => !shown.has(id));
  return { total: all.size, shown: shown.size, missing: missing.length, overflowUnits: plan.overflowUnits, detailSlides: plan.detail.length };
}

/** 總覽：只畫到第二層（根＋兩層）；仍太多就只畫第一層，第一層本身太多就收成「…另 n 個」 */
export function overviewTree(node: TreeNodeData): TreeNode {
  const t = overviewData(node);
  let deck = toDeckTree(t, true);
  if (dataLeaves(t) > TREE_MAX_LEAVES && deck.children) {
    const keep = TREE_MAX_LEAVES - 1;
    const more = deck.children.length - keep;
    deck = { ...deck, children: [...deck.children.slice(0, keep), { label: `…另 ${more} 個` }] };
  }
  return deck;
}

function buildTreeSlides(tree: TreeNodeData, secNo: number): Slide[] {
  const tag = sectionTag(secNo, '營收拆解');
  const hasKids = tree.children.length > 0;
  if (!hasKids) {
    return [{
      kind: 'content', title: '營收拆解樹', tag,
      blocks: [{ type: 'empty', title: '尚未建立營收拆解', hint: '請在 Step 1 為「總營收」加入子節點' }],
    }];
  }
  const nodes = dataNodes(tree);
  const depth = dataDepth(tree);
  const leaves = dataLeaves(tree);
  const stats = `節點 ${nodes} 個（含根節點）${SP}層數 ${depth}${SP}最末層因子 ${leaves} 個`;
  const kpis: Block = {
    type: 'kpis',
    items: [
      { value: String(nodes), label: '節點總數（含根節點）' },
      { value: String(depth), label: '樹的層數', tone: 'dark' },
      { value: String(leaves), label: '最末層驅動因子', tone: 'primary' },
    ],
  };
  const legend = '＋：子節點相加　×：子節點相乘'.replace('　', SP);
  if (fits(tree)) {
    if (leaves <= KPI_MAX_LEAVES) {
      return [{
        kind: 'content', title: '營收拆解樹', tag, rows: [1, 3], blocks: [kpis, { type: 'tree', root: toDeckTree(tree, true) }], note: legend,
      }];
    }
    return [{
      kind: 'content', title: '營收拆解樹', tag, blocks: [{ type: 'tree', root: toDeckTree(tree, true) }], note: `${stats}${SP}${legend}`,
    }];
  }
  const slides: Slide[] = [{
    kind: 'content', title: '營收拆解總覽', tag,
    blocks: [{ type: 'tree', root: overviewTree(tree) }],
    note: `${stats}。總覽只畫到前兩～三層，各分支的完整拆解見後續明細頁。`,
  }];
  const plan = planTree(tree);
  const n = plan.detail.length;
  plan.detail.forEach((units, i) => {
    const slide: ContentSlide = {
      kind: 'content',
      title: `營收拆解明細${pageSuffix(i, n)}`,
      tag,
      rows: units.map((u) => dataLeaves(u)),
      blocks: units.map((u, k) => ({ type: 'tree', root: toDeckTree(u, true), row: k + 1 }) as Block),
      note: `各列為一個分支的完整拆解${SP}${legend}`,
    };
    if (i === n - 1 && plan.overflowUnits > 0) slide.note = `…另 ${plan.overflowUnits} 個子樹詳見報告 PDF${SP}${legend}`;
    slides.push(slide);
  });
  return slides;
}

// ───────────────────────── 驅動因子 ─────────────────────────

/** 太長時保留尾端（離因子最近的幾層才是辨識用的資訊），前面以「…」省略 */
function clampTail(s: string, maxUnits: number): string {
  if (textUnits(s) <= maxUnits) return s;
  const chars = Array.from(s);
  let out = '';
  for (let i = chars.length - 1; i >= 0; i -= 1) {
    if (textUnits(`…${chars[i]}${out}`) > maxUnits) break;
    out = chars[i] + out;
  }
  return `…${out}`;
}

/** 從驅動因子的路徑名稱拆出「因子名」與「所屬節點」（略過最上層的根） */
function splitPath(d: DriverData): { leaf: string; parent: string } {
  const segs = d.name.split(' → ').map((s) => s.trim());
  const leaf = segs[segs.length - 1] || d.name;
  const parentSegs = segs.slice(1, -1);
  return { leaf: nameOf(leaf), parent: parentSegs.length ? parentSegs.join(' › ') : '（直屬總營收）' };
}

const sum = (xs: number[]) => xs.reduce((s, v) => s + v, 0);
const hasValues = (drivers: DriverData[], mode: WaterfallMode) => drivers.some((d) => driverValue(d, mode) !== 0);
const near100 = (v: number) => Math.abs(v - 100) < 0.1;

function deltaText(h: number, f: number): string {
  const d = Math.round((f - h) * 10) / 10;
  if (d === 0) return '0.0';
  return `${d > 0 ? '+' : MINUS}${thousands(Math.abs(d))}`;
}

function buildDriverTableSlides(drivers: DriverData[], secNo: number): Slide[] {
  const tag = sectionTag(secNo, '驅動因子');
  if (!drivers.length) {
    return [{ kind: 'content', title: '驅動因子總表', tag, blocks: [{ type: 'empty', title: '尚無驅動因子', hint: '請先在 Step 1 建立樹狀結構' }] }];
  }
  const histFilled = hasValues(drivers, 'historical');
  const futFilled = hasValues(drivers, 'future');
  let clamped = false;
  const cl = (s: string, n: number, tail = false) => { const r = tail ? clampTail(s, n) : clampText(s, n); if (r !== s) clamped = true; return r; };
  const dash = '—';
  const rows: CellValue[][] = drivers.map((d) => {
    const { leaf, parent } = splitPath(d);
    return [
      cl(leaf, 12), cl(parent, 18, true),
      histFilled ? fmtPct(d.historicalContribution) : dash,
      futFilled ? fmtPct(d.futureAssumption) : dash,
      histFilled && futFilled ? deltaText(d.historicalContribution, d.futureAssumption) : dash,
    ];
  });
  const hSum = sum(drivers.map((d) => d.historicalContribution));
  const fSum = sum(drivers.map((d) => d.futureAssumption));
  const pages = paginate(rows, TABLE_ROWS_PER_PAGE);
  const notes: string[] = ['「變化」＝未來假設 − 歷史貢獻（百分點）。'];
  if (histFilled && !near100(hSum)) notes.push(`歷史貢獻度合計 ${fmtPct(hSum)}，與 100% 有差距。`);
  if (futFilled && !near100(fSum)) notes.push(`未來假設合計 ${fmtPct(fSum)}，與 100% 有差距。`);
  if (clamped) notes.push('過長的名稱以「…」省略，完整路徑見報告 PDF。');
  return pages.map((page, i) => {
    const last = i === pages.length - 1;
    const body: CellValue[][] = last
      ? [...page, [{ text: '合計', bold: true }, '', { text: histFilled ? fmtPct(hSum) : dash, bold: true }, { text: futFilled ? fmtPct(fSum) : dash, bold: true }, '']]
      : page;
    return {
      kind: 'content', title: `驅動因子總表${pageSuffix(i, pages.length)}`, tag,
      blocks: [{
        type: 'table', totalRow: last,
        columns: [
          { label: '驅動因子', width: 250 }, { label: '所屬節點', width: 350 },
          { label: '歷史貢獻', width: 180, align: 'right' }, { label: '未來假設', width: 180, align: 'right' }, { label: '變化（百分點）', width: 170, align: 'right' },
        ],
        rows: body,
      }],
      note: notes.join('　'),
    } as ContentSlide;
  });
}

// ───────────────────────── 瀑布圖（歷史／未來） ─────────────────────────

type WfStep = { label: string; value: number; kind: 'base' | 'delta' | 'total'; valueLabel?: string };

/** 因子超過上限時被併成「其他 n 項」的數量（top＝保留幾個）；≤ 上限為 0 */
export const waterfallOtherCount = (n: number, top = WATERFALL_TOP) => (n <= WATERFALL_SINGLE_MAX ? 0 : n - top);

export interface WaterfallModel {
  steps: WfStep[];
  /** 無號寫法（絕對值）；同一張圖、側欄、判讀文字共用，同一個數字字串完全相同 */
  fmt: (v: number) => string;
  signed: (v: number) => string;
  otherN: number;
  top: number;
}

/**
 * 與畫面相同的算式：從 0 起算，依序累加各因子，終點＝合計。永遠一張。
 * 因子 > WATERFALL_SINGLE_MAX 時，取 |值| 最大的 top 個（維持畫面上的原順序），其餘併成「其他 n 項」放在合計前；
 * 併入「其他」不影響合計（合計一律用全部因子加總）。
 * 數字寫法：一張圖一支 makeNumberFormatter（完整數字加千分位，不縮寫）。數字很大（≥ 1,000，標籤會很寬）且取整後沒有非 0 值變 0 時，
 * 整張圖改用整數；標籤仍然太長（> 7 字元）時，少留幾根長條（top 降為 5），讓每個標籤有足夠寬度。
 */
export function waterfallModel(drivers: DriverData[], mode: WaterfallMode): WaterfallModel {
  const names = buildNames(drivers);
  const values = drivers.map((d) => driverValue(d, mode));
  const total = sum(values);
  const build = (top: number): WaterfallModel => {
    const steps: WfStep[] = [];
    const otherN = waterfallOtherCount(values.length, top);
    let keep = new Set(values.map((_, i) => i));
    if (otherN > 0) {
      keep = new Set(values.map((v, i) => ({ i, a: Math.abs(v) })).sort((x, y) => y.a - x.a || x.i - y.i).slice(0, top).map((r) => r.i));
    }
    let other = 0;
    values.forEach((v, i) => {
      if (keep.has(i)) steps.push({ label: clampText(names[i], 10), value: v, kind: 'delta' });
      else other += v;
    });
    if (otherN > 0) steps.push({ label: `其他 ${otherN} 項`, value: other, kind: 'delta' });
    steps.push({ label: '合計', value: total, kind: 'total' });
    const abs = steps.map((st) => Math.abs(st.value));
    const big = Math.max(...abs) >= 1000 && abs.every((a) => a === 0 || Math.round(a) !== 0);
    const f = makeNumberFormatter(big ? abs.map(Math.round) : abs, { format: 'percent', compact: false });
    const fmt = (v: number) => f(Math.abs(v));
    const signed = (v: number) => (v === 0 ? fmt(0) : `${v < 0 ? MINUS : '+'}${fmt(v)}`);
    return { steps: steps.map((st) => ({ ...st, valueLabel: signed(st.value) })), fmt, signed, otherN, top };
  };
  let m = build(WATERFALL_TOP);
  if (m.otherN > 0 && Math.max(...m.steps.map((st) => (st.valueLabel ?? '').length)) > 7) m = build(5);
  return m;
}

function rankLines(drivers: DriverData[], mode: WaterfallMode, count: number, signed: (v: number) => string, nameMax: number): string[] {
  const names = buildNames(drivers);
  return drivers
    .map((d, i) => ({ name: names[i], v: driverValue(d, mode) }))
    .sort((a, b) => b.v - a.v)
    .slice(0, count)
    .map((r, i) => `${i + 1}. ${clampText(r.name, nameMax)}${SP}${signed(r.v)}`);
}

function buildWaterfallSlides(drivers: DriverData[], mode: WaterfallMode, secNo: number): Slide[] {
  const hist = mode === 'historical';
  const tag = sectionTag(secNo, hist ? '歷史動能' : '未來預測');
  const title = hist ? '歷史動能：各因子對營收成長的貢獻' : '未來預測：各因子的成長假設';
  if (!drivers.length) {
    return [{ kind: 'content', title, tag, blocks: [{ type: 'empty', title: '尚無驅動因子資料', hint: '請先完成 Step 1 與 Step 2' }] }];
  }
  if (!hasValues(drivers, mode)) {
    return [{
      kind: 'content', title, tag,
      blocks: [{ type: 'empty', title: hist ? '尚未填寫歷史貢獻度' : '尚未填寫未來假設', hint: '請在 Step 2 為各驅動因子填入百分比' }],
    }];
  }
  const values = drivers.map((d) => driverValue(d, mode));
  const total = sum(values);
  // 側欄與判讀文字沿用圖上的 formatter（同一個數字在同一頁寫法相同）
  const { steps, fmt, signed, otherN, top } = waterfallModel(drivers, mode);
  const negatives = values.filter((v) => v < 0).length;
  const wide = signed(total).length > 7;
  const lines = [
    ...rankLines(drivers, mode, 3, signed, wide ? 9 : 14),
    // 合計數字很長（≥ 1,000%）時，因子數改放到下一行，避免側欄換行縮字
    wide ? `合計${SP}${signed(total)}` : `合計${SP}${signed(total)}（共 ${drivers.length} 項因子）`,
  ];
  if (wide) lines.push(`共 ${drivers.length} 項因子${negatives ? `，負向 ${negatives} 項` : ''}`);
  else if (negatives) lines.push(`負向因子：${negatives} 項`);
  const verdict = near100(total)
    ? `各因子${hist ? '貢獻' : '假設'}合計約 100%，已完整拆解${hist ? '歷史成長' : '未來成長'}。`
    : `各因子${hist ? '貢獻' : '假設'}合計為 ${total < 0 ? MINUS : ''}${fmt(total)}，與 100% 有差距，請回 Step 2 檢查。`;
  const slide: ContentSlide = {
    kind: 'content', title, tag, cols: [5, 2], rows: [3, 2],
    blocks: [
      { type: 'waterfall', steps, axisUnit: '%', col: 1, row: 1, rowSpan: 2 },
      { type: 'panel', title: hist ? '貢獻最大的因子' : '假設最高的因子', lines, col: 2, row: 1 },
      { type: 'callout', title: '判讀', text: verdict, col: 2, row: 2 },
    ],
  };
  const screenName = hist ? '對應畫面 Step 3「歷史瀑布圖」。' : '對應畫面 Step 4「未來預測瀑布圖」。';
  slide.note = screenName;
  if (otherN > 0) slide.note = `${screenName}只畫 |${hist ? '貢獻' : '假設'}| 最大的 ${top} 項，其餘 ${otherN} 項併為「其他」；其餘 ${otherN} 項的明細見驅動因子總表。`;
  return [slide];
}

// ───────────────────────── 歷史 vs 未來 ─────────────────────────

function buildCompareSlides(drivers: DriverData[], secNo: number): Slide[] {
  const tag = sectionTag(secNo, '未來預測');
  const title = '歷史貢獻 vs 未來假設';
  if (!drivers.length || !hasValues(drivers, 'historical') || !hasValues(drivers, 'future')) {
    return [{
      kind: 'content', title, tag,
      blocks: [{ type: 'empty', title: '尚無可對照的數據', hint: '歷史貢獻度與未來假設都填寫後，才能比較' }],
    }];
  }
  const names = buildNames(drivers);
  const idx = drivers.map((_, i) => i);
  const changes = idx
    .map((i) => ({ i, d: Math.round((drivers[i].futureAssumption - drivers[i].historicalContribution) * 10) / 10 }))
    .sort((a, b) => Math.abs(b.d) - Math.abs(a.d))
    .slice(0, 3);
  const lines = changes.map(({ i }, k) => {
    const dr = drivers[i];
    const dt = deltaText(dr.historicalContribution, dr.futureAssumption);
    // 變化值很長（四位數）時名稱少留兩個字，避免「點」被擠到下一行
    return `${k + 1}. ${clampText(names[i], dt.length > 6 ? 6 : 8)}${SP}${dt} 點`;
  });
  const detail = changes.map(({ i }) => {
    const dr = drivers[i];
    return `${clampText(names[i], 8)}${SP}${fmtPct(dr.historicalContribution)} → ${fmtPct(dr.futureAssumption)}`;
  });
  const diffOf = (i: number) => Math.round((drivers[i].futureAssumption - drivers[i].historicalContribution) * 10) / 10;
  const over = idx.length > COMPARE_MAX;
  const page = over
    ? idx.map((i) => ({ i, a: Math.abs(diffOf(i)) })).sort((x, y) => y.a - x.a || x.i - y.i).slice(0, COMPARE_MAX).map((r) => r.i).sort((x, y) => x - y)
    : idx;
  const bars: Block = {
    type: 'bars', orientation: 'horizontal', axisFormat: 'percent',
    categories: page.map((i) => clampText(names[i], 10)),
    series: [
      { name: '歷史貢獻', values: page.map((i) => drivers[i].historicalContribution), tone: 'light' },
      { name: '未來假設', values: page.map((i) => drivers[i].futureAssumption) },
    ],
    valueLabels: [
      page.map((i) => fmtPct(drivers[i].historicalContribution)),
      page.map((i) => fmtPct(drivers[i].futureAssumption)),
    ],
    col: 1, row: 1, rowSpan: 2,
  };
  const slide: ContentSlide = {
    kind: 'content', title, tag, cols: [5, 2], rows: [3, 2],
    blocks: [
      bars,
      { type: 'panel', title: '變化最大的因子', lines, col: 2, row: 1 },
      { type: 'callout', title: '歷史 → 未來', text: detail, col: 2, row: 2 },
    ],
  };
  const rest = idx.length - COMPARE_MAX;
  slide.note = over
    ? `變化＝未來假設 − 歷史貢獻，單位為百分點。只畫 |變化| 最大的 ${COMPARE_MAX} 項；其餘 ${rest} 項的明細見驅動因子總表。`
    : '變化＝未來假設 − 歷史貢獻，單位為百分點。';
  return [slide];
}

// ───────────────────────── 棘手挑戰 ─────────────────────────

const isFilledChallenge = (c: WickedChallenge) => [c.track, c.description, c.challenge, c.wickedType, c.guideline].some((s) => !blank(s));

function buildWickedSlides(challenges: WickedChallenge[], secNo: number): Slide[] {
  const tag = sectionTag(secNo, '棘手挑戰');
  const filled = challenges
    .map((c, i) => ({ c, no: i + 1 }))
    .filter(({ c }) => isFilledChallenge(c));
  if (!filled.length) {
    return [{
      kind: 'content', title: '棘手型挑戰', tag,
      blocks: [{ type: 'empty', title: '尚未填寫棘手型挑戰', hint: '請在 Step 5 新增挑戰並填寫賽道、說明與指導原則' }],
    }];
  }
  return filled.map(({ c, no }, p) => {
    let clamped = false;
    const val = (v: string, n: number) => {
      if (blank(v)) return UNFILLED;
      const flat = v.replace(/\s+/g, ' ').trim();
      const r = clampText(flat, n);
      if (r !== flat) clamped = true;
      return r;
    };
    const slide: ContentSlide = {
      kind: 'content', title: `棘手型挑戰與指導原則${pageSuffix(p, filled.length)}`, tag,
      side: { kicker: `挑戰 #${no}`, title: val(c.track, 20), lines: ['棘手型挑戰', val(c.wickedType, 64)] },
      rows: [1, 1, 1],
      blocks: [
        { type: 'callout', title: '說明', text: val(c.description, 200) },
        { type: 'callout', title: '挑戰', text: val(c.challenge, 200) },
        { type: 'callout', title: '指導原則', text: val(c.guideline, 200) },
      ],
    };
    if (clamped) slide.note = '部分內容過長，以「…」省略；完整文字見報告 PDF。';
    return slide;
  });
}

// ───────────────────────── 整份簡報 ─────────────────────────

export function buildMomentumDeck(input: MomentumDeckInput, { now }: { now: Date }): Deck {
  const { tree, drivers, wickedChallenges } = input;
  const sections = [
    { title: '營收拆解', subtitle: '把總營收拆成可量化的驅動因子', build: (n: number) => buildTreeSlides(tree, n) },
    { title: '驅動因子', subtitle: '各因子的歷史貢獻與未來成長假設', build: (n: number) => buildDriverTableSlides(drivers, n) },
    { title: '歷史動能', subtitle: '過去各因子對營收成長的貢獻', build: (n: number) => buildWaterfallSlides(drivers, 'historical', n) },
    { title: '未來預測', subtitle: '依假設預測各因子的成長貢獻', build: (n: number) => [...buildWaterfallSlides(drivers, 'future', n), ...buildCompareSlides(drivers, n)] },
    { title: '棘手挑戰', subtitle: '各賽道面臨的棘手型挑戰與指導原則', build: (n: number) => buildWickedSlides(wickedChallenges, n) },
  ];
  const slides: Slide[] = [
    {
      kind: 'cover', hero: 'MOMENTUM', title: '建立自然增長情境', subtitle: '第一堂　Momentum Case',
      kicker: '商周百億 CEO 工作坊｜成長藍圖實作平台', date: formatDeckDate(now),
    },
    { kind: 'agenda', items: sections.map((s) => s.title) },
  ];
  sections.forEach((s, i) => {
    slides.push({ kind: 'section', no: pad2(i + 1), title: s.title, subtitle: s.subtitle });
    slides.push(...s.build(i + 1));
  });
  slides.push({ kind: 'closing', title: '謝謝聆聽', subtitle: '下一堂：建立加速增長情境 Aspiration Case' });
  return { meta: { unit: UNIT, fileBase: DECK_FILE_BASE }, slides };
}
