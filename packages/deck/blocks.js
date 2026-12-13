// 區塊建構：每個區塊 build(block, rect, { scale, keep }) → 一個絕對定位、帶 data-fit 的根元素。
// - rect＝區塊在投影片上的格子（slide 座標）；內部子元素用相對於根元素的座標。
// - scale：縮字倍率（1 → 0.7），各字級有下限（THEME.MIN_FONT）。
// - keep：最多保留幾個「可截斷項目」（cards 的卡片、table 的資料列、panel／text／callout 的行）；
//   少於總數時尾端補一行「…另 n 項」。units(block) 回傳可截斷項目的總數（0＝不可截斷，只縮字）。
// 新增區塊類型＝在這裡多寫一個 build 函式並登記到 BLOCKS。
import { THEME, COLORS as C } from './theme.js';
import { abs, h, safeLetterSpacing, shape, txt, poly } from './dom.js';
import { clampText, makeNumberFormatter, measureTextWidth, niceScale, textUnits } from './text.js';
import { barRowLabelFontSize, labelFontSize, tableColumnWidths } from './layout.js';
import { blockRoot, bulletRow, flow, fsz, moreLabel, slot, toLines } from './block-utils.js';
import { EXTRA_BLOCKS } from './blocks-extra.js';

const { FONTS, MIN_FONT, TONES } = THEME;

// ───────────────────────── cards（六角編號卡） ─────────────────────────
function buildCards(b, rect, { scale, keep }) {
  const items = b.items || [];
  const n = items.length;
  const root = blockRoot(rect);
  const shown = Math.min(keep, n);
  const more = shown < n;
  const slots = shown + (more ? 1 : 0);
  if (slots === 0) return root;
  const cols = b.columns || (n >= 7 ? 3 : n >= 4 ? 2 : 1);
  const rows = Math.ceil(slots / cols);
  const gapX = 32;
  const colW = Math.floor((rect.w - gapX * (cols - 1)) / cols);
  const rowH = Math.min(240, Math.floor(rect.h / rows));
  const top = Math.floor((rect.h - rowH * rows) / 2);
  const hex = Math.max(48, Math.min(104, rowH - 24));
  const textX = hex + 28;
  const textW = colW - textX;
  const tfs = fsz(23, scale, 16);
  const tlh = Math.round(tfs * 1.48);
  const bfs = fsz(16, scale, MIN_FONT.body);
  const blh = Math.round(bfs * 1.75);
  const nfs = Math.round(hex * 0.385);
  const nlh = Math.round(hex * 0.54);

  for (let i = 0; i < slots; i += 1) {
    const c = i % cols;
    const r = Math.floor(i / cols);
    const s = slot(c * (colW + gapX), top + r * rowH, colW, rowH);
    if (i < shown) {
      const it = items[i];
      const fill = (c + r) % 2 === 0 ? C.blue300 : C.blue600;
      s.append(poly(0, 0, hex, hex, '50,3 91,26.5 91,73.5 50,97 9,73.5 9,26.5', fill));
      s.append(txt({ x: 0, y: Math.round((hex - nlh) / 2), w: hex, h: nlh }, {
        fontFamily: FONTS.latin, fontSize: nfs, lineHeight: nlh, color: '#FFFFFF', textAlign: 'center',
      }, String(i + 1).padStart(2, '0')));
      s.append(txt({ x: textX, y: 2, w: textW, h: tlh }, {
        fontSize: tfs, lineHeight: tlh, fontWeight: 700, color: C.ink,
      }, String(it.title ?? ''), { fitMin: 16 }));
      const paras = toLines(it.body).map((p, pi) => txt(null, {
        fontSize: bfs, lineHeight: blh, color: C.text, marginTop: pi ? 4 : 0,
      }, p));
      if (paras.length) s.append(flow(textX, 2 + tlh + 8, textW, ...paras));
    } else {
      s.append(txt({ x: textX, y: 2, w: textW, h: tlh }, {
        fontSize: fsz(16, scale, MIN_FONT.body), lineHeight: tlh, color: C.muted,
      }, moreLabel(n - shown, '張')));
    }
    root.append(s);
  }
  return root;
}

// ───────────────────────── kpis ─────────────────────────
const KPI_TONES = {
  primary: { value: C.blue600, bar: C.blue600 },
  dark: { value: C.navy, bar: C.navy },
  muted: { value: C.muted, bar: '#9AA5B4' },
  warn: { value: C.amber, bar: C.amber },
};

function buildKpis(b, rect, { scale }) {
  const items = b.items || [];
  const n = items.length;
  const root = blockRoot(rect);
  if (!n) return root;
  const gap = 24;
  const per = Math.min(n, 4);
  const rowsN = Math.ceil(n / per);
  const w = Math.floor((rect.w - gap * (per - 1)) / per);
  const vfs = fsz(42, scale, 22);
  const vlh = Math.round(vfs * 1.33);
  const lfs = fsz(15, scale, MIN_FONT.body);
  const llh = Math.round(lfs * 1.6);
  const nfs = fsz(13, scale, MIN_FONT.table);
  const nlh = Math.round(nfs * 1.55);
  const innerW = w - 36;
  // 標籤最多 3 行、備註最多 2 行（以估算的每行字數截斷）；實際行數由瀏覽器決定，放不下會再縮字
  const clampBy = (text, fs, maxLines) => clampText(text, Math.max(1, Math.floor(innerW / fs)) * maxLines - (maxLines > 1 ? 0.5 : 0));
  const labels = items.map((it) => clampBy(String(it.label ?? ''), lfs, 3));
  const notes = items.map((it) => (it.note ? clampBy(String(it.note), nfs, 2) : ''));
  const linesOf = (text, fs) => Math.max(1, Math.ceil((textUnits(text) * fs) / innerW));
  const need = items.map((it, i) => (
    5 + 12 + vlh + 4 + linesOf(labels[i], lfs) * llh + (notes[i] ? linesOf(notes[i], nfs) * nlh + 2 : 0) + 12
  ));
  const avail = Math.floor((rect.h - gap * (rowsN - 1)) / rowsN);
  const cardH = Math.min(Math.max(96, ...need), avail);

  items.forEach((it, i) => {
    const tone = KPI_TONES[it.tone] || KPI_TONES.primary;
    const x = (i % per) * (w + gap);
    const y = Math.floor(i / per) * (cardH + gap);
    const card = slot(x, y, w, cardH);
    card.append(shape(0, 0, w, 5, { background: tone.bar }));
    card.append(shape(0, 5, w, cardH - 5, { background: C.panel }));
    card.append(txt({ x: 18, y: 17, w: innerW, h: vlh }, {
      fontFamily: FONTS.latin, fontSize: vfs, lineHeight: vlh, fontWeight: 600, color: tone.value,
    }, String(it.value ?? ''), { fitMin: 18 }));
    const kids = [txt(null, { fontSize: lfs, lineHeight: llh, color: C.muted }, labels[i])];
    if (notes[i]) kids.push(txt(null, { fontSize: nfs, lineHeight: nlh, color: C.muted, marginTop: 2 }, notes[i]));
    card.append(flow(18, 17 + vlh + 4, innerW, ...kids));
    root.append(card);
  });
  return root;
}

// ───────────────────────── table ─────────────────────────
const NUMERIC_RE = /^[\d\s.,+\-−%:()/]+$/;
const CELL_TONES = { muted: C.muted, warn: C.amber, primary: C.blue600 };

function cellSpec(raw) {
  if (raw == null) return { text: '' };
  if (typeof raw === 'object') return { text: String(raw.text ?? ''), bold: raw.bold, tone: raw.tone };
  return { text: String(raw) };
}

function buildTable(b, rect, { scale, keep }) {
  const columns = b.columns || [];
  const rowsAll = b.rows || [];
  const root = blockRoot(rect);
  if (!columns.length) return root;
  const widths = tableColumnWidths(columns, rowsAll, rect.w);
  const dense = Boolean(b.dense);
  const fs = fsz(dense ? 14 : 16, scale, MIN_FONT.table);
  const lh = Math.round(fs * 1.5);
  const rowMin = Math.max(lh + 8, Math.round((dense ? 36 : 52) * scale));
  const hdrMin = Math.max(lh + 8, Math.round((dense ? 34 : 46) * scale));
  const padX = Math.max(8, Math.round(16 * scale));
  const hasTotal = Boolean(b.totalRow) && rowsAll.length > 0;
  const dataRows = hasTotal ? rowsAll.slice(0, -1) : rowsAll;
  const totalRow = hasTotal ? rowsAll[rowsAll.length - 1] : null;
  const shown = Math.min(keep, dataRows.length);

  const mkCell = (wpx, text, o) => {
    const align = o.align || 'left';
    const padY = Math.max(2, Math.floor((o.minH - lh) / 2));
    const el = abs('cell', 0, 0, wpx, null, {
      position: 'relative', left: null, top: null,
      flex: `0 0 ${wpx}px`,
      minHeight: o.minH,
      paddingLeft: padX, paddingRight: padX, paddingTop: padY, paddingBottom: padY,
      fontSize: fs, lineHeight: lh,
      fontWeight: o.bold ? 700 : 400,
      color: o.color,
      textAlign: align,
      fontFamily: align === 'right' && NUMERIC_RE.test(text) ? FONTS.latin : null,
      letterSpacing: o.header ? safeLetterSpacing(text, 1) : null,
      whiteSpace: 'normal',
      overflowWrap: 'anywhere',
    }, text);
    return el;
  };
  const mkRow = (cells, style) => {
    const row = h('div', { display: 'flex', alignItems: 'stretch', width: rect.w, ...style }, ...cells);
    row.dataset.dk = 'row';
    return row;
  };

  const table = abs('table', 0, 0, rect.w, null, {});
  // 表頭
  table.append(mkRow(columns.map((col, ci) => mkCell(widths[ci], String(col.label ?? ''), {
    align: col.align, bold: true, color: '#FFFFFF', minH: hdrMin, header: true,
  })), { background: C.blue600 }));
  // 資料列
  const addDataRow = (r, ri, isTotal) => {
    const cells = columns.map((col, ci) => {
      const spec = cellSpec(r[ci]);
      const bold = isTotal || spec.bold || ci === 0;
      const color = spec.tone ? CELL_TONES[spec.tone] : isTotal ? C.navy : ci === 0 ? C.ink : C.text;
      return mkCell(widths[ci], spec.text, { align: col.align, bold, color, minH: rowMin - (isTotal ? 3 : 1) });
    });
    const style = isTotal
      ? { background: C.blue100, borderTop: `2px solid ${C.blue600}`, borderBottom: `1px solid ${C.line}` }
      : { background: ri % 2 ? C.panel : '#FFFFFF', borderBottom: `1px solid ${C.line}` };
    table.append(mkRow(cells, style));
  };
  dataRows.slice(0, shown).forEach((r, ri) => addDataRow(r, ri, false));
  if (shown < dataRows.length) {
    table.append(mkRow([mkCell(rect.w, moreLabel(dataRows.length - shown, '列'), { bold: false, color: C.muted, minH: rowMin - 1 })], { borderBottom: `1px solid ${C.line}` }));
  }
  if (totalRow) addDataRow(totalRow, 0, true);
  root.append(table);
  return root;
}

// ───────────────────────── bars ─────────────────────────
const SERIES_ORDER = ['primary', 'dark', 'light', 'charcoal'];
const seriesColor = (s, i) => TONES[s?.tone || SERIES_ORDER[i % SERIES_ORDER.length]] || C.blue600;

function buildBars(b, rect, { scale }) {
  const root = blockRoot(rect);
  const cats = b.categories || [];
  const series = b.series || [];
  const n = cats.length;
  const m = series.length;
  if (!n || !m) return root;
  const W = rect.w;
  const H = rect.h;
  const horizontal = b.orientation === 'horizontal';
  const fmt = b.axisFormat === 'percent' ? 'percent' : 'number';
  const all = series.flatMap((s) => s.values || []);
  const dataMax = Math.max(0, ...all);
  const dataMin = Math.min(0, ...all);
  const forced = Number.isFinite(b.max) && b.max >= dataMax ? b.max : undefined;
  const sc = niceScale(dataMin, dataMax, 4, forced, all.every(Number.isInteger) && (forced === undefined || Number.isInteger(forced)));
  const span = sc.max - sc.min || 1;
  const catFs = fsz(14, scale, MIN_FONT.chart);
  const catLh = Math.round(catFs * 1.4);
  const tickFs = fsz(13, scale, MIN_FONT.chart);
  const valFs = fsz(16, scale, MIN_FONT.chart);
  const valLh = Math.round(valFs * 1.5);
  const legend = m > 1 && series.some((s) => s.name);
  const legendH = legend ? 30 : 0;
  // compactAxis:false → 刻度與長條上的預設數字一律寫完整數字＋千分位（資料單位已是「億」時避免再被縮成「萬／億」）；
  // axisUnit 只加在座標軸刻度後面。兩者都沒給時與舊版輸出完全相同。
  // 預設（縮寫）時，同一張圖的刻度與長條上的數字共用同一個單位（見 makeNumberFormatter）。
  const numText = makeNumberFormatter([...sc.ticks, ...all], { format: fmt, compact: b.compactAxis !== false, ticks: sc.ticks });
  const unitText = typeof b.axisUnit === 'string' ? b.axisUnit : '';
  const tickLabels = sc.ticks.map((v) => `${numText.tick(v)}${unitText}`);
  const valueText = (si, ci) => String(b.valueLabels?.[si]?.[ci] ?? numText(series[si].values[ci]));
  const colorOf = (si, ci, v) => {
    if (b.highlight === ci && m === 1) return C.navy;
    if (v < 0 && series[si].tone == null) return C.charcoal;
    return seriesColor(series[si], si);
  };

  if (legend) {
    let lx = 0;
    series.forEach((s, si) => {
      if (!s.name) return;
      const tw = Math.ceil(textUnits(s.name) * 14) + 8;
      root.append(shape(lx, 8, 12, 12, { background: seriesColor(s, si), borderRadius: 2 }));
      root.append(txt({ x: lx + 18, y: 2, w: tw, h: 24 }, { fontSize: 14, lineHeight: 24, color: C.text }, s.name, { fitMin: 12 }));
      lx += 18 + tw + 20;
    });
  }

  if (!horizontal) {
    const axisW = Math.max(36, Math.ceil(Math.max(...tickLabels.map(textUnits)) * tickFs) + 10);
    const px0 = axisW + 14;
    const plotW = W - px0 - 4;
    const slotW = plotW / n;
    const maxCat = Math.max(...cats.map(textUnits));
    const perLine = Math.max(1, Math.floor((slotW - 6) / catFs));
    const catLines = Math.min(3, Math.max(1, Math.ceil(maxCat / perLine)));
    const labelH = catLines * catLh + 10;
    const hasNeg = all.some((v) => v < 0);
    const negPad = hasNeg ? valLh + 4 : 0; // 負值的數值標籤畫在長條下方，要留在類別名上面
    const yTop = legendH + valLh + 8;
    const yBase = H - labelH - 2 - negPad;
    const hMax = Math.max(40, yBase - yTop);
    const yOf = (v) => yTop + ((sc.max - v) / span) * hMax;

    sc.ticks.forEach((t, ti) => {
      const y = Math.round(yOf(t));
      root.append(shape(px0 - 12, y, plotW + 12, 1, { background: t === 0 ? '#8C96A3' : C.line }));
      root.append(txt({ x: 0, y: y - 10, w: axisW, h: 20 }, {
        fontFamily: FONTS.latin, fontSize: tickFs, lineHeight: 20, color: C.muted, textAlign: 'right',
      }, tickLabels[ti], { fitMin: 10 }));
    });
    // 數值標籤字級整張圖一致：最寬的標籤放不進自己的標籤框（寬度＝長條寬＋4，單數列最多放寬 40）就整張縮小，下限 10
    const barW0 = Math.floor(Math.min(64, (Math.min(slotW * 0.66, m * 72 + (m - 1) * 4) - (m - 1) * 4) / m));
    const lw0 = m === 1 ? Math.min(Math.floor(slotW - 4), barW0 + 40) : barW0 + 4;
    const maxValW = Math.max(0, ...series.flatMap((s, si) => s.values.map((_, ci) => measureTextWidth(valueText(si, ci), { fontSize: valFs, fontWeight: 600, fontFamily: FONTS.latin }))));
    const valFsV = labelFontSize({ valFs, avail: lw0 - 3, maxWidth: maxValW });
    cats.forEach((cat, ci) => {
      const sx = px0 + ci * slotW;
      const barW = barW0;
      const total = m * barW + (m - 1) * 4;
      const gx = sx + (slotW - total) / 2;
      series.forEach((s, si) => {
        const v = s.values[ci];
        const x = Math.round(gx + si * (barW + 4));
        const y1 = yOf(Math.max(v, 0));
        const y2 = yOf(Math.min(v, 0));
        const bh = Math.max(0, Math.round(y2 - y1));
        if (bh > 0 && barW > 0) {
          root.append(shape(x, Math.round(y1), barW, bh, {
            background: colorOf(si, ci, v), borderRadius: v >= 0 ? '4px 4px 0 0' : '0 0 4px 4px',
          }));
        }
        const lw = m === 1 ? Math.min(Math.floor(slotW - 4), barW + 40) : barW + 4;
        const ly = v >= 0 ? Math.round(y1) - valLh - 4 : Math.round(y2) + 4;
        root.append(txt({ x: Math.round(x + barW / 2 - lw / 2), y: ly, w: lw, h: valLh }, {
          fontFamily: FONTS.latin, fontSize: valFsV, lineHeight: valLh, fontWeight: 600, color: C.ink, textAlign: 'center',
        }, valueText(si, ci), { fitMin: 10 }));
      });
      const cs = slot(Math.round(sx), Math.round(yBase + negPad + 6), Math.round(slotW), labelH);
      cs.append(txt({ x: 2, y: 2, w: Math.round(slotW) - 4, h: null }, {
        fontSize: catFs, lineHeight: catLh, color: C.text, textAlign: 'center',
      }, clampText(cat, perLine * catLines - (catLines > 1 ? 0.5 : 0))));
      root.append(cs);
    });
    return root;
  }

  // 橫向
  const maxCat = Math.max(...cats.map(textUnits));
  const labelW = Math.max(64, Math.min(Math.floor(W * 0.34), Math.ceil(maxCat * catFs) + 12));
  const allVals = series.flatMap((s, si) => s.values.map((_, ci) => valueText(si, ci)));
  const valW = Math.ceil(Math.max(...allVals.map(textUnits)) * valFs) + 16;
  // 負值的標籤畫在長條左端外側：圖形從類別名右邊再多留一個標籤寬度，標籤才不會蓋到類別名
  const negW = all.some((v) => v < 0)
    ? Math.max(...series.flatMap((s, si) => s.values.map((v, ci) => (v < 0 ? Math.ceil(measureTextWidth(valueText(si, ci), { fontSize: valFs, fontWeight: 600, fontFamily: FONTS.latin })) + 10 : 0))))
    : 0;
  const px0 = labelW + 12 + negW;
  const plotW = W - px0 - valW;
  const axisH = 28;
  const plotTop = legendH;
  const plotH = Math.max(40, H - legendH - axisH);
  const rowH = plotH / n;
  const barH0 = Math.max(4, Math.min(36, Math.floor((rowH * 0.7 - (m - 1) * 3) / m)));
  // 多數列且列距太小（同列相鄰長條的標籤會互碰）時，長條多佔一些列高（0.7 → 0.85）
  const barH = m > 1 && barH0 + 3 < Math.ceil(valFs * 1.2) + 1 ? Math.max(barH0, Math.min(36, Math.floor((rowH * 0.85 - (m - 1) * 3) / m))) : barH0;
  const groupH = m * barH + (m - 1) * 3;
  // 多數列且列距太小時，同一列相鄰兩根長條的標籤會上下互碰：字級縮到放得下（放得下就維持原字級）
  const pitchH = barH + 3;
  const valFsH = barRowLabelFontSize({ valFs, pitch: pitchH, seriesCount: m });
  const xOf = (v) => px0 + ((v - sc.min) / span) * plotW;
  // 刻度字比 64px 寬時加寬標籤框（以實際字寬量），不讓刻度字被縮小
  const tickBoxW = Math.max(64, ...tickLabels.map((s) => Math.ceil(measureTextWidth(s, { fontSize: tickFs, fontFamily: FONTS.latin })) + 8));
  sc.ticks.forEach((t, ti) => {
    const x = Math.round(xOf(t));
    root.append(shape(x, plotTop, 1, plotH, { background: t === 0 ? '#8C96A3' : C.line }));
    root.append(txt({ x: x - Math.round(tickBoxW / 2), y: plotTop + plotH + 4, w: tickBoxW, h: 20 }, {
      fontFamily: FONTS.latin, fontSize: tickFs, lineHeight: 20, color: C.muted, textAlign: 'center',
    }, tickLabels[ti], { fitMin: 10 }));
  });
  const perLineH = Math.max(1, Math.floor((labelW - 8) / catFs));
  cats.forEach((cat, ci) => {
    const ry = plotTop + ci * rowH;
    const lines = Math.min(2, Math.max(1, Math.ceil(textUnits(cat) / perLineH)));
    const cs = slot(0, Math.round(ry), labelW, Math.max(1, Math.round(rowH)));
    cs.append(txt({ x: 0, y: Math.max(0, Math.round((rowH - lines * catLh) / 2)), w: labelW, h: null }, {
      fontSize: catFs, lineHeight: catLh, color: C.text, textAlign: 'right',
    }, clampText(cat, perLineH * lines - (lines > 1 ? 0.5 : 0))));
    root.append(cs);
    series.forEach((s, si) => {
      const v = s.values[ci];
      const by = Math.round(ry + (rowH - groupH) / 2 + si * (barH + 3));
      const x1 = xOf(Math.min(v, 0));
      const x2 = xOf(Math.max(v, 0));
      const bw = Math.max(0, Math.round(x2 - x1));
      if (bw > 0) {
        root.append(shape(Math.round(x1), by, bw, barH, {
          background: colorOf(si, ci, v), borderRadius: v >= 0 ? '0 4px 4px 0' : '4px 0 0 4px',
        }));
      }
      const vlh = Math.min(valLh, Math.max(barH, 16));
      const vfs = valFsH;
      const lx = v >= 0 ? Math.round(x2) + 6 : Math.max(0, Math.round(x1) - valW + 2);
      root.append(txt({ x: lx, y: by + Math.round((barH - vlh) / 2), w: valW - 8, h: vlh }, {
        fontFamily: FONTS.latin, fontSize: vfs, lineHeight: vlh, fontWeight: 600, color: C.ink, textAlign: v >= 0 ? 'left' : 'right',
      }, valueText(si, ci), { fitMin: 10 }));
    });
  });
  return root;
}

// ───────────────────────── panel（藍底面板） ─────────────────────────
function buildPanel(b, rect, { scale, keep }) {
  const lines = toLines(b.lines);
  const root = blockRoot(rect);
  root.append(shape(0, 0, rect.w, rect.h, { background: b.tone === 'navy' ? C.navy : C.blue600 }));
  const pad = 28;
  const innerW = rect.w - pad * 2;
  let y = pad;
  if (b.title) {
    const tfs = fsz(22, scale, 16);
    const tlh = Math.round(tfs * 1.55);
    root.append(txt({ x: pad, y, w: innerW, h: tlh }, { fontSize: tfs, lineHeight: tlh, fontWeight: 700, color: '#FFFFFF' }, String(b.title), { fitMin: 16 }));
    y += tlh + 8;
    root.append(shape(pad, y, 40, 3, { background: 'rgba(255,255,255,0.85)' }));
    y += 3 + 18;
  }
  const fs = fsz(16, scale, MIN_FONT.body);
  const lh = Math.round(fs * 1.75);
  const shown = Math.min(keep, lines.length);
  const rows = lines.slice(0, shown).map((t, i) => bulletRow(t, fs, lh, '#FFFFFF', '#FFFFFF', i, 12));
  if (shown < lines.length) rows.push(txt(null, { fontSize: fs, lineHeight: lh, color: '#D4E4F3', marginTop: 12 }, moreLabel(lines.length - shown)));
  if (rows.length) root.append(flow(pad, y, innerW, ...rows));
  return root;
}

// ───────────────────────── callout（左藍條重點框） ─────────────────────────
function buildCallout(b, rect, { scale, keep }) {
  const paras = toLines(b.text);
  const root = blockRoot(rect);
  const inner = h('div', { position: 'absolute', left: 0, top: 0, width: rect.w, paddingLeft: 24 });
  inner.append(shape(0, 0, 6, null, { bottom: 0, background: C.blue600 }));
  if (b.title) {
    const tfs = fsz(20, scale, 15);
    inner.append(txt(null, { fontSize: tfs, lineHeight: Math.round(tfs * 1.6), fontWeight: 700, color: C.ink, marginBottom: 6 }, String(b.title)));
  }
  const fs = fsz(16, scale, MIN_FONT.body);
  const lh = Math.round(fs * 1.75);
  const shown = Math.min(keep, paras.length);
  paras.slice(0, shown).forEach((p, i) => inner.append(txt(null, { fontSize: fs, lineHeight: lh, color: C.text, marginTop: i ? 4 : 0 }, p)));
  if (shown < paras.length) inner.append(txt(null, { fontSize: fs, lineHeight: lh, color: C.muted, marginTop: 4 }, moreLabel(paras.length - shown)));
  root.append(inner);
  return root;
}

// ───────────────────────── text ─────────────────────────
function buildText(b, rect, { scale, keep }) {
  const lines = toLines(b.lines);
  const root = blockRoot(rect);
  const kids = [];
  if (b.title) {
    const tfs = fsz(20, scale, 15);
    kids.push(txt(null, { fontSize: tfs, lineHeight: Math.round(tfs * 1.6), fontWeight: 700, color: C.ink, marginBottom: 8 }, String(b.title)));
  }
  const fs = fsz(16, scale, MIN_FONT.body);
  const lh = Math.round(fs * 1.75);
  const shown = Math.min(keep, lines.length);
  lines.slice(0, shown).forEach((t, i) => {
    kids.push(b.bullets
      ? bulletRow(t, fs, lh, C.text, C.blue600, i, 8, 7)
      : txt(null, { fontSize: fs, lineHeight: lh, color: C.text, marginTop: i ? 8 : 0 }, t));
  });
  if (shown < lines.length) kids.push(txt(null, { fontSize: fs, lineHeight: lh, color: C.muted, marginTop: 8 }, moreLabel(lines.length - shown)));
  root.append(flow(0, 0, rect.w, ...kids));
  return root;
}

/**
 * 表格「放不下」時的第二次機會（掛上 DOM 之後才量得到哪些儲存格換行）：
 * 有儲存格換成多行的列，上下內距從「單行列置中用的內距（約 13px）」收成 lh 的 20%，
 * 讓兩行的列由 75px 變 59px。單行的列不動；只有在原本放不下時才會呼叫，所以放得下的表格輸出不變。
 */
function relaxTable(el) {
  el.querySelectorAll('[data-dk="row"]').forEach((row) => {
    const cells = Array.from(row.children).filter((c) => c.dataset.dk === 'cell');
    if (!cells.length) return;
    const lh = parseFloat(getComputedStyle(cells[0]).lineHeight);
    const wrapped = cells.some((c) => {
      const k = c.offsetWidth ? c.getBoundingClientRect().width / c.offsetWidth : 1;
      const r = document.createRange();
      r.selectNodeContents(c);
      return r.getBoundingClientRect().height / k > lh * 1.5;
    });
    if (!wrapped) return;
    const pad = `${Math.max(2, Math.round(lh * 0.2))}px`;
    cells.forEach((c) => { c.style.paddingTop = pad; c.style.paddingBottom = pad; });
  });
}

export const BLOCKS = {
  cards: { build: buildCards, units: (b) => (b.items || []).length },
  kpis: { build: buildKpis, units: () => 0 },
  table: {
    build: buildTable,
    relax: relaxTable,
    units: (b) => ((b.rows || []).length - (b.totalRow && (b.rows || []).length ? 1 : 0)),
  },
  bars: { build: buildBars, units: () => 0 },
  panel: { build: buildPanel, units: (b) => toLines(b.lines).length },
  callout: { build: buildCallout, units: (b) => toLines(b.text).length },
  text: { build: buildText, units: (b) => toLines(b.lines).length },
  ...EXTRA_BLOCKS,
};
