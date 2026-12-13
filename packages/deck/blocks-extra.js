// 其餘區塊：facts／empty／waterfall／steps／quadrants／pillars／progress／tree／matrix。
// 簽名與 blocks.js 相同：build(block, rect, { scale, keep }) → 帶 data-fit 的根元素；units(block) 是可截斷項目數。
// 所有圖形都是 div／svg 形狀＋文字（PPTX 轉成原生物件），不用圖片、不用圖示字型。
import { THEME, COLORS as C } from './theme.js';
import { hline, poly, shape, txt } from './dom.js';
import { clampText, makeNumberFormatter, measureTextWidth, niceScale, textUnits } from './text.js';
import { dodgePoints, progressLabelLayout, labelFontSize, waterfallModel } from './layout.js';
import { countLeaves, layoutTree, treeDepth } from './tree.js';
import { blockRoot, flow, fsz, moreLabel, slot, toLines } from './block-utils.js';

const { FONTS, MIN_FONT } = THEME;

/** 估算一段文字在寬度 w 內要幾行（保守：寬度打 96 折） */
const estLines = (text, fs, w) => Math.max(1, Math.ceil((textUnits(text) * fs) / Math.max(1, w * 0.96)));
/** 依「行數上限」截斷：每行約 floor(w/fs) 個全形字 */
const clampLinesBy = (text, fs, w, maxLines) => clampText(text, Math.max(1, Math.floor(w / fs)) * maxLines - (maxLines > 1 ? 0.5 : 0));

const FILL = { primary: C.blue600, dark: C.navy, light: C.blue500, charcoal: C.charcoal };

// ───────────────────────── facts（欄位名稱＋內容） ─────────────────────────
function buildFacts(b, rect, { scale, keep }) {
  const items = b.items || [];
  const n = items.length;
  const root = blockRoot(rect);
  if (!n) return root;
  const shown = Math.min(keep, n);
  const more = shown < n;
  const cols = b.columns === 2 ? 2 : 1;
  const gapX = 40;
  const colW = Math.floor((rect.w - gapX * (cols - 1)) / cols);
  const lfs = fsz(13, scale, MIN_FONT.table);
  const llh = Math.round(lfs * 1.5);
  const vfs = fsz(16, scale, MIN_FONT.body);
  const vlh = Math.round(vfs * 1.7);
  const entries = items.slice(0, shown).map((it, i) => {
    const kids = [txt(null, { fontSize: lfs, lineHeight: llh, color: C.muted, letterSpacing: 0.5 }, String(it.label ?? ''))];
    toLines(it.value).forEach((v, vi) => kids.push(txt(null, { fontSize: vfs, lineHeight: vlh, color: C.text, marginTop: vi ? 2 : 1 }, v)));
    return { kids, i };
  });
  if (more) entries.push({ kids: [txt(null, { fontSize: vfs, lineHeight: vlh, color: C.muted }, moreLabel(n - shown))] });
  const per = Math.ceil(entries.length / cols);
  for (let c = 0; c < cols; c += 1) {
    const part = entries.slice(c * per, (c + 1) * per);
    if (!part.length) continue;
    const boxes = part.map((e, k) => {
      const wrap = flow(0, 0, colW, ...e.kids);
      wrap.style.position = 'relative';
      wrap.style.marginTop = k ? '16px' : '0px';
      return wrap;
    });
    root.append(flow(c * (colW + gapX), 0, colW, ...boxes));
  }
  return root;
}

// ───────────────────────── empty（沒有資料的佔位） ─────────────────────────
function buildEmpty(b, rect, { scale }) {
  const root = blockRoot(rect);
  const hint = b.hint ? String(b.hint) : '';
  const fw = Math.min(rect.w, 560);
  const fh = Math.min(rect.h, hint ? 150 : 116);
  const x0 = Math.round((rect.w - fw) / 2);
  const y0 = Math.round((rect.h - fh) / 2);
  root.append(shape(x0, y0, fw, fh, { background: '#F7FAFD', border: '2px dashed #B7C5D6', borderRadius: 14 }));
  const tfs = fsz(20, scale, 15);
  const tlh = Math.round(tfs * 1.5);
  const hfs = fsz(14, scale, MIN_FONT.table);
  const hlh = Math.round(hfs * 1.6);
  const total = tlh + (hint ? 8 + hlh : 0);
  let y = y0 + Math.round((fh - total) / 2);
  root.append(txt({ x: x0 + 16, y, w: fw - 32, h: tlh }, { fontSize: tfs, lineHeight: tlh, fontWeight: 700, color: C.text, textAlign: 'center' }, String(b.title ?? ''), { fitMin: 14 }));
  y += tlh + 8;
  if (hint) root.append(txt({ x: x0 + 16, y, w: fw - 32, h: hlh }, { fontSize: hfs, lineHeight: hlh, color: C.muted, textAlign: 'center' }, hint, { fitMin: 11 }));
  return root;
}

// ───────────────────────── waterfall（瀑布圖） ─────────────────────────
const hasTargetV = (b) => Boolean(b.target) && Number.isFinite(b.target.value);
function buildWaterfall(b, rect, { scale }) {
  const root = blockRoot(rect);
  const steps = b.steps || [];
  const n = steps.length;
  if (!n) return root;
  const W = rect.w;
  const H = rect.h;
  const model = waterfallModel(steps, b.target);
  const intData = steps.every((s) => !Number.isFinite(s.value) || Number.isInteger(s.value)) && (!hasTargetV(b) || Number.isInteger(b.target.value));
  const sc = niceScale(model.min, model.max, 4, undefined, intData);
  const span = sc.max - sc.min || 1;
  const hasTarget = Boolean(b.target) && Number.isFinite(b.target.value);
  const catFs = fsz(13, scale, MIN_FONT.chart);
  const catLh = Math.round(catFs * 1.4);
  const valFs = fsz(15, scale, MIN_FONT.chart);
  const valLh = Math.round(valFs * 1.5);
  const tickFs = fsz(12, scale, 11);
  // 刻度、長條上的數字、目標值共用同一個單位（同一張圖不混用「50,000」與「10 萬」）
  const fmtNum = makeNumberFormatter([...sc.ticks, ...model.bars.map((x) => x.value), ...(hasTarget ? [b.target.value] : [])], { ticks: sc.ticks });
  const axisUnit = typeof b.axisUnit === 'string' ? b.axisUnit : '';
  const tickLabels = sc.ticks.map((v) => `${fmtNum.tick(v)}${axisUnit}`);
  const axisW = Math.max(30, Math.ceil(Math.max(...tickLabels.map(textUnits)) * tickFs) + 10);
  const px0 = axisW + 14;
  const tfs = fsz(13, scale, MIN_FONT.chart);
  const tlh = Math.round(tfs * 1.4);
  const tgtW = hasTarget ? Math.min(150, Math.ceil(textUnits(b.target.label) * tfs) + 14) : 0;
  const tgtLines = hasTarget ? Math.min(2, estLines(String(b.target.label ?? ''), tfs, tgtW - 6)) : 0;
  const plotW = W - px0 - (hasTarget ? tgtW + 8 : 4);
  const slotW = plotW / n;
  const cats = steps.map((s) => String(s.label ?? ''));
  const perLine = Math.max(1, Math.floor((slotW - 4) / catFs));
  const maxCat = Math.max(...cats.map(textUnits));
  const numbered = maxCat > perLine * 2;
  const catLines = numbered ? 1 : Math.min(2, Math.max(1, Math.ceil(maxCat / perLine)));
  const labelH = catLines * catLh + 8;
  const legCols = Math.min(4, Math.max(2, Math.ceil(n / 3)));
  const legRows = Math.ceil(n / legCols);
  const legH = numbered ? legRows * 22 + 8 : 0;
  const hasNeg = model.bars.some((x) => x.value < 0);
  const yTop = valLh + 6;
  const yBase = H - labelH - legH - 2 - (hasNeg ? valLh + 4 : 0);
  const hMax = Math.max(40, yBase - yTop);
  const yOf = (v) => yTop + ((sc.max - v) / span) * hMax;
  const barW = Math.floor(Math.min(58, slotW * 0.62));
  // 同一張圖的數值標籤字級一致：先算每個標籤的寫法，最寬的放不進（槽寬扣 8px 留縫）就整張一起縮小，下限 10
  const labelTexts = steps.map((s, i) => {
    const bar = model.bars[i];
    return s.valueLabel != null ? String(s.valueLabel)
      : bar.kind === 'delta' ? `${bar.value > 0 ? '+' : bar.value < 0 ? '−' : ''}${fmtNum(Math.abs(bar.value))}` : fmtNum(bar.value);
  });
  const maxLabelW = Math.max(0, ...labelTexts.map((s) => measureTextWidth(s, { fontSize: valFs, fontWeight: 600, fontFamily: FONTS.latin })));
  const labelFs = labelFontSize({ valFs, avail: slotW - 8, maxWidth: maxLabelW });

  sc.ticks.forEach((t, ti) => {
    const y = Math.round(yOf(t));
    root.append(shape(px0 - 12, y, plotW + 12, 1, { background: t === 0 ? '#8C96A3' : C.line }));
    root.append(txt({ x: 0, y: y - 10, w: axisW, h: 20 }, {
      fontFamily: FONTS.latin, fontSize: tickFs, lineHeight: 20, color: C.muted, textAlign: 'right',
    }, tickLabels[ti], { fitMin: 10 }));
  });

  const geo = model.bars.map((bar, i) => {
    const sx = px0 + i * slotW;
    const x = Math.round(sx + (slotW - barW) / 2);
    const top = Math.round(yOf(bar.high));
    const bottom = Math.round(yOf(bar.low));
    return { bar, x, top, bottom: Math.max(bottom, top + 2), sx };
  });
  // 連接線先畫（在長條底下）
  geo.forEach((g, i) => {
    if (i === geo.length - 1) return;
    const y = Math.round(yOf(g.bar.end));
    const x1 = g.x + barW;
    const x2 = geo[i + 1].x;
    if (x2 > x1) root.append(shape(x1, y, x2 - x1, 1, { background: '#8C96A3' }));
  });
  geo.forEach((g, i) => {
    const { bar } = g;
    const fill = bar.kind === 'total' ? C.navy : bar.kind === 'base' ? C.charcoal : (bar.value < 0 ? C.amber : C.blue600);
    root.append(shape(g.x, g.top, barW, g.bottom - g.top, { background: fill, borderRadius: 3 }));
    const s = steps[i];
    const vt = labelTexts[i];
    const lw = Math.floor(slotW - 2);
    const below = bar.value < 0;
    const ly = below ? g.bottom + 3 : g.top - valLh - 3;
    root.append(txt({ x: Math.round(g.sx + slotW / 2 - lw / 2), y: ly, w: lw, h: valLh }, {
      fontFamily: FONTS.latin, fontSize: labelFs, lineHeight: valLh, fontWeight: 600, color: C.ink, textAlign: 'center',
    }, vt, { fitMin: 10 }));
    const cs = slot(Math.round(g.sx), yBase + (hasNeg ? valLh + 4 : 0) + 6, Math.round(slotW), labelH);
    cs.append(txt({ x: 2, y: 2, w: Math.round(slotW) - 4, h: null }, {
      fontSize: catFs, lineHeight: catLh, color: C.text, textAlign: 'center', fontFamily: numbered ? FONTS.latin : null,
    }, numbered ? String(i + 1) : clampText(cats[i], perLine * catLines - (catLines > 1 ? 0.5 : 0))));
    root.append(cs);
  });
  if (numbered) {
    const lw = Math.floor(W / legCols);
    cats.forEach((c, i) => {
      const col = i % legCols;
      const row = Math.floor(i / legCols);
      root.append(txt({ x: col * lw, y: H - legH + 4 + row * 22, w: lw - 10, h: 22 }, {
        fontSize: catFs, lineHeight: 22, color: C.text,
      }, `${i + 1}　${c}`, { fitMin: 11 }));
    });
  }
  if (hasTarget) {
    const y = Math.round(yOf(b.target.value));
    root.append(hline(px0 - 12, y - 1, plotW + 12, 2, C.navy, true));
    const label = clampLinesBy(String(b.target.label ?? ''), tfs, tgtW - 6, 2);
    root.append(txt({ x: W - tgtW, y: Math.max(0, y - Math.round((tgtLines * tlh) / 2)), w: tgtW, h: null }, {
      fontSize: tfs, lineHeight: tlh, fontWeight: 700, color: C.navy,
    }, label));
  }
  return root;
}

// ───────────────────────── steps（向右箭頭流程） ─────────────────────────
function buildSteps(b, rect, { scale }) {
  const items = b.items || [];
  const n = items.length;
  const root = blockRoot(rect);
  if (!n) return root;
  const gap = 10;
  const aw = Math.floor((rect.w - gap * (n - 1)) / n);
  const ah = n >= 5 ? 84 : 92;
  const tip = Math.min(30, Math.round(aw * 0.2));
  const tfs = fsz(n >= 5 ? 18 : 20, scale, 15);
  const tlh = Math.round(tfs * 1.4);
  const bfs = fsz(16, scale, MIN_FONT.body);
  const blh = Math.round(bfs * 1.7);
  items.forEach((it, i) => {
    const x = i * (aw + gap);
    const fill = i % 2 === 0 ? C.charcoal : C.blue600;
    root.append(poly(x, 0, aw, ah, `0,0 ${(100 - (tip / aw) * 100).toFixed(2)},0 100,50 ${(100 - (tip / aw) * 100).toFixed(2)},100 0,100`, fill));
    const tw = aw - 16 - tip - 6;
    const title = clampLinesBy(String(it.title ?? ''), tfs, tw, 2);
    const lines = estLines(title, tfs, tw);
    root.append(txt({ x: x + 14, y: Math.round((ah - lines * tlh) / 2), w: tw, h: lines * tlh }, {
      fontSize: tfs, lineHeight: tlh, fontWeight: 700, color: '#FFFFFF',
    }, title));
    if (it.body) {
      const maxLines = Math.max(1, Math.floor((rect.h - ah - 14) / blh));
      root.append(txt({ x: x + 4, y: ah + 14, w: aw - 12, h: null }, {
        fontSize: bfs, lineHeight: blh, color: C.text,
      }, clampLinesBy(String(it.body), bfs, aw - 12, maxLines)));
    }
  });
  return root;
}

// ───────────────────────── quadrants（2×2 實色方塊） ─────────────────────────
function buildQuadrants(b, rect, { scale }) {
  const root = blockRoot(rect);
  const cells = (b.cells || []).slice(0, 4);
  while (cells.length < 4) cells.push({ title: '' });
  const hasY = Array.isArray(b.yLabels);
  const hasX = Array.isArray(b.xLabels);
  const lblFs = 15;
  const leftW = hasY ? Math.min(96, Math.max(...b.yLabels.map((s) => Math.ceil(textUnits(s) * lblFs))) + 14) : 0;
  const botH = hasX ? 30 : 0;
  const gap = 10;
  const x0 = leftW;
  const gw = rect.w - x0;
  const gh = rect.h - botH;
  const cw = Math.floor((gw - gap) / 2);
  const ch = Math.floor((gh - gap) / 2);
  const dflt = ['primary', 'dark', 'light', 'charcoal'];
  const tfs = fsz(20, scale, 15);
  const tlh = Math.round(tfs * 1.4);
  const vfs = fsz(34, scale, 20);
  const vlh = Math.round(vfs * 1.25);
  const lfs = fsz(15, scale, MIN_FONT.body);
  const llh = Math.round(lfs * 1.6);
  const R = b.center ? 46 : 0;
  cells.forEach((c, i) => {
    const col = i % 2;
    const row = Math.floor(i / 2);
    const x = x0 + col * (cw + gap);
    const y = row * (ch + gap);
    root.append(shape(x, y, cw, ch, { background: FILL[c.tone] || FILL[dflt[i]] }));
    const inset = 20;
    const top = y + (row === 0 ? 16 : 16 + (R ? R - 6 : 0));
    const tw = cw - inset * 2 - (R ? 0 : 0);
    let yy = top;
    if (c.title) {
      root.append(txt({ x: x + inset, y: yy, w: tw, h: tlh }, { fontSize: tfs, lineHeight: tlh, fontWeight: 700, color: '#FFFFFF' }, String(c.title), { fitMin: 15 }));
      yy += tlh + 4;
    }
    if (c.value) {
      root.append(txt({ x: x + inset, y: yy, w: tw, h: vlh }, { fontFamily: FONTS.latin, fontSize: vfs, lineHeight: vlh, fontWeight: 600, color: '#FFFFFF' }, String(c.value), { fitMin: 18 }));
      yy += vlh + 4;
    }
    const lines = toLines(c.lines);
    if (lines.length) {
      const room = y + ch - 14 - yy - (row === 0 && R ? R - 6 : 0);
      const maxLines = Math.max(1, Math.floor(room / llh));
      const shown = lines.slice(0, maxLines);
      root.append(flow(x + inset, yy, tw, ...shown.map((t, k) => txt(null, { fontSize: lfs, lineHeight: llh, color: 'rgba(255,255,255,0.94)', marginTop: k ? 2 : 0 }, clampLinesBy(t, lfs, tw, 1)))));
    }
  });
  if (b.center) {
    const cx = x0 + cw + gap / 2;
    const cy = ch + gap / 2;
    root.append(shape(Math.round(cx - R), Math.round(cy - R), R * 2, R * 2, { background: '#FFFFFF', borderRadius: '50%', border: `3px solid ${C.blue100}` }));
    const cfs = 15;
    const clh = 21;
    const ctext = clampLinesBy(String(b.center), cfs, R * 2 - 18, 2);
    const ln = estLines(ctext, cfs, R * 2 - 18);
    root.append(txt({ x: Math.round(cx - R + 9), y: Math.round(cy - (ln * clh) / 2), w: R * 2 - 18, h: ln * clh }, {
      fontSize: cfs, lineHeight: clh, fontWeight: 700, color: C.navy, textAlign: 'center',
    }, ctext));
  }
  if (hasY) {
    b.yLabels.slice(0, 2).forEach((t, i) => {
      const lh = 22;
      root.append(txt({ x: 0, y: Math.round(i * (ch + gap) + (ch - lh) / 2), w: leftW - 10, h: lh }, {
        fontSize: lblFs, lineHeight: lh, fontWeight: 700, color: C.muted, textAlign: 'right',
      }, String(t), { fitMin: 11 }));
    });
  }
  if (hasX) {
    b.xLabels.slice(0, 2).forEach((t, i) => {
      root.append(txt({ x: x0 + i * (cw + gap), y: gh + 4, w: cw, h: 22 }, {
        fontSize: lblFs, lineHeight: 22, fontWeight: 700, color: C.muted, textAlign: 'center',
      }, String(t), { fitMin: 11 }));
    });
  }
  return root;
}

// ───────────────────────── pillars（徽章＋三角＋說明） ─────────────────────────
function buildPillars(b, rect, { scale }) {
  const items = b.items || [];
  const n = items.length;
  const root = blockRoot(rect);
  if (!n) return root;
  const gap = n >= 5 ? 14 : 28;
  const cw = Math.floor((rect.w - gap * (n - 1)) / n);
  const D = Math.min(92, Math.max(56, Math.floor(rect.h * 0.2)), cw - 4);
  const tfs = fsz(21, scale, 16);
  const tlh = Math.round(tfs * 1.4);
  const bfs = fsz(16, scale, MIN_FONT.body);
  const blh = Math.round(bfs * 1.7);
  const triH = 12;
  items.forEach((it, i) => {
    const x = i * (cw + gap);
    const cx = x + Math.round(cw / 2);
    root.append(shape(cx - D / 2, 0, D, D, { background: '#FFFFFF', border: `3px solid ${C.blue600}`, borderRadius: '50%' }));
    const bt = String(it.badge ?? '');
    const bfz = Math.round(D * (textUnits(bt) > 2 ? 0.3 : 0.4));
    root.append(txt({ x: cx - D / 2 + 2, y: Math.round((D - Math.round(bfz * 1.3)) / 2), w: D - 4, h: Math.round(bfz * 1.3) }, {
      fontFamily: FONTS.latin, fontSize: bfz, lineHeight: Math.round(bfz * 1.3), fontWeight: 700, color: C.blue600, textAlign: 'center',
    }, bt, { fitMin: 14 }));
    root.append(poly(cx - 12, D + 8, 24, triH, '0,0 100,0 50,100', C.blue300));
    const ty = D + 8 + triH + 10;
    const title = clampLinesBy(String(it.title ?? ''), tfs, cw - 8, 2);
    const tl = estLines(title, tfs, cw - 8);
    root.append(txt({ x, y: ty, w: cw, h: tl * tlh }, { fontSize: tfs, lineHeight: tlh, fontWeight: 700, color: C.ink, textAlign: 'center' }, title));
    if (it.body) {
      const by = ty + tl * tlh + 8;
      const maxLines = Math.max(1, Math.floor((rect.h - by) / blh));
      root.append(txt({ x: x + 4, y: by, w: cw - 8, h: null }, { fontSize: bfs, lineHeight: blh, color: C.text, textAlign: 'center' }, clampLinesBy(String(it.body), bfs, cw - 8, maxLines)));
    }
  });
  return root;
}

// ───────────────────────── progress（橫向評分條） ─────────────────────────
function buildProgress(b, rect, { scale }) {
  const items = b.items || [];
  const n = items.length;
  const root = blockRoot(rect);
  if (!n) return root;
  let top = 0;
  if (b.title) {
    const tfs = fsz(20, scale, 15);
    const tlh = Math.round(tfs * 1.6);
    root.append(txt({ x: 0, y: 0, w: rect.w, h: tlh }, { fontSize: tfs, lineHeight: tlh, fontWeight: 700, color: C.ink }, String(b.title), { fitMin: 15 }));
    top = tlh + 10;
  }
  const fs = fsz(16, scale, MIN_FONT.body);
  const lh = Math.round(fs * 1.5);
  const pitch = Math.max(lh + 6, Math.min(58, Math.floor((rect.h - top) / n)));
  const barH = Math.max(8, Math.min(18, Math.round(pitch * 0.3)));
  // 各列的「值 / 最大值」共用同一個單位（同一張圖不混用寫法）
  const fmtP = makeNumberFormatter(items.flatMap((it) => [it.value, it.max]));
  const valTexts = items.map((it) => String(it.valueLabel ?? `${fmtP(it.value)} / ${fmtP(it.max)}`));
  const valW = Math.max(56, Math.ceil(Math.max(...valTexts.map(textUnits)) * fs) + 12);
  // 標籤欄寬：依最長標籤決定。標籤都短（舊上限 34% 放得下）時與舊版完全相同；
  // 較長時放寬到最多 45%，還放不下就允許換成兩行（行距收緊到放得進一列），兩行也放不下才縮字／截斷。
  const maxU = Math.max(...items.map((it) => textUnits(it.label)));
  const { labelW, lh2 } = progressLabelLayout({ maxUnits: maxU, fs, width: rect.w, pitch, lh });
  const tx = labelW + 16;
  const tw = Math.max(40, rect.w - tx - valW - 12);
  items.forEach((it, i) => {
    const y = top + i * pitch;
    const labelText = String(it.label ?? '');
    if (lh2 && textUnits(labelText) * fs > labelW - 8) {
      const two = clampLinesBy(labelText, fs, labelW - 8, 2);
      const lines = textUnits(two) * fs > labelW - 8 ? 2 : 1;
      root.append(txt({ x: 0, y: y + Math.round((pitch - lines * lh2) / 2), w: labelW, h: null }, { fontSize: fs, lineHeight: lh2, color: C.text }, two));
    } else {
      root.append(txt({ x: 0, y: y + Math.round((pitch - lh) / 2), w: labelW, h: lh }, { fontSize: fs, lineHeight: lh, color: C.text }, labelText, { fitMin: 12 }));
    }
    const by = y + Math.round((pitch - barH) / 2);
    root.append(shape(tx, by, tw, barH, { background: '#E3EAF2', borderRadius: barH / 2 }));
    const ratio = it.max > 0 ? Math.max(0, Math.min(1, it.value / it.max)) : 0;
    const fw = Math.round(tw * ratio);
    if (fw > 0) root.append(shape(tx, by, Math.max(fw, Math.min(barH, tw)), barH, { background: C.blue600, borderRadius: barH / 2 }));
    root.append(txt({ x: tx + tw + 12, y: y + Math.round((pitch - lh) / 2), w: valW, h: lh }, {
      fontFamily: FONTS.latin, fontSize: fs, lineHeight: lh, fontWeight: 600, color: C.ink,
    }, valTexts[i], { fitMin: 11 }));
  });
  return root;
}

// ───────────────────────── tree（水平樹） ─────────────────────────
function buildTree(b, rect, { scale }) {
  const root = blockRoot(rect);
  if (!b.root) return root;
  const padTop = 7;
  const padRight = 10;
  const L = layoutTree(b.root, { width: rect.w - padRight, height: rect.h - padTop });
  const ink = '#9DB3C8';
  L.edges.forEach(({ parent, children }) => {
    const px = parent.x + parent.w;
    const mx = Math.round(px + L.gapX / 2);
    const cys = children.map((c) => Math.round(c.cy) + padTop);
    const pcy = Math.round(parent.cy) + padTop;
    if (L.gapX < 6) return;
    root.append(shape(px, pcy - 1, mx - px + 1, 2, { background: ink }));
    root.append(shape(mx, Math.min(...cys, pcy) - 1, 2, Math.max(...cys, pcy) - Math.min(...cys, pcy) + 2, { background: ink }));
    children.forEach((c, k) => root.append(shape(mx, cys[k] - 1, c.x - mx, 2, { background: ink })));
  });
  const nfs = Math.max(MIN_FONT.chart, Math.min(18, Math.round(L.nodeH * 0.44 * Math.max(0.85, scale))));
  const nlh = Math.round(nfs * 1.3);
  L.nodes.forEach((nd) => {
    const isRoot = nd.level === 0;
    const leaf = nd.leaf && !isRoot;
    const fill = isRoot ? C.navy : leaf ? '#FFFFFF' : C.blue600;
    const style = { background: fill, borderRadius: 6 };
    if (leaf) style.border = `2px solid ${C.blue600}`;
    const y = nd.y + padTop;
    root.append(shape(nd.x, y, nd.w, nd.h, style));
    const hasBadge = Boolean(nd.node.badge);
    const tw = nd.w - 16 - (hasBadge ? 10 : 0);
    const twoLines = nd.h >= nlh * 2 + 8;
    const label = twoLines ? clampLinesBy(String(nd.node.label ?? ''), nfs, tw, 2) : String(nd.node.label ?? '');
    const ln = twoLines ? estLines(label, nfs, tw) : 1;
    const color = leaf ? C.ink : '#FFFFFF';
    root.append(txt({ x: nd.x + 8, y: y + Math.round((nd.h - ln * nlh) / 2), w: tw, h: ln * nlh }, {
      fontSize: nfs, lineHeight: nlh, fontWeight: isRoot ? 700 : 400, color,
    }, label, twoLines ? {} : { fitMin: 11 }));
    if (hasBadge) {
      const bs = 20;
      const bx = nd.x + nd.w - bs + 8;
      root.append(shape(bx, y - 6, bs, bs, { background: C.amber, borderRadius: '50%' }));
      root.append(txt({ x: bx, y: y - 6, w: bs, h: bs }, { fontSize: 13, lineHeight: bs, fontWeight: 700, color: '#FFFFFF', textAlign: 'center' }, String(nd.node.badge), { fitMin: 9 }));
    }
  });
  if (L.dropped > 0) {
    root._dkWarnings = [{ type: 'trimmed', detail: `tree 節點太多（${countLeaves(b.root)} 片葉、${L.fullDepth} 層），已截掉最深的 ${L.dropped} 層，只顯示 ${L.depth} 層` }];
  }
  return root;
}

// ───────────────────────── matrix（泡泡矩陣＋對照清單） ─────────────────────────
const BUBBLE_FILL = { primary: C.blue600, dark: C.navy, light: C.blue300, charcoal: C.charcoal };
const QUAD_FILL = ['#E8F1FA', '#D6E8F7', '#F1F5F9', '#E8F1FA'];

function buildMatrix(b, rect, { scale, keep }) {
  const root = blockRoot(rect);
  const points = b.points || [];
  const W = rect.w;
  const H = rect.h;
  const axisFs = 14;
  const topH = 26;
  const botH = 28;
  let plotH = Math.max(120, H - topH - botH - 6);
  let plotW = Math.min(plotH * 1.45, Math.floor(W * 0.62));
  const legendW = W - plotW - 28;
  const lx = plotW + 28;
  const px = 0;
  const py = topH;
  const xd = Number.isFinite(b.xDivider) ? Math.min(0.9, Math.max(0.1, b.xDivider)) : 0.5;
  const yd = Number.isFinite(b.yDivider) ? Math.min(0.9, Math.max(0.1, b.yDivider)) : 0.5;
  plotW = Math.floor(plotW);
  plotH = Math.floor(plotH);
  const xdp = Math.round(xd * plotW);
  const ydp = Math.round((1 - yd) * plotH);
  const quads = [
    { x: 0, y: 0, w: xdp, h: ydp }, { x: xdp, y: 0, w: plotW - xdp, h: ydp },
    { x: 0, y: ydp, w: xdp, h: plotH - ydp }, { x: xdp, y: ydp, w: plotW - xdp, h: plotH - ydp },
  ];
  quads.forEach((q, i) => root.append(shape(px + q.x, py + q.y, q.w, q.h, { background: QUAD_FILL[i] })));
  root.append(shape(px + xdp - 1, py, 2, plotH, { background: '#9BB4CC' }));
  root.append(shape(px, py + ydp - 1, plotW, 2, { background: '#9BB4CC' }));
  // 象限名稱（也是泡泡要避開的區域）
  const avoid = [];
  const qfs = 13;
  (b.quadrants || []).slice(0, 4).forEach((name, i) => {
    if (!name) return;
    const q = quads[i];
    const w = Math.min(q.w - 12, Math.ceil(textUnits(name) * qfs) + 10);
    if (w < 24 || q.h < 28) return;
    const alignRight = i % 2 === 1;
    const x = alignRight ? q.x + q.w - 6 - w : q.x + 6;
    const y = i < 2 ? q.y + 6 : q.y + q.h - 6 - 20;
    root.append(txt({ x: px + x, y: py + y, w, h: 20 }, {
      fontSize: qfs, lineHeight: 20, fontWeight: 600, color: C.muted, textAlign: alignRight ? 'right' : 'left',
    }, String(name), { fitMin: 11 }));
    avoid.push({ x: x - 2, y: y - 2, w: w + 4, h: 24 });
  });
  // 軸標示
  root.append(txt({ x: 0, y: 0, w: plotW, h: 22 }, { fontSize: axisFs, lineHeight: 22, fontWeight: 700, color: C.ink }, String(b.yLabel ?? ''), { fitMin: 11 }));
  root.append(txt({ x: 0, y: py + plotH + 6, w: plotW, h: 22 }, { fontSize: axisFs, lineHeight: 22, fontWeight: 700, color: C.ink, textAlign: 'right' }, String(b.xLabel ?? ''), { fitMin: 11 }));
  // 泡泡
  const r = Math.max(11, Math.round(15 * Math.max(0.8, scale)));
  const targets = points.map((p) => ({ x: Math.min(1, Math.max(0, p.x)) * plotW, y: (1 - Math.min(1, Math.max(0, p.y))) * plotH }));
  const placed = dodgePoints(targets, { w: plotW, h: plotH }, r, 2, avoid);
  placed.forEach((pl, i) => {
    const p = points[i];
    const cx = Math.round(px + pl.x);
    const cy = Math.round(py + pl.y);
    root.append(shape(cx - r, cy - r, r * 2, r * 2, { background: BUBBLE_FILL[p.tone] || BUBBLE_FILL.primary, borderRadius: '50%', border: '2px solid #FFFFFF' }));
    const no = String(p.no ?? '');
    const nfs = textUnits(no) > 2 ? 11 : 13;
    root.append(txt({ x: cx - r, y: cy - Math.round(nfs * 0.7), w: r * 2, h: Math.round(nfs * 1.4) }, {
      fontFamily: FONTS.latin, fontSize: nfs, lineHeight: Math.round(nfs * 1.4), fontWeight: 700, color: p.tone === 'light' ? C.navy : '#FFFFFF', textAlign: 'center',
    }, no, { fitMin: 8 }));
  });
  // 對照清單
  let ly = 0;
  if (b.legendTitle) {
    root.append(txt({ x: lx, y: 0, w: legendW, h: 24 }, { fontSize: 16, lineHeight: 24, fontWeight: 700, color: C.ink }, String(b.legendTitle), { fitMin: 12 }));
    ly = 32;
  }
  const rowH = 28;
  const fs = fsz(14, scale, MIN_FONT.table);
  const availRows = Math.max(1, Math.floor((H - ly) / rowH));
  const cols = points.length > availRows ? 2 : 1;
  const capacity = availRows * cols;
  const shown = Math.min(keep, points.length, capacity - (points.length > capacity ? 1 : 0));
  const cw = Math.floor((legendW - (cols - 1) * 16) / cols);
  const noW = 40;
  const entries = points.slice(0, shown).map((p) => ({ no: String(p.no ?? ''), label: String(p.label ?? '') }));
  const more = points.length > shown;
  entries.forEach((e, i) => {
    const col = Math.floor(i / availRows);
    const row = i % availRows;
    const x = lx + col * (cw + 16);
    const y = ly + row * rowH;
    root.append(txt({ x, y, w: noW - 8, h: rowH }, { fontFamily: FONTS.latin, fontSize: fs, lineHeight: rowH, fontWeight: 700, color: C.blue600, textAlign: 'right' }, e.no, { fitMin: 9 }));
    root.append(txt({ x: x + noW, y, w: cw - noW, h: rowH }, { fontSize: fs, lineHeight: rowH, color: C.text }, e.label, { fitMin: 11 }));
  });
  if (more) {
    const i = entries.length;
    const col = Math.floor(i / availRows);
    const row = i % availRows;
    root.append(txt({ x: lx + col * (cw + 16) + noW, y: ly + row * rowH, w: cw - noW, h: rowH }, { fontSize: fs, lineHeight: rowH, color: C.muted }, moreLabel(points.length - shown)));
  }
  if (placed.some((p) => p.failed)) root._dkWarnings = [{ type: 'invalid', detail: 'matrix 有泡泡找不到不重疊的位置（點太多或繪圖區太小）' }];
  return root;
}

export const EXTRA_BLOCKS = {
  facts: { build: buildFacts, units: (b) => (b.items || []).length },
  empty: { build: buildEmpty, units: () => 0 },
  waterfall: { build: buildWaterfall, units: () => 0 },
  steps: { build: buildSteps, units: () => 0 },
  quadrants: { build: buildQuadrants, units: () => 0 },
  pillars: { build: buildPillars, units: () => 0 },
  progress: { build: buildProgress, units: () => 0 },
  tree: { build: buildTree, units: () => 0 },
  matrix: { build: buildMatrix, units: (b) => (b.points || []).length },
};
// treeDepth 讓單元判斷是否分頁；此處 re-export 以免被 tree-shake 後找不到
export { countLeaves, treeDepth };
