// 交付簡報（P-14「匯出簡報 PDF」）的組版：把專案資料整理成一張張投影片的描述。
//
// 投影片是固定 1280×720 的畫布，內容放不下不會自動長高——所以文字量在這裡先依版面估算：
// 條列超出行數預算就收尾成「…另 n 項」，表格超出一頁高度就分頁。
// 純函式、不碰 DOM；畫面在 components/pages/P14Deck.jsx，輸出在 @growthmap/pdf 的 captureSlidesToPdf。
// 下方的寬度與行數常數要與 P14Deck.jsx 的版面一致（該檔引用本檔的 SLIDE／DECK）。

import { estimateTextWidth, wrapLabel } from './matrixLayout';
import { defaultDividers, quadrantOf, QUADRANTS } from './matrix';
import { derivePnl } from './finance';
import { waterfallSegments } from './rollup';
import { SANITY_QUESTIONS } from './model';

export const SLIDE = Object.freeze({ width: 1280, height: 720 });

export const DECK = Object.freeze({
  padX: 56,
  bodyTop: 124,
  bodyWidth: 1168,
  bodyHeight: 540,
  // 表格
  tableFont: 14,
  tableLine: 20,
  tableHeader: 34,
  tableCellPadX: 10,
  tableCellPadY: 6,
  // 六宮格（策略方案的模板內容）
  gridGap: 16,
  gridChipsHeight: 40,
  gridBoxPadX: 16,
  gridBullet: 18,
  gridFont: 14,
  gridLine: 21,
  gridBoxLines: 8,
  // 瀑布圖
  waterfallWidth: 744,
  waterfallMaxPlays: 6,
  // 分年彙總表
  totalsMaxPlays: 5,
});

// ── 文字量估算 ──────────────────────────────────────────────────────────────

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
const NUMBER_FORMATS = [amount, wholeAmount, (v) => compactAmount(v, 2), (v) => compactAmount(v, 1), (v) => compactAmount(v, 0)];
// 粗體數字比估算略寬，乘上 1.1 留餘裕
const numberWidth = (text, fontSize) => Math.ceil(estimateTextWidth(text, fontSize) * 1.1);
// 單一數字：用第一個放得下的寫法
const fitAmount = (v, { width, fontSize }) => {
  const texts = NUMBER_FORMATS.map((fmt) => fmt(v));
  return texts.find((text) => numberWidth(text, fontSize) <= width) ?? texts[texts.length - 1];
};

const NUM_FONT = 14;
const NUM_GAP = 14; // 相鄰兩欄數字之間的最小間距

// 分年數字表的欄寬：依最寬的數字決定，至少 minCol；整張表放不下時，整張表一起換成較短的寫法
// （先去小數、再不行改萬／億縮寫），同一張表不會混用兩種退讓方式。
// rows：[{ label, strong, raw: number[] }]；回傳 { yearCol, labelWidth, rows: [{ label, strong, values }] }
export function fitNumberRows(rows, { available, minLabel, years, minCol }) {
  const maxCol = Math.floor((available - minLabel) / years);
  const widest = (fmt) => Math.max(0, ...rows.flatMap((r) => Array.from({ length: years }, (_, i) => numberWidth(fmt(r.raw?.[i]), NUM_FONT)))) + NUM_GAP;
  const fmt = NUMBER_FORMATS.find((f) => widest(f) <= maxCol) ?? NUMBER_FORMATS[NUMBER_FORMATS.length - 1];
  const need = widest(fmt);
  const yearCol = Math.min(Math.max(need, Math.min(minCol, maxCol)), maxCol);
  const labelWidth = available - yearCol * years;
  return {
    yearCol,
    labelWidth,
    rows: rows.map((r) => ({
      label: clampText(r.label, { width: labelWidth, fontSize: NUM_FONT, maxLines: 1 }).text,
      strong: Boolean(r.strong),
      values: Array.from({ length: years }, (_, i) => fmt(r.raw?.[i])),
    })),
  };
}

// 達成率會出現在封面、摘要、疊加效益三張投影片，三處的寬度與字級不同。
// 選一個三處都放得下的寫法，整份簡報才不會同一個數字有兩種寫法。
const ATTAINMENT_SPOTS = [{ width: 200, fontSize: 34 }, { width: 236, fontSize: 38 }, { width: 340, fontSize: 44 }];
const attainmentLabel = (pct) => {
  const texts = [amount(pct), amount(Math.round(Number(pct))), compactAmount(pct, 2), compactAmount(pct, 1), compactAmount(pct, 0)].map((t) => `${t}%`);
  const fitsAll = (text) => ATTAINMENT_SPOTS.every((spot) => numberWidth(text, spot.fontSize) <= spot.width);
  return texts.find(fitsAll) ?? texts[texts.length - 1];
};

const CN_YEAR = ['一', '二', '三', '四', '五'];
const yearLabel = (i) => `第${CN_YEAR[i] || i + 1}年`;
const pad2 = (x) => String(x).padStart(2, '0');
const dateLabel = (ms) => {
  const d = new Date(ms);
  return `${d.getFullYear()}/${pad2(d.getMonth() + 1)}/${pad2(d.getDate())}`;
};

// ── 表格分頁 ────────────────────────────────────────────────────────────────

// rows：每列是儲存格陣列（字串或 { text, tone, strong }）。回傳分頁後的列（每列帶 height）。
export function paginateTable(columns, rows, { maxHeight = DECK.bodyHeight } = {}) {
  const sized = rows.map((cells) => {
    const out = cells.slice(0, columns.length).map((cell, i) => {
      const c = cell && typeof cell === 'object' ? cell : { text: cell };
      const col = columns[i];
      const raw = clean(c.text);
      const fit = clampText(raw || (col.empty ?? '—'), {
        width: col.width - DECK.tableCellPadX * 2, fontSize: DECK.tableFont, maxLines: col.maxLines || 1,
      });
      return { ...c, text: fit.text, lines: Math.max(1, fit.lines) };
    });
    const lines = Math.max(1, ...out.map((c) => c.lines));
    return { cells: out, height: lines * DECK.tableLine + DECK.tableCellPadY * 2 + 1 };
  });
  const room = maxHeight - DECK.tableHeader;
  const pages = [];
  let cur = [];
  let h = 0;
  for (const r of sized) {
    if (cur.length && h + r.height > room) {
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

function tableSlides({ key, kicker, title, columns, rows, note }) {
  // 有附註時表格少用一行高度
  const pages = paginateTable(columns, rows, { maxHeight: DECK.bodyHeight - (note ? 28 : 0) });
  return pages.map((pageRows, i) => ({
    kind: 'table',
    key: `${key}-${i + 1}`,
    kicker,
    title: pages.length > 1 ? `${title}（${i + 1}／${pages.length}）` : title,
    columns,
    rows: pageRows,
    note: note || '',
  }));
}

// ── 各張投影片 ──────────────────────────────────────────────────────────────

const LAMP_LABEL = { pass: '通過', warn: '注意', fail: '未通過' };
const LAMP_TONE = { pass: 'ok', warn: 'warn', fail: 'block' };
const IMPACT_LABEL = { positive: '正面', neutral: '中性', negative: '負面', severe: '高度負面' };
const IMPACT_TONE = { positive: 'ok', neutral: 'idle', negative: 'warn', severe: 'block' };
const ANSWER_LABEL = { yes: '是', partial: '部分', no: '否' };
const CONFIDENCE_LABEL = { high: '高', medium: '中', low: '低' };
const ASSUMPTION_STATUS = { unverified: '未驗證', verifying: '驗證中', verified: '已驗證', refuted: '已推翻' };
const FEASIBILITY_QUESTIONS = [
  ['resources', '所需資源是否存在／可取得？'],
  ['regulation', '是否有重大法規限制？'],
  ['culture', '現有文化與組織是否支持？'],
  ['time', '是否具備足夠時間？'],
];

const oppStatus = (o) => (o.excluded?.flag
  ? { text: '保留池', tone: 'idle' }
  : o.shortlist?.included ? { text: '短名單', tone: 'brand' } : { text: '候選' });

function summarySlide({ project, opportunities, plays, rollup, checkRun, scoredCount, shortlist }) {
  const hasTarget = Boolean(project?.targetSnapshot);
  const pct = rollup?.attainmentPct;
  const gap = Number(rollup?.gapAmount) || 0;
  const big = (v) => fitAmount(v, { width: 236, fontSize: 38 });
  const tiles = [
    { label: '加速增長目標', value: hasTarget ? big(rollup?.aspiration) : '—', note: '第二堂設定的目標' },
    { label: '自然增長', value: hasTarget ? big(rollup?.momentum) : '—', note: '既有業務延續的水位' },
    { label: '疊加效益', value: big(rollup?.total), note: `${yearLabel(rollup?.yearIndex ?? 2)}營收：自然增長＋方案＋綜效` },
    {
      label: '目標達成率',
      value: pct == null ? '—' : attainmentLabel(pct),
      tone: pct == null ? 'idle' : pct >= 100 ? 'ok' : 'block',
      note: pct == null ? '尚未取得加速增長目標' : gap > 0 ? `距目標尚差 ${amount(gap)}` : `超出目標 ${amount(-gap)}`,
    },
  ];
  const funnel = [
    { label: '長清單機會', value: opportunities.length },
    { label: '完成評分', value: scoredCount },
    { label: '短名單', value: shortlist.length },
    { label: '策略方案', value: plays.length },
  ];
  // 方案清單：3 個以內一句話可占兩行；4 個各一行；再多只列前 4 個
  const shownPlays = plays.slice(0, 4);
  const lineLimit = plays.length <= 3 ? 2 : 1;
  return {
    kind: 'summary',
    key: 'summary',
    kicker: '摘要',
    title: '評估結論一覽',
    tiles,
    funnel,
    plays: shownPlays.map((p) => ({
      name: clampText(p.name || '未命名方案', { width: 520, fontSize: 15, maxLines: 1 }).text,
      oneLiner: clampText(p.oneLiner, { width: 510, fontSize: 13, maxLines: lineLimit }).text,
    })),
    playsOmitted: plays.length - shownPlays.length,
    checks: (checkRun?.results || []).slice(0, 6).map((r) => ({
      code: r.code,
      title: clampText(r.title, { width: 360, fontSize: 14, maxLines: 1 }).text,
      lamp: LAMP_LABEL[r.lamp] || '—',
      tone: LAMP_TONE[r.lamp] || 'idle',
    })),
  };
}

function longlistSlides(opportunities) {
  const columns = [
    { label: 'No', width: 56 },
    { label: '增長機會', width: 520, maxLines: 2 },
    { label: '來源工具', width: 340, maxLines: 2 },
    { label: 'TAM', width: 112, align: 'right' },
    { label: '狀態', width: 140 },
  ];
  const rows = opportunities.map((o) => [
    o.no ?? '',
    { text: o.opportunityName, strong: true },
    (o.sourceToolNames || []).join('、'),
    o.tam ? amount(o.tam) : '—',
    oppStatus(o),
  ]);
  return tableSlides({ key: 'longlist', kicker: '步驟一', title: '新增長機會長清單', columns, rows });
}

function scoringSlides(sorted, dividers) {
  const columns = [
    { label: '名次', width: 56 },
    { label: '機會點', width: 392, maxLines: 2 },
    { label: '規模', width: 72, align: 'right' },
    { label: '潛力', width: 72, align: 'right' },
    { label: '路徑', width: 72, align: 'right' },
    { label: '優勢', width: 72, align: 'right' },
    { label: '總分', width: 76, align: 'right' },
    { label: '吸引力 Y', width: 88, align: 'right' },
    { label: '難易度 X', width: 88, align: 'right' },
    { label: '象限', width: 100 },
    { label: '短名單', width: 80, empty: '' },
  ];
  const rows = sorted.map((o, i) => {
    const agg = o.lastAggregate || {};
    return [
      i + 1,
      { text: o.opportunityName, strong: true },
      ...['size', 'potential', 'path', 'rightToWin'].map((k) => agg.perDim?.[k]?.mean ?? '—'),
      { text: agg.total ?? '—', strong: true },
      agg.axes?.y ?? '—',
      agg.axes?.x ?? '—',
      agg.axes ? quadrantOf(agg.axes, dividers).short : '—',
      o.shortlist?.included ? { text: '納入', tone: 'brand' } : '',
    ];
  });
  return tableSlides({
    key: 'scoring',
    kicker: '步驟二',
    title: '四維評估與優先排序',
    columns,
    rows,
    note: '分數為各評分者的平均；象限依矩陣分隔線相對判讀，僅供討論，不自動決定取捨。',
  });
}

function matrixSlide(matrixScored, rankOf, dividers) {
  const counts = Object.fromEntries(Object.keys(QUADRANTS).map((k) => [k, 0]));
  for (const o of matrixScored) counts[quadrantOf(o.lastAggregate.axes, dividers).key] += 1;
  const short = matrixScored
    .filter((o) => o.shortlist?.included)
    .sort((a, b) => rankOf[a.id] - rankOf[b.id]);
  const shown = short.slice(0, short.length > 9 ? 8 : 9);
  return {
    kind: 'matrix',
    key: 'matrix',
    kicker: '步驟二',
    title: '優先排序矩陣',
    scored: matrixScored,
    rankOf,
    dividers,
    quadrants: ['must', 'bigbet', 'quickwin', 'skip'].map((k) => ({ key: k, label: QUADRANTS[k].label, count: counts[k] })),
    shortlist: shown.map((o) => ({
      rank: rankOf[o.id],
      name: clampText(o.opportunityName || '（未命名）', { width: 300, fontSize: 14, maxLines: 1 }).text,
      quadrant: quadrantOf(o.lastAggregate.axes, dividers).short,
    })),
    shortlistTotal: short.length,
    shortlistOmitted: short.length - shown.length,
  };
}

function playsSlides(plays, opportunities, { years, taxRate }) {
  const nameOf = (id) => opportunities.find((o) => o.id === id)?.opportunityName;
  const series = (arr) => Array.from({ length: years }, (_, y) => amount(arr?.[y])).join(' → ');
  const cards = plays.map((p, i) => {
    const t3 = p.templates?.t3?.content || {};
    const fin = p.bizplan?.fin;
    const pnl = fin ? derivePnl(fin, { taxRate }) : null;
    const formation = p.formation === 'extend'
      ? `延伸而成：${clean(p.extendTheme) || '（未填主題）'}`
      : `整合而成：${(p.mergeCriteria || []).join('、') || '（未選判準）'}`;
    return {
      index: i + 1,
      name: clampText(p.name || '未命名方案', { width: 820, fontSize: 20, maxLines: 1 }).text,
      formation: clampText(formation, { width: 1100, fontSize: 13, maxLines: 1 }).text,
      sources: clampText((p.sourceOppIds || []).map(nameOf).filter(Boolean).join('＋') || '—', { width: 1020, fontSize: 14, maxLines: 1 }).text,
      oneLiner: clampText(p.oneLiner, { width: 1100, fontSize: 14, maxLines: 2 }).text,
      finance: clampText(`營收 ${series(fin?.pnl?.revenue)}｜EBIT ${series(pnl?.ebit)}`, { width: 1020, fontSize: 14, maxLines: 1 }).text,
      ebitBand: clean(t3.ebitBand) || '—',
      cagrBand: clean(t3.cagrBand) || '—',
    };
  });
  const pages = [];
  for (let i = 0; i < cards.length; i += 3) pages.push(cards.slice(i, i + 3));
  return pages.map((page, i) => ({
    kind: 'plays',
    key: `plays-${i + 1}`,
    kicker: '步驟三',
    title: pages.length > 1 ? `機會點整合／延伸為策略方案（${i + 1}／${pages.length}）` : '機會點整合／延伸為策略方案',
    cards: page,
  }));
}

// 六宮格每格的文字寬度：（內容寬 − 兩個欄距）÷ 3 − 左右內距 − 項目符號
const GRID_TEXT_WIDTH = Math.floor((DECK.bodyWidth - DECK.gridGap * 2) / 3) - DECK.gridBoxPadX * 2 - DECK.gridBullet;
const gridBox = (title, items, { ordered = false } = {}) => ({
  title,
  ordered,
  list: fitList(items, { width: GRID_TEXT_WIDTH, fontSize: DECK.gridFont, maxLines: DECK.gridBoxLines }),
});

// 標籤列：放得下幾個就放幾個（每個標籤內容限一行）
function fitChips(chips, maxWidth = DECK.bodyWidth) {
  const out = [];
  let used = 0;
  for (const chip of chips) {
    const value = clean(chip.value);
    if (!value) continue;
    const fit = clampText(value, { width: 300, fontSize: 13, maxLines: 1 });
    const w = estimateTextWidth(`${chip.label}${fit.text}`, 13) + 13 * 0.6 + 28 + 8;
    if (used + w > maxWidth) break;
    used += w;
    out.push({ label: chip.label, value: fit.text });
  }
  return out;
}

function playSlides(p, index, total, { plays, years, taxRate }) {
  const t1 = p.templates?.t1?.content || {};
  const t2 = p.templates?.t2?.content || {};
  const t3 = p.templates?.t3?.content || {};
  const name = clampText(p.name || '未命名方案', { width: DECK.bodyWidth, fontSize: 28, maxLines: 1 }).text;
  const kicker = (part) => `步驟四｜策略方案 ${index}／${total}・${part}`;

  const model = {
    kind: 'grid',
    key: `play-${index}-model`,
    kicker: kicker('機會洞察與商業模式'),
    title: name,
    chips: fitChips([
      { label: '公司類型', value: t1.companyType },
      { label: '成長維度', value: t1.growthDimension },
      { label: '成長類型', value: (t1.growthType || []).join('、') },
      { label: '成長槓桿', value: t1.growthLever },
      { label: '來源工具', value: (t1.usedToolNames || []).join('、') },
    ]),
    boxes: [
      gridBox('關鍵洞察', t1.insights || []),
      gridBox('理念與方法', [
        { label: '理念', text: joinParas(t2.concept) },
        { label: '方法', text: joinParas(t2.method) },
      ]),
      gridBox('目標客戶', t2.targetCustomers || []),
      gridBox('獨特賣點（USP）', t2.usp || []),
      gridBox('市場進入策略', t2.goToMarket || []),
      gridBox('實施步驟', t2.steps || [], { ordered: true }),
    ],
  };

  const market = {
    kind: 'grid',
    key: `play-${index}-market`,
    kicker: kicker('市場評估與取勝之道'),
    title: name,
    chips: fitChips([
      { label: 'EBIT 利潤率區間', value: t3.ebitBand },
      { label: 'CAGR 區間', value: t3.cagrBand },
    ]),
    boxes: [
      gridBox('市場規模', [
        { label: '現有規模', text: joinParas(t3.currentScale) },
        { label: '成長潛力', text: joinParas(t3.growthPotential) },
      ]),
      gridBox('競爭', [
        { label: '競爭環境', text: joinParas(t3.competitiveEnvironment) },
        { label: '前幾大品牌市佔', text: joinParas(t3.topBrandsShare) },
      ]),
      gridBox('綜效', t3.synergies || []),
      gridBox('達成路徑', [
        ...normalizeItems(t3.requiredInvestment || []).map((it) => ({ label: '必要投資', text: it.text })),
        ...normalizeItems(t3.potentialHurdles || []).map((it) => ({ label: '潛在障礙', text: it.text })),
      ]),
      gridBox('成功因子', t3.successFactors || []),
      gridBox('核心能力', t3.coreCapabilities || []),
    ],
  };

  const fin = p.bizplan?.fin;
  const pnl = fin ? derivePnl(fin, { taxRate }) : null;
  const finRow = (label, raw, strong = false) => ({ label, strong, raw: raw || [] });
  // 財務表可用寬度：左欄 556 − 左右內距 32 − 邊框 2
  const finFit = fitNumberRows([
    finRow('營收', fin?.pnl?.revenue, true),
    finRow('毛利', pnl?.grossProfit),
    finRow('EBIT', pnl?.ebit, true),
    finRow('淨利', pnl?.netIncome),
    finRow('資本支出 CAPEX', fin?.capex),
  ], { available: 522, minLabel: 130, years, minCol: years <= 3 ? 96 : 72 });
  const seq = p.sequencing || {};
  const start = Number(seq.startYear) || 1;
  const end = Math.max(Number(seq.endYear) || start, start);
  const depends = (seq.dependsOn || []).map((id) => plays.find((x) => x.id === id)?.name).filter(Boolean);
  const timing = `${yearLabel(start - 1)}${end > start ? `～${yearLabel(end - 1)}` : ''}${depends.length ? `（須先完成：${depends.join('、')}）` : ''}`;
  const res = p.bizplan?.resources || {};
  const oneLine = (v, width) => clampText(v, { width, fontSize: 14, maxLines: 1 }).text || '—';
  const risks = (p.bizplan?.risks || []).filter((r) => clean(r?.risk));
  const shownRisks = risks.slice(0, risks.length > 4 ? 3 : 4);
  const ksfFit = (items) => fitList(items || [], { width: 228, fontSize: 13, maxLines: 4 });

  const bizplan = {
    kind: 'bizplan',
    key: `play-${index}-bizplan`,
    kicker: kicker('財務預估、風險與可行性'),
    title: name,
    yearLabels: Array.from({ length: years }, (_, i) => yearLabel(i)),
    finRows: finFit.rows,
    yearCol: finFit.yearCol,
    resources: [
      { label: '全職人力（FTE）', value: oneLine(res.fte, 370) },
      { label: '資本', value: oneLine(res.capital, 370) },
      { label: '管理層精力分配', value: oneLine(res.mgmtAttention, 370) },
      { label: '執行時序', value: oneLine(timing, 370) },
    ],
    ksf: { threshold: ksfFit(p.bizplan?.ksf?.threshold), winning: ksfFit(p.bizplan?.ksf?.winning) },
    feasibility: FEASIBILITY_QUESTIONS.map(([key, q]) => {
      const a = p.bizplan?.feasibility?.[key] || {};
      return { q, answer: ANSWER_LABEL[a.answer] || '未答', answered: Boolean(ANSWER_LABEL[a.answer]), note: clampText(a.note, { width: 540, fontSize: 13, maxLines: 1 }).text };
    }),
    risks: shownRisks.map((r) => ({
      risk: clampText(r.risk, { width: 380, fontSize: 14, maxLines: 1 }).text,
      likelihood: clean(r.likelihood) || '—',
      impact: clean(r.impact) || '—',
      mitigation: clampText(r.mitigation, { width: 500, fontSize: 13, maxLines: 1 }).text,
    })),
    risksOmitted: risks.length - shownRisks.length,
  };

  return [model, market, bizplan];
}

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

function waterfallSlide(rollup, hasTarget) {
  const segments = compactSegments(waterfallSegments(rollup), DECK.waterfallMaxPlays);
  const slot = (DECK.waterfallWidth - 112) / segments.length;
  const pct = rollup.attainmentPct;
  const gap = Number(rollup.gapAmount) || 0;
  return {
    kind: 'waterfall',
    key: 'waterfall',
    kicker: '步驟五',
    title: '疊加效益與目標達成',
    yearLabel: yearLabel(rollup.yearIndex ?? 2),
    aspiration: hasTarget ? rollup.aspiration : 0,
    segments: segments.map((s) => ({
      kind: s.kind,
      value: s.value,
      from: s.from,
      to: s.to,
      valueLabel: fitAmount(s.value, { width: slot - 4, fontSize: 14 }),
      labelLines: wrapLabel(s.label, Math.max(48, slot - 8), 12, 2),
      name: clampText(s.label, { width: 230, fontSize: 14, maxLines: 1 }).text,
    })),
    attainment: pct == null ? '—' : attainmentLabel(pct),
    tone: pct == null ? 'idle' : pct >= 100 ? 'ok' : 'block',
    statusLabel: pct == null ? '尚未取得目標' : pct >= 100 ? '已達標' : '未達標',
    targetLabel: hasTarget ? amount(rollup.aspiration) : '—',
    gapLabel: pct == null ? '—' : gap > 0 ? `尚差 ${amount(gap)}` : `超出 ${amount(-gap)}`,
    overshoot: Boolean(rollup.overshoot),
  };
}

function totalsSlide(totalsTable, years) {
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
    { title: '資本支出 CAPEX', rows: [...playRows('capex'), row('總計', totals.capex, true)] },
  ];
  // 四張表共用同一個欄寬與數字寫法（對齊、好比較）。每張表可用寬度：576 − 左右內距 32 − 邊框 2
  const fit = fitNumberRows(raw.flatMap((t) => t.rows), { available: 542, minLabel: 150, years, minCol: years <= 3 ? 96 : 72 });
  let cursor = 0;
  return {
    kind: 'totals',
    key: 'totals',
    kicker: '步驟五',
    title: '分年彙總：營收、成本、利潤與資本支出',
    yearLabels: Array.from({ length: years }, (_, i) => yearLabel(i)),
    yearCol: fit.yearCol,
    tables: raw.map((t) => {
      const rows = fit.rows.slice(cursor, cursor + t.rows.length);
      cursor += t.rows.length;
      return { title: t.title, rows };
    }),
  };
}

function consensusSlide(project) {
  const c = project?.consensus || {};
  const listFit = (items) => fitList(items || [], { width: 440, fontSize: 14, maxLines: 5 });
  return {
    kind: 'consensus',
    key: 'consensus',
    kicker: '附錄',
    title: 'Sanity Check 與 WHY／WHAT／HOW',
    sanity: SANITY_QUESTIONS.map((q, i) => {
      const a = c.sanity?.[i] || {};
      return {
        q,
        impact: IMPACT_LABEL[a.impact] || '未答',
        tone: IMPACT_TONE[a.impact] || 'idle',
        note: clampText(a.note, { width: 570, fontSize: 13, maxLines: 2 }).text,
      };
    }),
    lists: [
      { title: 'WHY｜為什麼做', list: listFit(c.why) },
      { title: 'WHAT｜做什麼', list: listFit(c.what) },
      { title: 'HOW｜怎麼做', list: listFit(c.how) },
    ],
  };
}

function assumptionSlides(assumptions) {
  const columns = [
    { label: '#', width: 48 },
    { label: '假設內容', width: 560, maxLines: 2 },
    { label: '對象', width: 250, maxLines: 2 },
    { label: '來源', width: 110 },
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
  return tableSlides({ key: 'assumptions', kicker: `附錄｜共 ${assumptions.length} 則`, title: '假設清單', columns, rows });
}

// ── 進入點 ──────────────────────────────────────────────────────────────────

// 回傳投影片描述陣列（依 BCG 五步驟排序）。沒有資料的段落不出頁。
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

  const slides = [{
    kind: 'cover',
    key: 'cover',
    projectName: clampText(projectName, { width: 1040, fontSize: 48, maxLines: 2 }).text,
    versionLabel,
    dateLabel: dateLabel(generatedAt),
    target: hasTarget ? {
      aspiration: fitAmount(project.targetSnapshot.aspiration, { width: 200, fontSize: 34 }),
      momentum: fitAmount(project.targetSnapshot.momentum, { width: 200, fontSize: 34 }),
      growthGap: fitAmount(project.targetSnapshot.growthGap, { width: 200, fontSize: 34 }),
    } : null,
    attainment: rollup?.attainmentPct == null ? null : attainmentLabel(rollup.attainmentPct),
  }];

  if (rollup) slides.push(summarySlide({ project, opportunities, plays, rollup, checkRun, scoredCount: sorted.length, shortlist }));
  if (opportunities.length) slides.push(...longlistSlides(opportunities));
  if (sorted.length) slides.push(...scoringSlides(sorted, dividers));
  if (sorted.length) slides.push(matrixSlide(sorted, rankOf, dividers));
  if (plays.length) {
    slides.push(...playsSlides(plays, opportunities, { years, taxRate }));
    plays.forEach((p, i) => slides.push(...playSlides(p, i + 1, plays.length, { plays, years, taxRate })));
  }
  if (rollup && (hasTarget || plays.length)) slides.push(waterfallSlide(rollup, hasTarget));
  if (plays.length && totalsTable) slides.push(totalsSlide(totalsTable, years));
  slides.push(consensusSlide(project));
  if (assumptions.length) slides.push(...assumptionSlides(assumptions));

  const footerName = clampText(projectName, { width: 520, fontSize: 11, maxLines: 1 }).text;
  return slides.map((s, i) => ({ ...s, page: i + 1, total: slides.length, footer: `${footerName}｜${versionLabel}` }));
}
