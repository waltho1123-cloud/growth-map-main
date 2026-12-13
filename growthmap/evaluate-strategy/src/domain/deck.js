// 交付簡報（P-14「匯出簡報 PDF」「匯出 PPTX」）的組版：把專案資料整理成 @growthmap/deck 的 Deck 規格。
//
// 版面、縮字、背景與匯出（PDF／PPTX 同一份規格）都在共用套件；這裡只決定「每張投影片放什麼」：
// 順序、分頁、截斷與「…另 n 項」、數字寫法、矩陣名次。純函式、不碰 DOM、不讀 store。
// 套件的縮字與截尾是最後一道安全網（會以 warnings 回報）——一般與極端資料都應該是零警告，
// 所以這裡的行數、字數、列數預算要算在套件的縮字門檻以內。
//
// 本模組靜態 import @growthmap/deck（純函式部分），因此呼叫端要以動態 import 載入本模組（按下匯出才載入）。

import { clampText as clampUnits, textUnits } from '@growthmap/deck';
import { estimateTextWidth, fitDomain } from './matrixLayout';
import { defaultDividers, quadrantOf, QUADRANTS } from './matrix';
import { derivePnl } from './finance';
import { waterfallSegments, FALLBACK_PATHS } from './rollup';
import { SANITY_QUESTIONS } from './model';

export const DECK_UNIT = '成長藍圖｜第四堂　評估策略 Evaluate';

// 版面常數（與 packages/deck 的內容頁一致：無側欄時內文寬 1136；有左側面板時內文寬 836）
export const DECK = Object.freeze({
  bodyWidth: 1136,
  sideBodyWidth: 836,
  // 表格（dense：字級 14、列高 36、行高 21、儲存格左右內距 16、表頭 34）
  tableFont: 14,
  tableLine: 21,
  tableCellPadX: 16,
  tableHeader: 34,
  tableRoom: 476, // 內文區 524 − 表頭 34 − 安全邊際
  // 瀑布圖：長條超過這個方案數就把其餘併成一根
  waterfallMaxPlays: 6,
  // 分年彙總表：每張表最多列幾個方案（其餘併成「其他 n 個方案」）
  totalsMaxPlays: 5,
  // 策略方案的文字區塊（兩欄、三列）：每格可用寬度與視覺行數
  boxWidth: 380,
  boxLines: 3,
  matrixMaxPoints: 30,
});

// ── 文字量估算（px 為單位的估算，用在條列的行數預算）─────────────────────────────

// 估算寬度的保守係數：瀏覽器實際折行（標點不落行首、英文不從字中間斷）會比逐字估算多用一點空間
const SAFETY = 0.92;

const clean = (v) => String(v ?? '').replace(/\s+/g, ' ').trim();

export function estimateLines(text, width, fontSize) {
  const str = clean(text);
  if (!str) return 0;
  return Math.max(1, Math.ceil(estimateTextWidth(str, fontSize) / (width * SAFETY)));
}

// 把一段文字限制在 maxLines 行內；放不下就截斷並以「…」收尾。
export function clampText(text, { width, fontSize, maxLines = 1 }) {
  const str = clean(text);
  const budget = width * SAFETY * maxLines;
  if (estimateTextWidth(str, fontSize) <= budget) {
    return { text: str, truncated: false, lines: estimateLines(str, width, fontSize) };
  }
  const limit = budget - fontSize; // 留給「…」
  let w = 0;
  let out = '';
  for (const ch of str) {
    const cw = estimateTextWidth(ch, fontSize);
    if (w + cw > limit) break;
    w += cw;
    out += ch;
  }
  return { text: `${out.trimEnd()}…`, truncated: true, lines: maxLines };
}

// 條列項目可以是字串、{ label, text }，或含換行的長字串（每行一項）
function normalizeItems(items) {
  const list = Array.isArray(items) ? items : [items];
  const out = [];
  for (const it of list) {
    if (it && typeof it === 'object') {
      const text = clean(it.text);
      if (text) out.push({ label: clean(it.label), text });
    } else {
      for (const line of String(it ?? '').split('\n')) {
        const text = clean(line);
        if (text) out.push({ label: '', text });
      }
    }
  }
  return out;
}

// 把條列塞進行數預算。放不下時：最後一項截短，其餘收成「…另 n 項」（那一行也算在預算內）。
export function fitList(items, { width, fontSize, maxLines, maxItemLines = 3 }) {
  const all = normalizeItems(items);
  const n = all.length;
  const full = (it) => (it.label ? `${it.label}：${it.text}` : it.text);
  const need = all.map((it) => Math.min(estimateLines(full(it), width, fontSize), maxItemLines));
  const clampItem = (it, lines) => {
    const fit = clampText(full(it), { width, fontSize, maxLines: lines });
    const prefix = it.label ? `${it.label}：` : '';
    const text = prefix && fit.text.startsWith(prefix) ? fit.text.slice(prefix.length) : fit.text;
    return { label: text === fit.text ? '' : it.label, text, truncated: fit.truncated };
  };

  // 找出最多能完整放幾項（沒放完時要保留一行給「另 n 項」）
  let shownCount = 0;
  let used = 0;
  let sum = 0;
  for (let i = 0; i <= n; i += 1) {
    if (sum + (i < n ? 1 : 0) <= maxLines) {
      shownCount = i;
      used = sum;
    }
    if (i < n) sum += need[i];
  }
  const shown = all.slice(0, shownCount).map((it, i) => clampItem(it, need[i]));

  // 還有剩餘行數：下一項截短後放進來
  if (shownCount < n) {
    const isLast = shownCount + 1 === n;
    let room = maxLines - used - (isLast ? 0 : 1);
    if (shown.length === 0) room = Math.max(room, 1); // 至少顯示一項
    if (room >= 1) {
      shown.push(clampItem(all[shownCount], room));
      shownCount += 1;
    }
  }
  return { items: shown, omitted: n - shownCount };
}

// 條列 → 套件 text 區塊的 lines（含「…另 n 項」；沒有內容時寫「尚未填寫」）
function listLines(items, opts, { ordered = false } = {}) {
  const r = fitList(items, opts);
  // 使用者常自己在步驟開頭打「1.」「2、」：先去掉再由我們統一編號，避免出現「1. 1. 試點」
  const lines = r.items.map((it, i) => `${ordered ? `${i + 1}. ` : ''}${it.label ? `${it.label}：` : ''}${ordered ? String(it.text).replace(/^\s*(?:[(（]?\d{1,2}[)）.、．]|[①-⑩])\s*/, '') : it.text}`);
  if (r.omitted > 0) lines.push(`…另 ${r.omitted} 項`);
  return { lines, omitted: r.omitted, truncated: r.omitted > 0 || r.items.some((it) => it.truncated), empty: r.items.length === 0 };
}

// 多段文字（多個來源機會彙整時以換行相接）併成一段
const joinParas = (v) => String(v ?? '').split('\n').map(clean).filter(Boolean).join(' ／ ');

// ── 顯示格式（與 lib/format 的 fmtAmount 同義；domain 不依賴 lib，故在此各持一份）──────

const amount = (v) => {
  const n = Number(v);
  if (!Number.isFinite(n)) return '—';
  const text = n.toLocaleString('zh-TW', { maximumFractionDigits: 1 });
  return text === '-0' ? '0' : text; // 四捨五入後的負零
};
// 放不下完整數字時依序退讓（數值意義不變，只是位數變少）：
// 1) wholeAmount：千以上的數字去掉小數（12,345.6 → 12,346）
// 2) compactAmount：萬以上改「萬／億」縮寫，小數由兩位逐步減到零位（123,456.7 → 12.35萬 → 12.3萬 → 12萬）
const wholeAmount = (v) => {
  const n = Number(v);
  return Number.isFinite(n) && Math.abs(n) >= 1000 ? amount(Math.round(n)) : amount(v);
};
const compactAmount = (v, digits = 2) => {
  const n = Number(v);
  if (!Number.isFinite(n)) return '—';
  const abs = Math.abs(n);
  const short = (x) => x.toLocaleString('zh-TW', { maximumFractionDigits: digits });
  if (abs >= 1e8) return `${short(n / 1e8)}億`;
  if (abs >= 1e4) return `${short(n / 1e4)}萬`;
  return amount(n);
};
// 單一數字（KPI 卡）：用第一個放得下的寫法
const fitAmount = (v, { width, fontSize }) => {
  const texts = [amount, wholeAmount, (x) => compactAmount(x, 2), (x) => compactAmount(x, 1), (x) => compactAmount(x, 0)].map((fmt) => fmt(v));
  return texts.find((text) => numberWidth(text, fontSize) <= width) ?? texts[texts.length - 1];
};

// 粗體數字比估算略寬，乘上 1.1 留餘裕
const numberWidth = (text, fontSize) => Math.ceil(estimateTextWidth(text, fontSize) * 1.1);

const NUM_FONT = 14;
const NUM_GAP = 14; // 相鄰兩欄數字之間的最小間距

// 分年數字表的數字寫法與欄寬（規則由使用者指定，勿另選做法）：
// 1. 預設不縮寫：完整數字＋千分位。
// 2. 小數位數 decimals：表內（或呼叫端傳入的全簡報）所有數字都是整數 → 0 位，否則 1 位（會讓非 0 值顯示成 0.0 時加到 2 位）；每個儲存格都用同一個位數。
// 3. 放不下時：標籤欄已是最小寬度 minLabel（表本身一律 dense）→ 仍放不下才縮寫成萬／億，
//    小數位數讓「最小的非 0 絕對值」至少顯示兩位有效數字（上限 3 位）；做不到（會把非 0 顯示成 0）就不縮寫、維持完整數字。
//    走到縮寫時回傳 unit（'萬'｜'億'），呼叫端要在表下註記「單位：萬」。
// rows：[{ label, strong, raw: number[] }]；回傳 { yearCol, labelWidth, unit, rows: [{ label, strong, values }] }
// gap：數字欄的最小間距（套件表格儲存格左右內距各 16，所以實際畫表時傳 34）；labelPad：標籤欄的內距總和
const isWhole = (n) => Math.abs(n - Math.round(n)) < 1e-9;
export function tableDecimals(numbers) {
  const nums = numbers.map(Number).filter(Number.isFinite);
  if (nums.every(isWhole)) return 0;
  // 有小數 → 1 位；若這樣會讓某個非 0 的值顯示成 0.0，就加到最小非 0 絕對值有兩位有效數字（上限 2 位）
  const nonZero = nums.filter((n) => n !== 0);
  let d = 1;
  while (d < 2 && nonZero.some((n) => Number(Math.abs(n).toFixed(d)) === 0)) d += 1;
  return d;
}
const plainNumber = (v, decimals) => {
  const n = Number(v);
  if (v == null || v === '' || !Number.isFinite(n)) return '—';
  const text = n.toLocaleString('en-US', { minimumFractionDigits: decimals, maximumFractionDigits: decimals });
  return /^-0(\.0+)?$/.test(text) ? text.slice(1) : text; // 四捨五入成 0 不留負號
};
const unitNumber = (v, unit, decimals) => {
  const n = Number(v);
  if (v == null || v === '' || !Number.isFinite(n)) return '—';
  if (n === 0) return '0';
  return `${(n / (unit === '億' ? 1e8 : 1e4)).toLocaleString('en-US', { minimumFractionDigits: decimals, maximumFractionDigits: decimals })}${unit}`;
};
// 縮寫時的單位與小數位數；無法讓最小的非 0 值保有兩位有效數字（上限 3 位小數）就回 null
function unitPlan(values) {
  const abs = values.map((v) => Math.abs(Number(v))).filter((v) => Number.isFinite(v) && v > 0);
  const max = Math.max(0, ...abs);
  const units = max >= 1e8 ? ['億', '萬'] : max >= 1e4 ? ['萬'] : [];
  for (const unit of units) {
    const scaled = Math.min(...abs) / (unit === '億' ? 1e8 : 1e4);
    const digits = scaled >= 10 ? 0 : Math.ceil(Math.log10(10 / scaled));
    if (digits <= 3) return { unit, digits };
  }
  return null;
}
export function fitNumberRows(rows, { available, minLabel, years, minCol, gap = NUM_GAP, labelPad = 0, decimals }) {
  const maxCol = Math.floor((available - minLabel) / years);
  const values = rows.flatMap((r) => Array.from({ length: years }, (_, i) => r.raw?.[i]));
  const d = decimals ?? tableDecimals(values);
  let fmt = (v) => plainNumber(v, d);
  let unit = null;
  const widest = (f) => Math.max(0, ...values.map((v) => numberWidth(f(v), NUM_FONT))) + gap;
  if (widest(fmt) > maxCol) {
    const plan = unitPlan(values);
    if (plan) {
      unit = plan.unit;
      fmt = (v) => unitNumber(v, plan.unit, plan.digits);
    }
  }
  const need = widest(fmt);
  // 連縮寫都不行時寧可壓縮標籤欄（至少留 40px），也不改寫數字
  const yearCol = Math.min(Math.max(need, Math.min(minCol, maxCol)), Math.floor((available - 40) / years));
  const labelWidth = available - yearCol * years;
  return {
    yearCol,
    labelWidth,
    unit,
    overflow: need > maxCol, // 縮寫也放不下（標籤欄被壓到 minLabel 以下）
    rows: rows.map((r) => ({
      label: clampText(r.label, { width: labelWidth - labelPad, fontSize: NUM_FONT, maxLines: 1 }).text,
      strong: Boolean(r.strong),
      values: Array.from({ length: years }, (_, i) => fmt(r.raw?.[i])),
    })),
  };
}

// 達成率：選一個放得下 KPI 卡的寫法（卡片內寬約 230px、字級 42）；同一個數字在摘要與疊加效益頁寫法相同
const attainmentLabel = (pct) => {
  const texts = [amount(pct), amount(Math.round(Number(pct))), compactAmount(pct, 2), compactAmount(pct, 1), compactAmount(pct, 0)].map((t) => `${t}%`);
  return texts.find((text) => numberWidth(text, 42) <= 226) ?? texts[texts.length - 1];
};

const CN_YEAR = ['一', '二', '三', '四', '五'];
const yearLabel = (i) => `第${CN_YEAR[i] || i + 1}年`;
const yearLabelList = (years) => Array.from({ length: years }, (_, i) => yearLabel(i));
const pad2 = (x) => String(x).padStart(2, '0');
const dateLabel = (ms) => {
  const d = new Date(ms);
  return `${d.getFullYear()}.${pad2(d.getMonth() + 1)}.${pad2(d.getDate())}`;
};

// ── 表格分頁 ────────────────────────────────────────────────────────────────

// 欄寬（px，依權重換算到內文寬）與單元格可放字數（單位＝全形字）
const colPixels = (columns, width) => {
  const sum = columns.reduce((s, c) => s + c.width, 0) || 1;
  return columns.map((c) => Math.floor((width * c.width) / sum));
};
const cellUnits = (px, lines = 1) => Math.max(2, Math.floor(((px - DECK.tableCellPadX * 2) / DECK.tableFont) * 0.92 * lines * 10) / 10 - (lines > 1 ? 0.5 : 0));

// rows：每列是儲存格陣列（字串，或 { text, bold, tone }）。回傳分頁後的列（每列帶 height）。
// 儲存格文字依欄寬與 maxLines 先截好（套件的表格不截字，放不下會換行把列撐高）。
export function paginateTable(columns, rows, { width = DECK.bodyWidth, maxHeight = DECK.tableRoom } = {}) {
  const px = colPixels(columns, width);
  const sized = rows.map((cells) => {
    const out = cells.slice(0, columns.length).map((cell, i) => {
      const c = cell && typeof cell === 'object' ? cell : { text: cell };
      const col = columns[i];
      const raw = clean(c.text);
      const maxLines = col.maxLines || 1;
      const text = clampUnits(raw || (col.empty ?? '—'), cellUnits(px[i], maxLines));
      const lines = Math.max(1, Math.ceil(textUnits(text) / cellUnits(px[i], 1)));
      return { value: { ...c, text }, lines };
    });
    const lines = Math.max(1, ...out.map((c) => c.lines));
    return { cells: out.map((c) => c.value), lines, height: lines === 1 ? 36 : lines * DECK.tableLine + 15 };
  });
  const pages = [];
  let cur = [];
  let h = 0;
  for (const r of sized) {
    if (cur.length && h + r.height > maxHeight) {
      pages.push(cur);
      cur = [];
      h = 0;
    }
    cur.push(r);
    h += r.height;
  }
  if (cur.length) pages.push(cur);
  return pages;
}

const tableBlock = (columns, pageRows) => ({
  type: 'table',
  dense: true,
  columns: columns.map((c) => ({ label: c.label, width: c.width, ...(c.align ? { align: c.align } : {}) })),
  rows: pageRows.map((r) => r.cells),
});

const emptyBlock = (title, hint) => ({ type: 'empty', title, hint });

// ── 骨架 ────────────────────────────────────────────────────────────────────

const SECTIONS = [
  { no: '01', tag: '01　長清單', title: '新增長機會長清單' },
  { no: '02', tag: '02　評估與排序', title: '四維評估與優先排序' },
  { no: '03', tag: '03　策略方案', title: '收斂策略方案', full: '機會點整合／延伸為策略方案' },
  { no: '04', tag: '04　商業計劃', title: '高階商業計劃', full: '各策略方案高階商業計劃' },
  { no: '05', tag: '05　疊加與時序', title: '疊加效益與時序', full: '疊加效益與分年時序彙總' },
  { no: '06', tag: '06　共識與假設', title: '共識與假設', full: '定位衝擊、共識與假設' },
];

const sectionSlide = (i, subtitle) => ({ kind: 'section', no: SECTIONS[i].no, title: SECTIONS[i].title, subtitle });

// 表格型投影片：依列高分頁，標題帶頁次
function tableSlides({ sectionIndex, title, columns, rows, note, emptyTitle, emptyHint }) {
  const tag = SECTIONS[sectionIndex].tag;
  if (!rows.length) {
    return [{ kind: 'content', title, tag, blocks: [emptyBlock(emptyTitle, emptyHint)] }];
  }
  const pages = paginateTable(columns, rows);
  return pages.map((pageRows, i) => ({
    kind: 'content',
    title: pages.length > 1 ? `${title}（${i + 1}／${pages.length}）` : title,
    tag,
    blocks: [tableBlock(columns, pageRows)],
    ...(note ? { note } : {}),
  }));
}

const LAMP_LABEL = { pass: '通過', warn: '注意', fail: '未通過' };
const LAMP_TONE = { pass: 'primary', warn: 'warn', fail: 'warn' };
const IMPACT_LABEL = { positive: '正面', neutral: '中性', negative: '負面', severe: '高度負面' };
const IMPACT_TONE = { positive: 'primary', neutral: 'muted', negative: 'warn', severe: 'warn' };
const ANSWER_LABEL = { yes: '是', partial: '部分', no: '否' };
const ANSWER_SCORE = { yes: 2, partial: 1, no: 0 };
const CONFIDENCE_LABEL = { high: '高', medium: '中', low: '低' };
const ASSUMPTION_STATUS = { unverified: '未驗證', verifying: '驗證中', verified: '已驗證', refuted: '已推翻' };
const FEASIBILITY_QUESTIONS = [
  ['resources', '資源是否可取得？'],
  ['regulation', '是否有法規限制？'],
  ['culture', '文化是否支持？'],
  ['time', '時間是否足夠？'],
];

// 全簡報共用的財務表小數位數：所有財務表（各方案財務預估＋分年彙總）的數字都是整數 → 0 位，否則 1 位。
// 同一個值不論出現在哪一張表，寫法都相同。
export function deckDecimals(plays = [], totalsTable = null, taxRate = 0.2) {
  const nums = [];
  for (const p of plays) {
    const fin = p.bizplan?.fin;
    if (!fin) continue;
    const pnl = derivePnl(fin, { taxRate });
    nums.push(...(fin.pnl?.revenue || []), ...(pnl?.grossProfit || []), ...(pnl?.ebit || []), ...(pnl?.netIncome || []), ...(fin.capex || []));
  }
  if (totalsTable) {
    for (const r of totalsTable.rows || []) nums.push(...(r.revenue || []), ...(r.cost || []), ...(r.profit || []), ...(r.capex || []));
    const { synergyRevenue, synergyCost, totals } = totalsTable;
    nums.push(...(synergyRevenue || []), ...(synergyCost || []), ...Object.values(totals || {}).flat());
  }
  return tableDecimals(nums);
}

// ── 摘要 ────────────────────────────────────────────────────────────────────

function summarySlide({ project, opportunities, plays, rollup, checkRun, scoredCount, shortlist }) {
  const hasTarget = Boolean(project?.targetSnapshot);
  const noPlays = plays.length === 0; // 沒有方案時，疊加效益只是自然增長，標題要讓人讀得出來
  const pct = rollup?.attainmentPct;
  const gap = Number(rollup?.gapAmount) || 0;
  const big = (v) => fitAmount(v, { width: 226, fontSize: 42 });
  const target = hasTarget ? project.targetSnapshot : null;
  const kpis = {
    type: 'kpis',
    items: [
      {
        value: target ? big(target.aspiration) : '尚未設定',
        label: '加速增長目標',
        note: target ? `第二堂設定的目標（成長差距 ${amount(target.growthGap)}）` : '尚未取得第二堂的目標',
        tone: target ? 'primary' : 'muted',
      },
      {
        value: target ? big(target.momentum) : '尚未設定',
        label: noPlays ? '自然增長（尚無方案）' : '自然增長',
        note: '既有業務延續的水位',
        tone: target ? 'primary' : 'muted',
      },
      {
        value: rollup ? big(rollup.total) : '尚未取得',
        label: noPlays ? '疊加效益（尚無方案）' : '疊加效益',
        note: noPlays ? `${yearLabel(rollup?.yearIndex ?? 2)}營收：目前只有自然增長` : `${yearLabel(rollup?.yearIndex ?? 2)}營收：自然增長＋方案＋綜效`,
        tone: 'dark',
      },
      {
        value: pct == null ? '尚未取得' : attainmentLabel(pct),
        label: '目標達成率',
        note: pct == null ? '尚未取得加速增長目標' : gap > 0 ? `距目標尚差 ${amount(gap)}` : `超出目標 ${amount(-gap)}`,
        tone: pct == null ? 'muted' : pct >= 100 ? 'primary' : 'warn',
      },
    ],
  };
  const funnelValues = [opportunities.length, scoredCount, shortlist.length, plays.length];
  const funnel = funnelValues.every((v) => v === 0)
    ? emptyBlock('尚無評估資料', '尚未承接長清單、評分或編組策略方案。')
    : {
    type: 'bars',
    orientation: 'horizontal',
    categories: ['長清單機會', '完成評分', '短名單', '策略方案'],
    series: [{ values: funnelValues, tone: 'primary' }],
    valueLabels: [funnelValues.map((v) => `${v} 個`)], // 個數，不是金額，單位與軸無關
    max: Math.max(1, ...funnelValues),
  };
  const results = checkRun?.results || [];
  const shownChecks = results.slice(0, 6);
  const checkColumns = [
    { label: '檢查', width: 90 },
    { label: '項目', width: 280 },
    { label: '結果', width: 90 },
  ];
  const checkPages = shownChecks.length
    ? paginateTable(checkColumns, shownChecks.map((r) => [
      { text: r.code, bold: true },
      r.title,
      { text: LAMP_LABEL[r.lamp] || '—', tone: LAMP_TONE[r.lamp], bold: true },
    ]), { width: 556, maxHeight: 330 })
    : [];
  return {
    kind: 'content',
    title: '評估結論一覽',
    tag: '評估摘要',
    cols: [1, 1],
    rows: [1, 2],
    blocks: [
      { ...kpis, colSpan: 2 },
      funnel,
      checkPages.length
        ? tableBlock(checkColumns, checkPages[0])
        : emptyBlock('尚未執行綜合檢查', '請到「綜合檢查」頁執行檢查。'),
    ],
    ...(results.length > shownChecks.length ? { note: `綜合檢查共 ${results.length} 項，此處列出前 ${shownChecks.length} 項；完整結果見報告 PDF。` } : {}),
  };
}

// ── 步驟一：長清單 ──────────────────────────────────────────────────────────

const oppStatus = (o) => (o.excluded?.flag
  ? { text: '保留池', tone: 'muted' }
  : o.shortlist?.included ? { text: '短名單', tone: 'primary', bold: true } : { text: '候選' });

function longlistSlides(opportunities) {
  const columns = [
    { label: 'No', width: 56 },
    { label: '增長機會', width: 480 },
    { label: '來源工具', width: 340 },
    { label: 'TAM', width: 120, align: 'right' },
    { label: '狀態', width: 140 },
  ];
  const rows = opportunities.map((o) => [
    o.no ?? '',
    { text: o.opportunityName || '（未命名）', bold: true },
    (o.sourceToolNames || []).join('、'),
    o.tam ? amount(o.tam) : '—',
    oppStatus(o),
  ]);
  return tableSlides({
    sectionIndex: 0, title: '新增長機會長清單', columns, rows,
    emptyTitle: '尚未承接長清單', emptyHint: '請先到「長清單承接與盤點」承接機會。',
  });
}

// ── 步驟二：評分與矩陣 ──────────────────────────────────────────────────────

function scoringSlides(sorted, dividers) {
  const columns = [
    { label: '名次', width: 64 },
    { label: '機會點', width: 308 },
    { label: '規模', width: 80, align: 'right' },
    { label: '潛力', width: 80, align: 'right' },
    { label: '路徑', width: 80, align: 'right' },
    { label: '優勢', width: 80, align: 'right' },
    { label: '總分', width: 80, align: 'right' },
    { label: 'Y', width: 64, align: 'right' },
    { label: 'X', width: 64, align: 'right' },
    { label: '象限', width: 140 },
    { label: '短名單', width: 96, empty: '' },
  ];
  const rows = sorted.map((o, i) => {
    const agg = o.lastAggregate || {};
    return [
      i + 1,
      { text: o.opportunityName || '（未命名）', bold: true },
      ...['size', 'potential', 'path', 'rightToWin'].map((k) => agg.perDim?.[k]?.mean ?? '—'),
      { text: agg.total ?? '—', bold: true },
      agg.axes?.y ?? '—',
      agg.axes?.x ?? '—',
      agg.axes ? quadrantOf(agg.axes, dividers).short : '—',
      o.shortlist?.included ? { text: '納入', tone: 'primary', bold: true } : '',
    ];
  });
  return tableSlides({
    sectionIndex: 1,
    title: '四維評估與優先排序',
    columns,
    rows,
    note: 'Y＝吸引力、X＝難易度（越高越容易）｜分數為各評分者的平均，象限僅供討論，不自動決定取捨。',
    emptyTitle: '尚未完成評分',
    emptyHint: '請先到「機會評分工作區」完成評分。',
  });
}

// 量表值 → 0–1（聚焦範圍內的相對位置）
const norm = (v, [lo, hi]) => Math.min(1, Math.max(0, (v - lo) / (hi - lo || 1)));

function matrixSlide(sorted, rankOf, dividers) {
  const counts = Object.fromEntries(Object.keys(QUADRANTS).map((k) => [k, 0]));
  for (const o of sorted) counts[quadrantOf(o.lastAggregate.axes, dividers).key] += 1;
  // 與 P-05 相同：以「聚焦落點」的座標範圍畫圖（分隔線納入範圍）
  const domain = fitDomain(sorted.map((o) => o.lastAggregate.axes), dividers);
  const shown = sorted.slice(0, DECK.matrixMaxPoints);
  const lineAt = (v, range) => Math.min(0.97, Math.max(0.03, norm(v, range)));
  const shortCount = sorted.filter((o) => o.shortlist?.included).length;
  // 對照清單超過 16 項會分成兩欄，每欄只放得下約 11 個全形字
  const legendUnits = shown.length > 16 ? 11 : 14;
  const xDivider = lineAt(dividers.x, domain.x);
  const yDivider = lineAt(dividers.y, domain.y);
  // 象限標題只有所在象限那麼寬（分隔線靠邊時很窄）：依寬度換成完整／簡稱／只剩數量，免得被套件截斷
  const PLOT_W = 640;
  const label = (key, frac) => {
    const room = Math.max(0, frac * PLOT_W - 16);
    const full = `${QUADRANTS[key].label}（${counts[key]}）`;
    const brief = `${QUADRANTS[key].short}（${counts[key]}）`;
    if (textUnits(full) * 12 <= room) return full;
    if (textUnits(brief) * 12 <= room) return brief;
    return String(counts[key]);
  };
  return {
    kind: 'content',
    title: '優先排序矩陣',
    tag: SECTIONS[1].tag,
    blocks: [{
      type: 'matrix',
      xLabel: '難易度（越右越容易執行）',
      yLabel: '吸引力（越上越有吸引力）',
      // 順序：左上、右上、左下、右下
      quadrants: [label('bigbet', xDivider), label('must', 1 - xDivider), label('skip', xDivider), label('quickwin', 1 - xDivider)],
      legendTitle: '名次對照（與評分表相同）',
      xDivider,
      yDivider,
      points: shown.map((o) => ({
        x: norm(o.lastAggregate.axes.x, domain.x),
        y: norm(o.lastAggregate.axes.y, domain.y),
        no: String(rankOf[o.id]),
        label: clampUnits(clean(o.opportunityName) || '（未命名）', legendUnits),
        tone: o.shortlist?.included ? 'dark' : 'primary',
      })),
    }],
    note: `深色泡泡＝短名單（${shortCount} 個）｜泡泡內的數字是評分表名次${sorted.length > shown.length ? `｜僅標示名次前 ${shown.length} 名，其餘見評分表` : ''}`,
  };
}

// ── 步驟三：策略方案總覽 ────────────────────────────────────────────────────

const formationText = (p) => (p.formation === 'extend'
  ? `延伸而成：${clean(p.extendTheme) || '（未填主題）'}`
  : `整合而成：${(p.mergeCriteria || []).join('、') || '（未選判準）'}`);

function playsOverviewSlides(plays, opportunities, rollup) {
  const nameOf = (id) => opportunities.find((o) => o.id === id)?.opportunityName;
  const columns = [
    { label: '策略方案', width: 230, maxLines: 2 },
    { label: '形成方式', width: 250, maxLines: 2 },
    { label: '來源機會', width: 300, maxLines: 2 },
    { label: '一句話', width: 356, maxLines: 2 },
  ];
  const rows = plays.map((p) => [
    { text: p.name || '未命名方案', bold: true },
    formationText(p),
    (p.sourceOppIds || []).map(nameOf).filter(Boolean).join('＋') || '—',
    p.oneLiner || '—',
  ]);
  const slides = tableSlides({
    sectionIndex: 2, title: '策略方案總覽', columns, rows,
    emptyTitle: '尚未建立策略方案', emptyHint: '請先到「策略方案編組」建立方案。',
  });
  // 方案不多、只有一頁時，表格下方補一張各方案貢獻長條圖（數字與疊加效益頁相同）
  const bars = rollup?.playBars || [];
  if (slides.length === 1 && rows.length && rows.length <= 5 && bars.length) {
    const [page] = paginateTable(columns, rows);
    const tableH = DECK.tableHeader + page.reduce((n, r) => n + r.height, 0);
    const values = bars.map((b) => Number(b.value) || 0);
    slides[0] = {
      ...slides[0],
      rows: [tableH + 12, Math.max(150, 500 - tableH)],
      blocks: [
        slides[0].blocks[0],
        {
          type: 'bars',
          orientation: 'horizontal',
          categories: bars.map((b) => clampUnits(clean(b.name) || '未命名方案', 10)),
          series: [{ values, tone: 'primary' }],
        },
      ],
      note: `下方長條為各方案${yearLabel(rollup.yearIndex ?? 2)}營收，與「疊加效益」頁相同。`,
    };
  }
  return slides;
}

// ── 步驟四：每個方案四張 ────────────────────────────────────────────────────

// 左側面板文字（每行約 16 個全形字；面板放得下約 8 個視覺行）
const sideLine = (label, value, maxUnits = 15) => clampUnits(`${label}：${clean(value) || '尚未填寫'}`, maxUnits);

const textBox = (title, items, { ordered = false, maxLines = DECK.boxLines } = {}) => {
  const r = listLines(items, { width: ordered ? DECK.boxWidth - 24 : DECK.boxWidth, fontSize: 16, maxLines }, { ordered });
  return { block: { type: 'text', title, bullets: !ordered && !r.empty, lines: r.empty ? ['尚未填寫'] : r.lines }, truncated: r.truncated };
};

function playSlides(p, index, total, { plays, years, taxRate, decimals }) {
  const t1 = p.templates?.t1?.content || {};
  const t2 = p.templates?.t2?.content || {};
  const t3 = p.templates?.t3?.content || {};
  const tag = `04\u3000方案 ${index}／${total}`;
  const name = clampUnits(clean(p.name) || '未命名方案', 22);
  const oneLiner = clampUnits(clean(p.oneLiner) || '（尚未填寫一句話）', 29);
  const side = (kicker, lines) => ({ kicker, title: name, lines: [oneLiner, ...lines] });
  const fullNote = '部分內容已精簡；完整內容請見「匯出報告 PDF」或 JSON。';

  // 1 機會洞察與商業模式
  const model = [
    textBox('關鍵洞察', t1.insights || []),
    textBox('理念與方法', [{ label: '理念', text: joinParas(t2.concept) }, { label: '方法', text: joinParas(t2.method) }]),
    textBox('目標客戶', t2.targetCustomers || []),
    textBox('獨特賣點（USP）', t2.usp || []),
    textBox('市場進入策略', t2.goToMarket || []),
    textBox('實施步驟', t2.steps || [], { ordered: true }),
  ];
  const slide1 = {
    kind: 'content',
    title: '機會洞察與商業模式',
    tag,
    side: side(`策略方案 ${index}／${total}`, [
      sideLine('公司類型', t1.companyType),
      sideLine('成長維度', t1.growthDimension),
      sideLine('成長類型', (t1.growthType || []).join('、')),
      sideLine('成長槓桿', t1.growthLever),
    ]),
    cols: [1, 1],
    rows: [1, 1, 1],
    blocks: model.map((m) => m.block),
    ...(model.some((m) => m.truncated) ? { note: fullNote } : {}),
  };

  // 2 市場評估與取勝之道
  const market = [
    textBox('市場規模', [{ label: '現有規模', text: joinParas(t3.currentScale) }, { label: '成長潛力', text: joinParas(t3.growthPotential) }]),
    textBox('競爭', [{ label: '競爭環境', text: joinParas(t3.competitiveEnvironment) }, { label: '前幾大品牌市佔', text: joinParas(t3.topBrandsShare) }]),
    textBox('綜效', t3.synergies || []),
    textBox('達成路徑', [
      ...normalizeItems(t3.requiredInvestment || []).map((it) => ({ label: '必要投資', text: it.text })),
      ...normalizeItems(t3.potentialHurdles || []).map((it) => ({ label: '潛在障礙', text: it.text })),
    ]),
    textBox('成功因子', t3.successFactors || []),
    textBox('核心能力', t3.coreCapabilities || []),
  ];
  const slide2 = {
    kind: 'content',
    title: '市場評估與取勝之道',
    tag,
    side: side(`策略方案 ${index}／${total}`, [
      sideLine('EBIT 利潤率區間', t3.ebitBand, 30),
      sideLine('CAGR 區間', t3.cagrBand, 30),
    ]),
    cols: [1, 1],
    rows: [1, 1, 1],
    blocks: market.map((m) => m.block),
    ...(market.some((m) => m.truncated) ? { note: fullNote } : {}),
  };

  // 3 財務預估與資源
  const fin = p.bizplan?.fin;
  const pnl = fin ? derivePnl(fin, { taxRate }) : null;
  const finRow = (label, raw, strong = false) => ({ label, strong, raw: raw || [] });
  const finFit = fitNumberRows([
    finRow('營收', fin?.pnl?.revenue, true),
    finRow('毛利', pnl?.grossProfit),
    finRow('EBIT', pnl?.ebit, true),
    finRow('淨利', pnl?.netIncome),
    finRow('資本支出 CAPEX', fin?.capex),
  ], { available: DECK.sideBodyWidth, minLabel: 160, years, minCol: years <= 3 ? 110 : 90, gap: 34, labelPad: 34, decimals });
  const finTable = {
    type: 'table',
    dense: true,
    columns: [
      { label: '財務預估', width: finFit.labelWidth },
      ...yearLabelList(years).map((label) => ({ label, width: finFit.yearCol, align: 'right' })),
    ],
    rows: finFit.rows.map((r) => [{ text: r.label, bold: r.strong }, ...r.values.map((v) => ({ text: v, bold: r.strong }))]),
    colSpan: 2,
  };
  const seq = p.sequencing || {};
  const start = Number(seq.startYear) || 1;
  const end = Math.max(Number(seq.endYear) || start, start);
  const depends = (seq.dependsOn || []).map((id) => plays.find((x) => x.id === id)?.name).filter(Boolean);
  const timing = `${yearLabel(start - 1)}${end > start ? `～${yearLabel(end - 1)}` : ''}${depends.length ? `（須先完成：${depends.join('、')}）` : ''}`;
  const res = p.bizplan?.resources || {};
  const one = (v) => clampUnits(clean(v) || '尚未填寫', 22);
  const facts = {
    type: 'facts',
    columns: 1,
    items: [
      { label: '人力 FTE', value: one(res.fte) },
      { label: '資本', value: one(res.capital) },
      { label: '管理層', value: one(res.mgmtAttention) },
      { label: '執行時序', value: one(timing) },
    ],
  };
  const feas = FEASIBILITY_QUESTIONS.map(([key, q]) => ({ q, a: p.bizplan?.feasibility?.[key] || {} }));
  const answered = feas.filter((f) => ANSWER_LABEL[f.a.answer]).length;
  const progress = {
    type: 'progress',
    title: `可行性四問（已答 ${answered}／4）`,
    items: feas.map((f) => ({
      label: f.q,
      value: ANSWER_SCORE[f.a.answer] ?? 0,
      max: 2,
      valueLabel: ANSWER_LABEL[f.a.answer] || '未答',
    })),
  };
  const slide3 = {
    kind: 'content',
    title: '財務預估與資源',
    tag,
    side: side(`策略方案 ${index}／${total}`, [sideLine('執行時序', timing, 45)]),
    cols: [1, 1],
    rows: [46, 54],
    blocks: [finTable, { ...facts, col: 1, row: 2 }, { ...progress, col: 2, row: 2 }],
    ...(finFit.unit ? { note: `財務預估單位：${finFit.unit}` } : {}),
  };

  // 4 風險與關鍵成功因子
  const risks = (p.bizplan?.risks || []).filter((r) => clean(r?.risk));
  const shownRisks = risks.slice(0, risks.length > 4 ? 3 : 4);
  const riskColumns = [
    { label: '風險', width: 290 },
    { label: '可能性', width: 90 },
    { label: '衝擊', width: 76 },
    { label: '因應措施', width: 380 },
  ];
  const riskPages = shownRisks.length
    ? paginateTable(riskColumns, shownRisks.map((r) => [
      { text: r.risk, bold: true },
      clampUnits(clean(r.likelihood) || '—', 3),
      clampUnits(clean(r.impact) || '—', 3),
      r.mitigation,
    ]), { width: DECK.sideBodyWidth, maxHeight: 400 })
    : [];
  let riskBlock;
  if (riskPages.length) {
    const rows = riskPages[0].map((r) => r.cells);
    if (risks.length > shownRisks.length) {
      rows.push([{ text: `…另 ${risks.length - shownRisks.length} 項風險`, tone: 'muted' }, '', '', '']);
    }
    riskBlock = { type: 'table', dense: true, columns: riskColumns, rows, colSpan: 2 };
  } else {
    riskBlock = { ...emptyBlock('尚未填寫風險', '請到「三模板與商業計劃」補上風險與因應。'), colSpan: 2 };
  }
  const ksf = p.bizplan?.ksf || {};
  // 風險表依實際列數占高，其餘高度給 KSF 兩個清單（視覺行數＝(可用高度−標題 40)÷36）
  const riskRows = riskPages.length ? riskPages[0].length + (risks.length > shownRisks.length ? 1 : 0) : 0;
  const riskH = riskRows ? DECK.tableHeader + riskRows * 36 + 8 : 150;
  const ksfH = 500 - riskH;
  const ksfLines = Math.max(3, Math.min(8, Math.floor((ksfH - 40 + 8) / 36)));
  const ksfBoxes = [
    textBox('入場門檻（KSF）', ksf.threshold || [], { maxLines: ksfLines }),
    textBox('致勝關鍵（KSF）', ksf.winning || [], { maxLines: ksfLines }),
  ];
  const slide4 = {
    kind: 'content',
    title: '風險與關鍵成功因子',
    tag,
    side: side(`策略方案 ${index}／${total}`, [`風險 ${risks.length} 項`, `可行性已答 ${answered}／4`]),
    cols: [1, 1],
    rows: [riskH, ksfH],
    blocks: [riskBlock, ...ksfBoxes.map((m) => m.block)],
    ...(ksfBoxes.some((m) => m.truncated) || risks.length > shownRisks.length ? { note: fullNote } : {}),
  };

  return [slide1, slide2, slide3, slide4];
}

// ── 步驟五：疊加效益與分年彙總 ──────────────────────────────────────────────

// 方案太多時，圖上只畫前幾個，其餘併成一根「其他 n 個方案」
function compactSegments(segments, maxPlays) {
  const playSegs = segments.filter((s) => s.kind === 'play');
  if (playSegs.length <= maxPlays) return segments;
  const keep = new Set(playSegs.slice(0, maxPlays - 1));
  const rest = playSegs.filter((s) => !keep.has(s));
  const merged = {
    kind: 'play',
    label: `其他 ${rest.length} 個方案`,
    from: rest[0].from,
    to: rest[rest.length - 1].to,
    value: rest.reduce((s, x) => s + x.value, 0),
  };
  const out = [];
  let placed = false;
  for (const s of segments) {
    if (s.kind !== 'play' || keep.has(s)) out.push(s);
    else if (!placed) {
      out.push(merged);
      placed = true;
    }
  }
  return out;
}

// 瀑布圖各段（套件的 steps）：自然增長 → 各方案 → 綜效 → 疊加效益；合併後的「其他 n 個方案」也在內
export function waterfallSteps(rollup) {
  const segments = compactSegments(waterfallSegments(rollup), DECK.waterfallMaxPlays);
  return segments.map((s) => ({
    label: clampUnits(clean(s.label) || '未命名方案', 12),
    value: s.value,
    kind: s.kind === 'base' ? 'base' : s.kind === 'total' ? 'total' : 'delta',
  }));
}

function rollupSlides({ rollup, hasTarget, plays, totalsTable, years, decimals }) {
  const tag = SECTIONS[4].tag;
  if (!rollup || !(hasTarget || plays.length)) {
    return [{ kind: 'content', title: '疊加效益與目標達成', tag, blocks: [emptyBlock('尚未取得疊加效益', '需要第二堂的目標或至少一個策略方案。')] }];
  }
  const pct = rollup.attainmentPct;
  const gap = Number(rollup.gapAmount) || 0;
  const unmet = pct != null && pct < 100;
  const callout = pct == null
    ? { type: 'callout', title: '提醒', text: '尚未取得第二堂的加速增長目標，無法計算達成率。' }
    : unmet
      ? { type: 'callout', title: '尚未達標，回頭路徑', text: FALLBACK_PATHS.map((x) => `・${x.label}`) }
      : rollup.overshoot
        ? { type: 'callout', title: '提醒', text: '達成率超過 120%，加速增長目標可能訂得偏低。' }
        : { type: 'callout', title: '結論', text: '疊加效益已達加速增長目標。' };
  const waterfall = {
    type: 'waterfall',
    steps: waterfallSteps(rollup),
    ...(hasTarget ? { target: { value: Number(rollup.aspiration) || 0, label: `目標 ${amount(rollup.aspiration)}` } } : {}),
    rowSpan: 2,
  };
  const slides = [{
    kind: 'content',
    title: `疊加效益與目標達成｜${yearLabel(rollup.yearIndex ?? 2)}`,
    tag,
    cols: [5, 2],
    rows: [3, 2],
    blocks: [
      waterfall,
      {
        type: 'facts',
        columns: 1,
        items: [
          { label: '目標', value: hasTarget ? amount(rollup.aspiration) : '尚未設定' },
          { label: plays.length ? '疊加效益' : '疊加效益（尚無方案）', value: amount(rollup.total) },
          { label: '達成率', value: pct == null ? '尚未取得' : attainmentLabel(pct) },
          { label: '差距', value: pct == null ? '—' : gap > 0 ? `尚差 ${amount(gap)}` : `超出 ${amount(-gap)}` },
        ],
      },
      callout,
    ],
    note: '各段為該年度營收，來源為各方案的財務表與專案綜效；數字與「疊加效益」頁相同。',
  }];
  if (plays.length && totalsTable) slides.push(...totalsSlides(totalsTable, years, decimals));
  return slides;
}

function totalsSlides(totalsTable, years, decimals) {
  const all = totalsTable.rows || [];
  const max = DECK.totalsMaxPlays;
  const head = all.slice(0, all.length > max ? max - 1 : max);
  const tail = all.slice(head.length);
  const sumTail = (key) => Array.from({ length: years }, (_, i) => tail.reduce((s, r) => s + (Number(r[key]?.[i]) || 0), 0));
  const row = (label, raw, strong = false) => ({ label, strong, raw: raw || [] });
  const playRows = (key) => [
    ...head.map((r) => row(r.playName, r[key])),
    ...(tail.length ? [row(`其他 ${tail.length} 個方案`, sumTail(key))] : []),
  ];
  const neg = (arr) => (arr || []).map((v) => 0 - (Number(v) || 0));
  const add = (a, b) => Array.from({ length: years }, (_, i) => (Number(a?.[i]) || 0) + (Number(b?.[i]) || 0));
  const { synergyRevenue, synergyCost, totals } = totalsTable;
  const raw = [
    { title: '營收', rows: [...playRows('revenue'), row('收入綜效', synergyRevenue), row('總計', totals.revenue, true)] },
    { title: '成本', rows: [...playRows('cost'), row('成本綜效（節省）', neg(synergyCost)), row('總計', totals.cost, true)] },
    { title: '利潤（EBIT）', rows: [...playRows('profit'), row('綜效', add(synergyRevenue, synergyCost)), row('總計', totals.profit, true)] },
    { title: '資本支出', rows: [...playRows('capex'), row('總計', totals.capex, true)] },
  ];
  // 四張表共用同一個欄寬與數字寫法（對齊、好比較）。先試兩欄並排（每張表寬 556）；
  // 完整數字放不下就改成每頁一張、用滿 1136 寬（仍不縮寫）；連這樣都放不下才縮寫並註記單位。
  const allRows = raw.flatMap((t) => t.rows);
  const common = { years, gap: 34, labelPad: 34, decimals };
  let fit = fitNumberRows(allRows, { ...common, available: 556, minLabel: 110, minCol: years <= 3 ? 96 : 82 });
  let wide = false;
  if (fit.unit || fit.overflow) {
    // 兩欄並排放不下：每頁一張表、用滿全寬，仍先試完整數字，再試縮寫
    wide = true;
    fit = fitNumberRows(allRows, { ...common, available: DECK.bodyWidth, minLabel: 240, minCol: 110 });
  }
  let cursor = 0;
  const tables = raw.map((t) => {
    const rows = fit.rows.slice(cursor, cursor + t.rows.length);
    cursor += t.rows.length;
    return {
      type: 'table',
      dense: true,
      totalRow: true,
      columns: [
        { label: t.title, width: fit.labelWidth },
        ...yearLabelList(years).map((label) => ({ label, width: fit.yearCol, align: 'right' })),
      ],
      rows: rows.map((r) => [{ text: r.label, bold: r.strong }, ...r.values.map((v) => ({ text: v, bold: r.strong }))]),
    };
  });
  const tag = SECTIONS[4].tag;
  const note = `成本綜效是省下的成本，在成本表以負數列示；總計＝各列加總。${fit.unit ? `數字單位：${fit.unit}。` : ''}`;
  if (wide) {
    return tables.map((t, i) => ({ kind: 'content', title: `分年彙總：${raw[i].title}`, tag, blocks: [t], note }));
  }
  // 每張表最多 5 列（含總計）時四張並成 2×2 一頁放得下；列數更多就拆成兩頁（營收與成本｜利潤與資本支出）
  if (Math.max(...tables.map((t) => t.rows.length)) <= 5) {
    return [{ kind: 'content', title: '分年彙總：營收、成本、利潤與資本支出', tag, cols: [1, 1], rows: [1, 1], blocks: tables, note }];
  }
  return [
    { kind: 'content', title: '分年彙總：營收與成本', tag, cols: [1, 1], blocks: [tables[0], tables[1]], note },
    { kind: 'content', title: '分年彙總：利潤與資本支出', tag, cols: [1, 1], blocks: [tables[2], tables[3]], note },
  ];
}

// ── 附錄：共識與假設 ────────────────────────────────────────────────────────

function consensusSlides(project) {
  const c = project?.consensus || {};
  const tag = SECTIONS[5].tag;
  const answers = SANITY_QUESTIONS.map((q, i) => ({ q, a: c.sanity?.[i] || {} }));
  const columns = [
    { label: '定位衝擊問題', width: 440 },
    { label: '評估', width: 110 },
    { label: '說明', width: 586 },
  ];
  const pages = paginateTable(columns, answers.map(({ q, a }) => [
    q,
    { text: IMPACT_LABEL[a.impact] || '未答', tone: IMPACT_TONE[a.impact] || 'muted', bold: Boolean(IMPACT_LABEL[a.impact]) },
    a.note || '—',
  ]), { maxHeight: 300 });
  const bad = answers.filter(({ a }) => a.impact === 'negative' || a.impact === 'severe').length;
  const unanswered = answers.filter(({ a }) => !IMPACT_LABEL[a.impact]).length;
  const sanity = {
    kind: 'content',
    title: 'Sanity Check：定位衝擊',
    tag,
    rows: [320, 110],
    blocks: [
      tableBlock(columns, pages[0]),
      {
        type: 'callout',
        title: '判讀',
        text: unanswered === answers.length
          ? '七題尚未作答。'
          : `${bad > 0 ? `有 ${bad} 題為負面或高度負面，請在共識前逐一說明因應。` : '目前沒有負面衝擊。'}${unanswered ? `尚有 ${unanswered} 題未答。` : ''}`,
      },
    ],
  };
  const listBlock = (title, items) => {
    const r = listLines(items || [], { width: 330, fontSize: 16, maxLines: 9 });
    return r.empty ? emptyBlock(title, '尚未填寫') : { type: 'text', title, bullets: true, lines: r.lines };
  };
  const www = {
    kind: 'content',
    title: 'WHY／WHAT／HOW',
    tag,
    cols: [1, 1, 1],
    blocks: [listBlock('WHY｜為什麼做', c.why), listBlock('WHAT｜做什麼', c.what), listBlock('HOW｜怎麼做', c.how)],
  };
  return [sanity, www];
}

function assumptionSlides(assumptions) {
  const columns = [
    { label: '#', width: 56 },
    { label: '假設內容', width: 520, maxLines: 2 },
    { label: '對象', width: 240, maxLines: 2 },
    { label: '來源', width: 120 },
    { label: '信心', width: 80 },
    { label: '狀態', width: 120 },
  ];
  const rows = assumptions.map((a, i) => [
    i + 1,
    a.text,
    a.target?.label || '—',
    a.source || '—',
    CONFIDENCE_LABEL[a.confidence] || '—',
    ASSUMPTION_STATUS[a.status] || '—',
  ]);
  const slides = tableSlides({
    sectionIndex: 5, title: '假設清單', columns, rows,
    emptyTitle: '尚未建立假設', emptyHint: '假設庫沒有內容；可在各頁的「假設」抽屜新增。',
  });
  return rows.length ? slides.map((s) => ({ ...s, note: `共 ${assumptions.length} 則假設` })) : slides;
}

// ── 進入點 ──────────────────────────────────────────────────────────────────

// 回傳 @growthmap/deck 的 Deck 規格。骨架固定：封面 → 目錄 → 摘要 → 六章（章節頁＋內容）→ 結尾。
// 沒有資料的段落以「尚未填寫」的佔位頁呈現（不出 NaN／undefined）。
export function buildDeckSlides({
  project,
  opportunities = [],
  plays = [],
  assumptions = [],
  rollup,
  totalsTable,
  checkRun,
  years = 3,
  taxRate = 0.2,
  versionLabel = '草稿',
  generatedAt = Date.now(),
} = {}) {
  const hasTarget = Boolean(project?.targetSnapshot);
  const projectName = clean(project?.name) || '未命名專案';
  // 與 P-05 的排序表用同一個篩選與排序（P05Matrix.jsx 的 scored／sorted）：
  // 名次＝排序表名次＝矩陣泡泡內的數字，三處必須是同一份清單
  const sorted = opportunities
    .filter((o) => o.lastAggregate?.axes && !o.excluded?.flag)
    .sort((a, b) => (b.lastAggregate?.total || 0) - (a.lastAggregate?.total || 0));
  const rankOf = Object.fromEntries(sorted.map((o, i) => [o.id, i + 1]));
  const dividers = project?.matrixDividers || defaultDividers(sorted.map((o) => o.lastAggregate.axes));
  const shortlist = opportunities.filter((o) => o.shortlist?.included);
  const name = clampUnits(projectName, 36);
  const decimals = deckDecimals(plays, totalsTable, taxRate);

  const slides = [
    { kind: 'cover', hero: 'EVALUATE', title: '評估策略', subtitle: name, kicker: '商周百億 CEO 工作坊｜成長藍圖實作平台', date: `${dateLabel(generatedAt)}｜${versionLabel}` },
    { kind: 'agenda', items: SECTIONS.map((s) => s.title) },
    summarySlide({ project, opportunities, plays, rollup, checkRun, scoredCount: sorted.length, shortlist }),
  ];

  slides.push(sectionSlide(0, opportunities.length ? `步驟一｜承接第三堂交付，共 ${opportunities.length} 個機會點` : '步驟一｜尚未承接長清單'));
  slides.push(...longlistSlides(opportunities));

  slides.push(sectionSlide(1, sorted.length ? `步驟二｜${sorted.length} 個機會完成評分，短名單 ${shortlist.length} 個` : '步驟二｜尚未完成評分'));
  if (sorted.length) slides.push(...scoringSlides(sorted, dividers), matrixSlide(sorted, rankOf, dividers));
  else slides.push(...scoringSlides([], dividers));

  slides.push(sectionSlide(2, plays.length ? `步驟三｜機會點整合／延伸為 ${plays.length} 個策略方案` : '步驟三｜尚未編組策略方案'));
  slides.push(...playsOverviewSlides(plays, opportunities, rollup));

  slides.push(sectionSlide(3, plays.length ? '步驟四｜各方案的商業模式、市場評估、財務與風險' : '步驟四｜尚未建立商業計劃'));
  if (plays.length) plays.forEach((p, i) => slides.push(...playSlides(p, i + 1, plays.length, { plays, years, taxRate, decimals })));
  else {
    slides.push({
      kind: 'content', title: '各策略方案高階商業計劃', tag: SECTIONS[3].tag,
      blocks: [emptyBlock('尚未建立商業計劃', '請先建立策略方案，再填寫三模板與財務預估。')],
    });
  }

  slides.push(sectionSlide(4, !plays.length ? '步驟五｜尚無策略方案，目前只有自然增長' : rollup?.attainmentPct == null ? '步驟五｜尚未取得加速增長目標' : `步驟五｜疊加效益達成率 ${attainmentLabel(rollup.attainmentPct)}`));
  slides.push(...rollupSlides({ rollup, hasTarget, plays, totalsTable, years, decimals }));

  slides.push(sectionSlide(5, 'Sanity Check、WHY／WHAT／HOW 與假設清單'));
  slides.push(...consensusSlides(project));
  slides.push(...assumptionSlides(assumptions));

  slides.push({ kind: 'closing', hero: 'THANK YOU', title: '謝謝聆聽', subtitle: `${name}｜${versionLabel}` });

  const base = `${projectName}_${versionLabel}`;
  return {
    meta: { unit: DECK_UNIT, fileBase: `評估策略簡報_${base}` },
    slides,
  };
}
